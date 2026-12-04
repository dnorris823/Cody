import { createContext, type ReactNode, useContext } from "react";
import type { User } from "../../shared/types.ts";
import { api } from "./api.ts";
import { useLoad } from "./useLoad.ts";

interface Session {
  me: User;
  users: User[];
  userById: (id: number | null) => User | undefined;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, error } = useLoad(async () => {
    const [me, users] = await Promise.all([api<User>("/me"), api<User[]>("/users")]);
    return { me, users };
  });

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

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession outside SessionProvider");
  return session;
}
