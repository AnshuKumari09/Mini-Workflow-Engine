import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "../db/connection";
import { AppError } from "../domain/errors";
import { TaskRepo } from "../repo/taskRepo";
import { TaskService } from "./taskService";

let db: Db;
let repo: TaskRepo;
let service: TaskService;

const count = (table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

const base = { title: "Write docs", description: "", priority: "Medium", status: "Todo" } as const;

beforeEach(() => {
  db = openDb(":memory:");
  repo = new TaskRepo(db);
  service = new TaskService(db, repo);
});

describe("create / update / delete write history", () => {
  it("create writes the task and a 'created' activity", () => {
    const t = service.create(base);
    const acts = service.activities(t.id);
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ action: "created", new_value: "Write docs" });
  });

  it("status change records old and new value as status_changed", () => {
    const t = service.create(base);
    service.update(t.id, { status: "In Progress" });
    const last = service.activities(t.id).at(-1)!;
    expect(last).toMatchObject({
      action: "status_changed",
      field: "status",
      old_value: "Todo",
      new_value: "In Progress",
    });
  });

  it("edit changes updated_at, bumps version and logs one row per changed field", async () => {
    const t = service.create(base);
    await new Promise((r) => setTimeout(r, 5));
    const u = service.update(t.id, { title: "New title", priority: "High" });
    expect(u.updated_at > t.updated_at).toBe(true);
    expect(u.version).toBe(t.version + 1);
    const edits = service.activities(t.id).filter((a) => a.action === "updated");
    expect(edits.map((a) => a.field).sort()).toEqual(["priority", "title"]);
  });

  it("an update that changes nothing writes no history and keeps the version", () => {
    const t = service.create(base);
    const u = service.update(t.id, { title: "Write docs" });
    expect(u.version).toBe(t.version);
    expect(service.activities(t.id)).toHaveLength(1);
  });

  it("delete removes the task but keeps history, including a 'deleted' row", () => {
    const t = service.create(base);
    service.delete(t.id);
    expect(count("tasks")).toBe(0);
    const rows = repo.listActivities(t.id);
    expect(rows.map((r) => r.action)).toEqual(["created", "deleted"]);
  });
});

describe("errors", () => {
  it("updating a task that does not exist throws NOT_FOUND", () => {
    try {
      service.update(999, { title: "x" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect(e).toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
  });

  it("a stale version is rejected with CONFLICT and changes nothing", () => {
    const t = service.create(base);
    service.update(t.id, { title: "A", version: t.version }); // first writer wins
    try {
      service.update(t.id, { title: "B", version: t.version }); // second writer is stale
      expect.unreachable();
    } catch (e) {
      expect(e).toMatchObject({ status: 409, code: "CONFLICT" });
    }
    expect(service.get(t.id).title).toBe("A");
  });
});

describe("transactions: task change and activity commit together or not at all", () => {
  const boom = () => {
    throw new Error("activity write failed");
  };

  it("create rolls back the task when the activity insert fails", () => {
    vi.spyOn(repo, "addActivity").mockImplementation(boom);
    expect(() => service.create(base)).toThrow("activity write failed");
    expect(count("tasks")).toBe(0);
    expect(count("task_activities")).toBe(0);
  });

  it("update rolls back the task change when the activity insert fails", () => {
    const t = service.create(base);
    vi.spyOn(repo, "addActivity").mockImplementation(boom);
    expect(() => service.update(t.id, { title: "Changed" })).toThrow("activity write failed");
    const after = service.get(t.id);
    expect(after.title).toBe("Write docs");
    expect(after.version).toBe(t.version);
  });

  it("delete rolls back when the activity insert fails, so the task still exists", () => {
    const t = service.create(base);
    vi.spyOn(repo, "addActivity").mockImplementation(boom);
    expect(() => service.delete(t.id)).toThrow("activity write failed");
    expect(service.get(t.id).id).toBe(t.id);
  });
});
