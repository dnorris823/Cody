import { createContext, type ReactNode, useContext, useEffect, useRef } from "react";
import type { Me, User } from "../../shared/types.ts";
import { ApiError, api } from "./api.ts";
import { useOnline } from "./connection.ts";
import { useLoad } from "./useLoad.ts";

interface Session {
  me: Me;
  users: User[];
  userById: (id: number | null) => User | undefined;
}

/** Who used this device last, so Cody opens in a store with no signal. */
const LAST_KEY = "cody.session";
type Known = Pick<Session, "me" | "users">;

async function whoIsHere(): Promise<Known & { old: boolean }> {
  try {
    const [me, users] = await Promise.all([api<Me>("/me"), api<User[]>("/users")]);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify({ me, users }));
    } catch {}
    return { me, users, old: false };
  } catch (error) {
    // Only when nothing answered. If Cody says it doesn't know this person, that counts.
    const silent = error instanceof ApiError && (error.status === 0 || error.status >= 502);
    if (silent) {
      try {
        const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null") as Known | null;
        if (last) return { ...last, old: true };
      } catch {}
    }
    throw error;
  }
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = useLoad(whoIsHere);
  const online = useOnline();
  const old = useRef(false);
  old.current = data?.old ?? error !== null;
  useEffect(() => {
    if (online && old.current) reload();
  }, [online, reload]);

  if (error && !data) {
    return (
      <div className="gate">
        <h1>Cody can't tell who you are</h1>
        <p>{error}</p>
      </div>
    );
  }
  if (!data) return <div className="gate">Loading…</div>;

  const session: Session = {
    ...data,
    userById: (id) => data.users.find((u) => u.id === id),
  };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/**
 * Whether this person wants to see points and perks. The one check in the
 * frontend: ask it before anything on screen mentions either.
 */
export const useShowsPoints = (): boolean => useSession().me.showsPoints;

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession outside SessionProvider");
  return session;
}
