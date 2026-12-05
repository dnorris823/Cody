// Sign Cody's own Google account in, once (D19).
//
//   npm run google:auth
//
// Prints a link. Open it in a browser signed in as Cody, never as a family
// member, and approve. Google sends the browser back to a one-off server on
// 127.0.0.1, and the refresh token is saved next to the database.
//
// Google shows "Google hasn't verified this app" first. That is expected for
// Cody's own unverified app: click "Advanced", then "Go to Cody (unsafe)".
//
// For the Docker copy, sign in on the PC and copy data/google-token.json to
// live/app/. The container cannot receive the browser's redirect.

import { createHash, randomBytes } from "node:crypto";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { loadConfig } from "../server/config.ts";
import { GOOGLE_SCOPES, saveToken, TOKEN_URL, tokenPath } from "../server/google.ts";

const config = loadConfig();
if (!config.googleClient) {
  console.error(
    "Set CODY_GOOGLE_CLIENT_ID and CODY_GOOGLE_CLIENT_SECRET in .env first.\n" +
      "Both are in the OAuth client JSON you downloaded from Google Cloud.",
  );
  process.exit(1);
}
const client = config.googleClient;

const base64url = (bytes: Buffer) => bytes.toString("base64url");
const verifier = base64url(randomBytes(48));
const challenge = base64url(createHash("sha256").update(verifier).digest());
const state = base64url(randomBytes(16));

const tokenAnswer = z.object({ refresh_token: z.string().optional(), scope: z.string() });

const server = createServer();
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const consent = new URL("https://accounts.google.com/o/oauth2/v2/auth");
consent.search = new URLSearchParams({
  client_id: client.clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: GOOGLE_SCOPES.join(" "),
  access_type: "offline",
  prompt: "consent",
  include_granted_scopes: "true",
  code_challenge: challenge,
  code_challenge_method: "S256",
  state,
}).toString();

console.log("Open this link in the Cody Chrome profile, signed in as Cody:\n");
console.log(consent.toString());
console.log("\nWaiting for Google. This gives up after 10 minutes.");

const giveUp = setTimeout(() => {
  console.error("No answer from Google after 10 minutes. Run it again when you're ready.");
  process.exit(1);
}, 10 * 60_000);

function finish(res: ServerResponse, status: number, message: string) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(message);
}

server.on("request", async (req, res) => {
  const url = new URL(req.url ?? "/", redirectUri);
  if (url.pathname !== "/") return finish(res, 404, "Not found.");
  if (url.searchParams.get("state") !== state) return finish(res, 400, "That link is stale.");

  const denied = url.searchParams.get("error");
  if (denied) {
    finish(res, 400, `Google said: ${denied}. Nothing was saved.`);
    console.error(`Google said: ${denied}. Nothing was saved.`);
    process.exit(1);
  }

  try {
    const answer = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: url.searchParams.get("code") ?? "",
        client_id: client.clientId,
        client_secret: client.clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
    });
    if (!answer.ok) throw new Error(`Google's token service answered ${answer.status}.`);
    const token = tokenAnswer.parse(await answer.json());
    if (!token.refresh_token) throw new Error("Google sent no refresh token. Run it again.");

    const granted = token.scope.split(" ");
    const missing = GOOGLE_SCOPES.filter((s) => !granted.includes(s));
    if (missing.length > 0) {
      throw new Error(
        `Google didn't grant ${missing.join(", ")}. Tick every box when you approve.`,
      );
    }

    const path = tokenPath(config.dataDir);
    saveToken(path, { refreshToken: token.refresh_token, scopes: granted });
    finish(res, 200, "Cody is connected to Google. You can close this tab.");
    console.log(`Saved ${path}.`);
    clearTimeout(giveUp);
    server.close();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    finish(res, 500, `${message} Nothing was saved.`);
    console.error(`${message} Nothing was saved.`);
    process.exit(1);
  }
});
