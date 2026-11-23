import type { Db } from "../db/connection";
import type { ListQuery } from "../domain/schemas";

export interface TaskRow {
  id: number;
  title: string;
  description: string;
  priority: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ActivityRow {
  id: number;
  task_id: number;
  action: "created" | "updated" | "status_changed" | "deleted";
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  actor_id: string | null;
  created_at: string;
}

export type NewActivity = Omit<ActivityRow, "id" | "created_at" | "actor_id"> & {
  actor_id?: string | null;
};

// Escape LIKE wildcards so user input such as "100%" is matched literally.
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/** Data access only. No business rules and no transactions here. */
export class TaskRepo {
  constructor(private readonly db: Db) {}

  insert(t: Pick<TaskRow, "title" | "description" | "priority" | "status">): TaskRow {
    const info = this.db
      .prepare("INSERT INTO tasks(title, description, priority, status) VALUES (@title, @description, @priority, @status)")
      .run(t);
    return this.findById(Number(info.lastInsertRowid))!;
  }

  findById(id: number): TaskRow | undefined {
    return this.db.prepare("SELECT * FROM tasks WHERE id = ?").get(id) as TaskRow | undefined;
  }

  update(id: number, fields: Partial<Pick<TaskRow, "title" | "description" | "priority" | "status">>): TaskRow {
    const cols = Object.keys(fields);
    const set = cols.map((c) => `${c} = @${c}`).join(", ");
    // Column names come from our own code (Object.keys of a validated object), never from the client.
    this.db
      .prepare(
        `UPDATE tasks SET ${set}, version = version + 1,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = @id`,
      )
      .run({ ...fields, id });
    return this.findById(id)!;
  }

  delete(id: number): void {
    this.db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  }

  list(q: ListQuery): { items: TaskRow[]; total: number } {
    const where: string[] = [];
    const params: Record<string, string | number> = {};
    if (q.status) {
      where.push("status = @status");
      params.status = q.status;
    }
    if (q.priority) {
      where.push("priority = @priority");
      params.priority = q.priority;
    }
    if (q.q) {
      where.push("(title LIKE @like ESCAPE '\\' OR description LIKE @like ESCAPE '\\')");
      params.like = likePattern(q.q);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    // q.sort and q.order are enum-validated, so interpolating them is safe.
    const total = (
      this.db.prepare(`SELECT COUNT(*) AS n FROM tasks ${clause}`).get(params) as { n: number }
    ).n;
    const items = this.db
      .prepare(
        `SELECT * FROM tasks ${clause}
         ORDER BY ${q.sort} ${q.order === "asc" ? "ASC" : "DESC"}, id DESC
         LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: q.pageSize, offset: (q.page - 1) * q.pageSize }) as TaskRow[];
    return { items, total };
  }

  addActivity(a: NewActivity): void {
    this.db
      .prepare(
        `INSERT INTO task_activities(task_id, action, field, old_value, new_value, actor_id)
         VALUES (@task_id, @action, @field, @old_value, @new_value, @actor_id)`,
      )
      .run({ actor_id: null, ...a });
  }

  listActivities(taskId: number): ActivityRow[] {
    return this.db
      .prepare("SELECT * FROM task_activities WHERE task_id = ? ORDER BY id ASC")
      .all(taskId) as ActivityRow[];
  }
}
