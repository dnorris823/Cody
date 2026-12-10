import { describe, expect, it } from "vitest";
import { openDb } from "../server/db.ts";
import * as repo from "../server/repo.ts";

const system: repo.Actor = { userId: null, via: "system" };

describe("a new person's colour", () => {
  it("gives each new person a colour nobody else has", () => {
    const db = openDb(":memory:");
    const colours = ["Alex", "Sam", "Jordan"].map(
      (name) => repo.createUser(db, system, { name }).color,
    );
    expect(new Set(colours).size).toBe(3);
  });

  it("skips a colour someone picked by hand", () => {
    const db = openDb(":memory:");
    repo.createUser(db, system, { name: "Alex", color: repo.PERSON_COLORS[0] });
    repo.createUser(db, system, { name: "Sam", color: repo.PERSON_COLORS[1] });
    expect(repo.createUser(db, system, { name: "Jordan" }).color).toBe(repo.PERSON_COLORS[2]);
  });

  it("keeps a colour given by hand", () => {
    const db = openDb(":memory:");
    expect(repo.createUser(db, system, { name: "Alex", color: "#123456" }).color).toBe("#123456");
  });
});
