// Starts the real server under plain Node and checks that it answers.
//
// The unit tests run under Vitest, which smooths over module differences that
// plain Node doesn't. This catches a server that passes every test and still
// fails to start.

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "cody-smoke-"));
const port = String(20000 + Math.floor(Math.random() * 20000));
const server = spawn(process.execPath, ["server/main.ts"], {
  env: {
    ...process.env,
    CODY_PORT: port,
    CODY_DB_PATH: join(dir, "cody.db"),
    CODY_DATA_DIR: dir,
    CODY_DEV: "0",
  },
  stdio: ["ignore", "inherit", "inherit"],
});

let exitCode = 1;
try {
  const deadline = Date.now() + 15_000;
  for (;;) {
    if (server.exitCode !== null) throw new Error(`Server exited with code ${server.exitCode}`);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) throw new Error("Server did not answer within 15 seconds");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const unauthenticated = await fetch(`http://127.0.0.1:${port}/api/me`);
  if (unauthenticated.status !== 401) {
    throw new Error(`Expected 401 without a login, got ${unauthenticated.status}`);
  }
  console.log("Smoke test passed: the server starts and refuses unknown callers.");
  exitCode = 0;
} catch (error) {
  console.error("Smoke test failed:", error instanceof Error ? error.message : error);
} finally {
  // Wait for the server to exit. Windows keeps the database locked until then.
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill();
  if (server.exitCode === null) await exited;
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(exitCode);
