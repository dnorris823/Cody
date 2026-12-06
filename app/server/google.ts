// Cody's access to Google, through Cody's own account (D19).
//
// `npm run google:auth` signs Cody's account in once and saves a refresh
// token next to the database. This module turns that token into short-lived
// access tokens and makes read-only calls. It never holds a login for a
// family member's account: they share calendars with Cody instead.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

/**
 * Every scope Cody asks Google for. Later features add to this list, and the
 * sign-in script asks for all of them at once. CLAUDE.md: ask before widening.
 */
export const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/calendar.readonly"];

export const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const TOKEN_FILE = "google-token.json";

/** No client configured, or no one has signed Cody in yet. */
export class GoogleNotConnected extends Error {
  override name = "GoogleNotConnected";
}

/** Google refused the saved token, for example after a password change. */
export class GoogleAccessLost extends Error {
  override name = "GoogleAccessLost";
}

/** Google has no such item, or it was deleted. */
export class GoogleNotFound extends Error {
  override name = "GoogleNotFound";
}

/** Google could not be reached, or answered with a server error. */
export class GoogleUnavailable extends Error {
  override name = "GoogleUnavailable";
}

export interface GoogleClient {
  clientId: string;
  clientSecret: string;
}

const savedToken = z.object({ refreshToken: z.string().min(1), scopes: z.array(z.string()) });
export type SavedToken = z.infer<typeof savedToken>;

const tokenResponse = z.object({ access_token: z.string(), expires_in: z.number() });
const errorResponse = z.object({ error: z.string() }).loose();

export function tokenPath(dataDir: string): string {
  return join(dataDir, TOKEN_FILE);
}

export function saveToken(path: string, token: SavedToken): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(token, null, 2), { mode: 0o600 });
}

function loadToken(path: string): SavedToken | null {
  if (!existsSync(path)) return null;
  try {
    return savedToken.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    throw new GoogleNotConnected(`${path} is damaged. Run npm run google:auth again.`);
  }
}

export interface Google {
  /** GET a Google API URL and validate the JSON answer. */
  get<T>(url: string, schema: z.ZodType<T>): Promise<T>;
}

/**
 * Read-only Google calls as Cody.
 *
 * The token file is read on each call that needs a new access token, so a
 * fresh sign-in takes effect without restarting the app.
 */
export function googleFor(
  client: GoogleClient | null,
  path: string,
  fetchFn: typeof fetch = fetch,
): Google {
  let cached: { token: string; expiresAt: number } | null = null;

  async function request(url: string, init: RequestInit): Promise<Response> {
    try {
      const res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(15_000) });
      if (res.status >= 500) throw new GoogleUnavailable(`Google answered ${res.status}.`);
      return res;
    } catch (error) {
      if (error instanceof GoogleUnavailable) throw error;
      throw new GoogleUnavailable("Google isn't reachable right now.");
    }
  }

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt > Date.now()) return cached.token;
    const saved = loadToken(path);
    if (!client || !saved) throw new GoogleNotConnected("Cody isn't signed in to Google yet.");
    const res = await request(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: client.clientId,
        client_secret: client.clientSecret,
        refresh_token: saved.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const body: unknown = await res.json();
    if (!res.ok) {
      const code = errorResponse.safeParse(body).data?.error;
      if (code === "invalid_grant" || code === "invalid_client" || code === "unauthorized_client") {
        throw new GoogleAccessLost(`Google refused Cody's saved sign-in (${code}).`);
      }
      throw new GoogleUnavailable(`Google's token service answered ${res.status}.`);
    }
    const token = tokenResponse.parse(body);
    // Renew a minute early so a call never starts with a token about to expire.
    cached = { token: token.access_token, expiresAt: Date.now() + (token.expires_in - 60) * 1000 };
    return cached.token;
  }

  return {
    async get(url, schema) {
      const res = await request(url, {
        headers: { authorization: `Bearer ${await accessToken()}` },
      });
      if (res.status === 401) {
        cached = null;
        throw new GoogleAccessLost("Google refused Cody's access token.");
      }
      if (res.status === 404 || res.status === 410) {
        throw new GoogleNotFound(`Google answered ${res.status}.`);
      }
      if (!res.ok) throw new GoogleUnavailable(`Google answered ${res.status}.`);
      const parsed = schema.safeParse(await res.json());
      if (!parsed.success)
        throw new GoogleUnavailable("Google's answer wasn't what Cody expected.");
      return parsed.data;
    },
  };
}
