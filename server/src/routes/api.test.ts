import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { openDb } from "../db/connection";
import { PRIORITIES, STATUSES } from "../domain/definitions";

let api: ReturnType<typeof request>;

beforeEach(() => {
  api = request(createApp(openDb(":memory:")).app);
});

const make = async (body: object) => (await api.post("/tasks").send(body)).body;

describe("validation and error shape", () => {
  it("POST with a bad status returns 400 in the standard error shape", async () => {
    const res = await api.post("/tasks").send({ title: "x", status: "Nope" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details[0].field).toBe("status");
  });

  it("POST with a blank title returns a field-level message", async () => {
    const res = await api.post("/tasks").send({ title: "   " });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: "title", message: "Title is required" }]);
  });

  it("malformed JSON returns 400, not a stack trace", async () => {
    const res = await api.post("/tasks").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("GET, PATCH, DELETE and activities on a missing task return 404 with the same shape", async () => {
    for (const res of [
      await api.get("/tasks/999"),
      await api.patch("/tasks/999").send({ title: "x" }),
      await api.delete("/tasks/999"),
      await api.get("/tasks/999/activities"),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
  });

  it("a non-numeric id is a 400, not a database error", async () => {
    const res = await api.get("/tasks/abc");
    expect(res.status).toBe(400);
  });
});

describe("task lifecycle", () => {
  it("create defaults, edit, status change, then delete then 404", async () => {
    const created = await api.post("/tasks").send({ title: "Ship it" });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ status: "Todo", priority: "Medium", version: 1 });

    const patched = await api
      .patch(`/tasks/${created.body.id}`)
      .send({ status: "Done", version: 1 });
    expect(patched.body).toMatchObject({ status: "Done", version: 2 });

    const acts = await api.get(`/tasks/${created.body.id}/activities`);
    expect(acts.body.map((a: { action: string }) => a.action)).toEqual(["created", "status_changed"]);

    expect((await api.delete(`/tasks/${created.body.id}`)).status).toBe(204);
    expect((await api.get(`/tasks/${created.body.id}`)).status).toBe(404);
  });

  it("a stale version returns 409", async () => {
    const t = await make({ title: "A" });
    await api.patch(`/tasks/${t.id}`).send({ title: "B", version: 1 });
    const res = await api.patch(`/tasks/${t.id}`).send({ title: "C", version: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });
});

describe("list: filter, search and pagination run in the database", () => {
  beforeEach(async () => {
    await make({ title: "Alpha", priority: "High", status: "Todo" });
    await make({ title: "Beta", description: "needs 100% coverage", priority: "Low", status: "Done" });
    await make({ title: "Gamma", description: "alpha release notes", priority: "High", status: "Done" });
  });

  it("filters by status and priority together", async () => {
    const res = await api.get("/tasks").query({ status: "Done", priority: "High" });
    expect(res.body.items.map((t: { title: string }) => t.title)).toEqual(["Gamma"]);
    expect(res.body.total).toBe(1);
  });

  it("searches title and description, case-insensitively, combined with a filter", async () => {
    const all = await api.get("/tasks").query({ q: "alpha" });
    expect(all.body.total).toBe(2);
    const filtered = await api.get("/tasks").query({ q: "alpha", status: "Done" });
    expect(filtered.body.items.map((t: { title: string }) => t.title)).toEqual(["Gamma"]);
  });

  it("treats % in the search text literally", async () => {
    const res = await api.get("/tasks").query({ q: "100%" });
    expect(res.body.items.map((t: { title: string }) => t.title)).toEqual(["Beta"]);
  });

  it("paginates and reports totals", async () => {
    const p1 = await api.get("/tasks").query({ pageSize: 2, page: 1, sort: "title", order: "asc" });
    const p2 = await api.get("/tasks").query({ pageSize: 2, page: 2, sort: "title", order: "asc" });
    expect(p1.body.items.map((t: { title: string }) => t.title)).toEqual(["Alpha", "Beta"]);
    expect(p2.body.items.map((t: { title: string }) => t.title)).toEqual(["Gamma"]);
    expect(p1.body).toMatchObject({ total: 3, totalPages: 2 });
  });

  it("rejects an invalid filter value", async () => {
    expect((await api.get("/tasks").query({ status: "Nope" })).status).toBe(400);
  });
});

describe("shared definition", () => {
  it("GET /meta exposes exactly the values the API validates against", async () => {
    const res = await api.get("/meta");
    expect(res.body.statuses).toEqual([...STATUSES]);
    expect(res.body.priorities).toEqual([...PRIORITIES]);
  });

  it("every defined status can actually be stored (DB lookup table is in sync)", async () => {
    for (const status of STATUSES) {
      expect((await api.post("/tasks").send({ title: status, status })).status).toBe(201);
    }
  });
});
