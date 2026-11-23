import type { Db } from "../db/connection";
import { conflict, notFound } from "../domain/errors";
import type { CreateTaskInput, ListQuery, UpdateTaskInput } from "../domain/schemas";
import type { ActivityRow, TaskRepo, TaskRow } from "../repo/taskRepo";

const EDITABLE = ["title", "description", "priority", "status"] as const;

/**
 * Business rules. Every write runs inside ONE transaction together with its
 * activity row, so a task change is never saved without its history.
 */
export class TaskService {
  constructor(
    private readonly db: Db,
    private readonly repo: TaskRepo,
  ) {}

  create(input: CreateTaskInput): TaskRow {
    return this.db.transaction(() => {
      const task = this.repo.insert(input);
      this.repo.addActivity({
        task_id: task.id,
        action: "created",
        field: null,
        old_value: null,
        new_value: task.title,
      });
      return task;
    })();
  }

  get(id: number): TaskRow {
    const task = this.repo.findById(id);
    if (!task) throw notFound(id);
    return task;
  }

  update(id: number, input: UpdateTaskInput): TaskRow {
    return this.db.transaction(() => {
      const current = this.repo.findById(id);
      if (!current) throw notFound(id);

      // Optimistic concurrency: a stale client gets 409 instead of silently overwriting.
      if (input.version !== undefined && input.version !== current.version) {
        throw conflict("Task was changed by someone else. Reload and try again.");
      }

      const changes: Partial<Pick<TaskRow, (typeof EDITABLE)[number]>> = {};
      for (const f of EDITABLE) {
        if (input[f] !== undefined && input[f] !== current[f]) changes[f] = input[f];
      }
      const changed = Object.keys(changes) as (typeof EDITABLE)[number][];
      if (changed.length === 0) return current; // no-op: no version bump, no history noise

      const updated = this.repo.update(id, changes);
      for (const f of changed) {
        this.repo.addActivity({
          task_id: id,
          action: f === "status" ? "status_changed" : "updated",
          field: f,
          old_value: current[f],
          new_value: updated[f],
        });
      }
      return updated;
    })();
  }

  delete(id: number): void {
    this.db.transaction(() => {
      const current = this.repo.findById(id);
      if (!current) throw notFound(id);
      // History rows are kept after deletion (no FK), which is the audit trail.
      this.repo.addActivity({
        task_id: id,
        action: "deleted",
        field: null,
        old_value: current.title,
        new_value: null,
      });
      this.repo.delete(id);
    })();
  }

  list(query: ListQuery) {
    const { items, total } = this.repo.list(query);
    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  activities(id: number): ActivityRow[] {
    this.get(id); // 404 if the task does not exist
    return this.repo.listActivities(id);
  }
}
