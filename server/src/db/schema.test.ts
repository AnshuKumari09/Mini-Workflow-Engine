import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "./connection";

let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});

const insert = (title: string, priority: string, status: string) =>
  db
    .prepare("INSERT INTO tasks(title, priority, status) VALUES (?, ?, ?)")
    .run(title, priority, status);

describe("schema", () => {
  it("migrates from clean and accepts a valid task", () => {
    expect(insert("Write README", "High", "Todo").changes).toBe(1);
  });

  it("rejects an unknown status", () => {
    expect(() => insert("x", "Low", "Archived")).toThrow(/FOREIGN KEY/);
  });

  it("rejects an unknown priority", () => {
    expect(() => insert("x", "Urgent", "Todo")).toThrow(/FOREIGN KEY/);
  });

  it("rejects a blank title", () => {
    expect(() => insert("   ", "Low", "Todo")).toThrow(/CHECK/);
  });
});
