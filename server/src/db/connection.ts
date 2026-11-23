import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { STATUSES, PRIORITIES } from "../domain/definitions";

export type Db = Database.Database;

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

export function migrate(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS statuses   (value TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS priorities (value TEXT PRIMARY KEY);

    CREATE TABLE IF NOT EXISTS tasks (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL
                  CHECK (length(trim(title)) > 0 AND length(title) <= 200),
      description TEXT NOT NULL DEFAULT '',
      priority    TEXT NOT NULL REFERENCES priorities(value),
      status      TEXT NOT NULL REFERENCES statuses(value),
      version     INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT NOT NULL DEFAULT (${NOW}),
      updated_at  TEXT NOT NULL DEFAULT (${NOW})
    );

    -- No FK on task_id: history must survive task deletion.
    CREATE TABLE IF NOT EXISTS task_activities (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id    INTEGER NOT NULL,
      action     TEXT NOT NULL
                 CHECK (action IN ('created','updated','status_changed','deleted')),
      field      TEXT,
      old_value  TEXT,
      new_value  TEXT,
      actor_id   TEXT,
      created_at TEXT NOT NULL DEFAULT (${NOW})
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status_created
      ON tasks(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tasks_priority_created
      ON tasks(priority, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activities_task
      ON task_activities(task_id, id);
  `);

  // Sync lookup tables from the single shared definition.
  const addStatus = db.prepare("INSERT OR IGNORE INTO statuses(value) VALUES (?)");
  const addPriority = db.prepare("INSERT OR IGNORE INTO priorities(value) VALUES (?)");
  db.transaction(() => {
    STATUSES.forEach((s) => addStatus.run(s));
    PRIORITIES.forEach((p) => addPriority.run(p));
  })();
}

export function openDb(path = process.env.DB_PATH ?? "data/app.db"): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("foreign_keys = ON");
  if (path !== ":memory:") db.pragma("journal_mode = WAL");
  migrate(db);
  return db;
}
