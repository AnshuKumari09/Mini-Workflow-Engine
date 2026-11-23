# Mini Workflow Engine

A small task workflow app. Create tasks, move them through statuses, filter and search them, and see a trustworthy history of every change. This is Assignment 03 of the Anshumat full-stack assignments.

**Stack:** TypeScript, Node.js, Express 5, SQLite (`better-sqlite3`), Zod, Vitest, React 19 + Vite.

**Why this stack:** TypeScript is preferred by the brief. SQLite needs no setup and `better-sqlite3` is synchronous, which makes "task write + activity row in one transaction" simple and easy to reason about. Zod gives one validation layer built from the shared status/priority definition.

## Quick start

Requires **Node.js 22 or newer** (check with `node -v`). `server/.npmrc` sets `ignore-scripts=true` because `better-sqlite3` ships prebuilt binaries, so no C++ build tools are needed.

```bash
# Terminal 1: API on http://localhost:3000
cd server
npm install
npm test            # 28 tests
npm run dev         # creates data/app.db and seeds 6 synthetic tasks on first run

# Terminal 2: UI on http://localhost:5173
cd web
npm install
npm run dev
```

Open http://localhost:5173. Settings are in `server/.env.example` (`PORT`, `DB_PATH`, `SEED=false` to skip seed data). The UI proxies `/api/*` to the API, so no CORS setup is needed.

## Features

- Create, view, edit, delete tasks (title, description, priority, status, created_at, updated_at)
- Filter by status and priority, text search on title and description, sorting, pagination: all in SQL
- Activity history on create, edit (one row per changed field), status change and delete, with old and new values
- One reusable form for create and edit, inline validation messages
- Loading, empty, success and error states on every screen, confirm dialog before delete
- Status and priority chips carry text, not colour alone

Screenshots are in `docs/screenshots/`.

## High-level design

```mermaid
flowchart LR
    UI[React UI<br/>pages + one TaskForm] -->|/api/*| R[routes/tasks.ts<br/>parse + validate with Zod]
    R --> S[services/taskService.ts<br/>business rules + transaction]
    S --> D[repo/taskRepo.ts<br/>SQL only]
    D --> DB[(SQLite<br/>tasks, task_activities,<br/>statuses, priorities)]
    DEF[domain/definitions.ts<br/>STATUSES, PRIORITIES] --> R
    DEF --> DB
    DEF -->|GET /meta| UI
    R -. errors .-> E[middleware/errorHandler.ts<br/>one error shape]
```

Layers: **routes** (HTTP only) → **service** (rules, transactions) → **repo** (SQL only). The service never touches `req`/`res`, and the repo never decides business rules.

## Data model

| Table | Purpose |
|---|---|
| `tasks` | `id` PK, `title` (CHECK non-blank, max 200), `description`, `priority` FK, `status` FK, `version`, `created_at`, `updated_at` |
| `task_activities` | `id` PK, `task_id`, `action` (CHECK created/updated/status_changed/deleted), `field`, `old_value`, `new_value`, `actor_id` (optional, unused), `created_at` |
| `statuses`, `priorities` | Lookup tables. `tasks.status` and `tasks.priority` are foreign keys into them, so the DB rejects unknown values |

The lookup tables are filled from `domain/definitions.ts` on startup (`INSERT OR IGNORE`). That is how the single definition reaches the database.

**Indexes and why**

| Index | Reason |
|---|---|
| `tasks(status, created_at DESC)` | Status filter combined with the default sort |
| `tasks(priority, created_at DESC)` | Priority filter combined with the default sort |
| `task_activities(task_id, id)` | Fetch one task's timeline in order without a scan |
| _none for text search_ | `LIKE '%q%'` cannot use a B-tree index. Fine at this scale, see Limitations |

`task_activities.task_id` has **no foreign key on purpose**, so history survives when a task is deleted.

## API

| Method | Endpoint | Notes |
|---|---|---|
| POST | `/tasks` | 201. Status defaults to Todo, priority to Medium |
| GET | `/tasks` | Query: `status`, `priority`, `q`, `page` (1), `pageSize` (10, max 100), `sort` (`created_at`/`updated_at`/`title`), `order` |
| GET | `/tasks/:id` | 404 if missing |
| PATCH | `/tasks/:id` | Any of title, description, priority, status. Optional `version` for concurrency |
| DELETE | `/tasks/:id` | 204 |
| GET | `/tasks/:id/activities` | Oldest to newest |
| GET | `/meta` | Allowed statuses and priorities, used by the UI |

**Error shape (all errors):**

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [{ "field": "status", "message": "..." }] } }
```

| Case | HTTP | code |
|---|---|---|
| Invalid input (bad status, blank title, bad id, bad query) | 400 | `VALIDATION_ERROR` |
| Malformed JSON | 400 | `INVALID_JSON` |
| Task not found | 404 | `NOT_FOUND` |
| Stale `version` | 409 | `CONFLICT` |
| Anything unexpected | 500 | `INTERNAL_ERROR` (generic message, details only in server log) |

I used 400 for validation errors consistently (the brief allows 400 or 422).

## Engineering depth checks

**1. What happens when a client updates a task that does not exist?**
The service looks the task up first and throws `NOT_FOUND`. The route returns 404 in the standard error shape. Nothing is written, including no activity row. Covered by tests for update, get, delete and activities.

**2. How do we make the task update and the activity record commit together?**
Every write in `TaskService` runs inside `db.transaction(() => { ... })`. The task write and its activity rows are in the same transaction, so either both commit or both roll back.

**3. Where do filtering, sorting and pagination happen, and why?**
In SQL (`WHERE`, `ORDER BY`, `LIMIT/OFFSET`, plus a `COUNT(*)` for totals). The database can use indexes and only returns one page, so memory and response size stay constant as data grows. Sort columns are whitelisted by an enum, and search text is bound as a parameter with `%` and `_` escaped.

**4. How do we validate status and priority?**
`domain/definitions.ts` holds the only list of values. Zod schemas are built from it (`z.enum(STATUSES)`), the DB lookup tables are filled from it, and the UI reads it from `GET /meta`. The DB foreign keys are a second line of defence if something bypasses the API.

**5. What if two users update the same task at nearly the same time?**
Optimistic concurrency. Each task has a `version` that increases on every real change. The UI sends the version it loaded; if it no longer matches, the service returns **409 CONFLICT** and changes nothing, and the UI reloads the latest values. If a client omits `version`, the update is applied as last-write-wins on the fields it sent. SQLite with one connection runs the read-check-write inside a single synchronous transaction, so two requests cannot interleave in the middle of one update.

**6. Which operations need transactions, and how do we test failure?**
Create, update and delete, because each writes a task row and activity rows. Read operations do not. Tests in `server/src/services/taskService.test.ts` replace `repo.addActivity` with a function that throws, then assert that the task was not created, was not changed, or was not deleted. The test for update also checks the version did not change.

## Tests

`cd server && npm test` runs 28 tests:

- Schema: valid insert, unknown status, unknown priority, blank title
- Service: history on create, edit, status change, delete; no-op update writes nothing; 404; 409 stale version; 3 rollback tests
- API: validation error shape, malformed JSON, 404 on all endpoints, bad id, full lifecycle, filter, search (including `%` literal), pagination, `/meta` matches validation, every defined status can be stored

I also drove the UI in a real browser (create with validation error, filter/search/clear, status change, edit, delete with confirm, not-found screen). That script is not part of the repo; screenshots from it are in `docs/screenshots/`.

## Adding the "Blocked" status (the live change)

One line in `server/src/domain/definitions.ts`:

```ts
export const STATUSES = ["Todo", "In Progress", "Blocked", "Done"] as const;
```

That single change covers: API validation, the DB lookup table (synced on next start, no migration), the UI dropdowns (read from `/meta`), activity history (stores whatever status string is valid), and the existing tests (they iterate `STATUSES`, none hard-code the count). The only other touch is optional styling: `web/src/styles.css` already has a `.chip-status-blocked` rule. I verified this by running the full test suite and a real server with Blocked added.

## Assumptions

- No auth, so `actor_id` exists on the activity table but is not filled.
- Deleting a task keeps its history (audit), but `GET /tasks/:id/activities` returns 404 for a deleted task because the task no longer exists.
- Search matches title and description, case-insensitive. Default page size is 10 in the API and 8 in the UI. Default sort is newest first.
- Timeline order is oldest to newest.
- An edit that changes nothing writes no activity and does not bump `updated_at` or `version`.
- Edits log one activity row per changed field, so a two-field edit produces two rows.
- Timestamps are stored as UTC ISO strings and shown in the browser's local time.

## Trade-offs

- **Lookup tables instead of `CHECK (status IN (...))`:** SQLite cannot alter a CHECK without rebuilding the table. A lookup table makes adding a status a data change.
- **Optional `version`:** keeps the API easy to call by hand, while the UI always gets conflict protection.
- **Hash routing, no router library:** five screens do not justify a dependency.
- **UI test coverage:** the UI is verified by a browser run, not by committed component tests.

## Limitations

- Text search uses `LIKE`, which scans rows. Fine for thousands of tasks, not millions.
- SQLite, one process. For several API instances use PostgreSQL and row-level locking or the same version check.
- No authentication, no real-time updates between users, no committed UI tests.

## Future work

- SQLite FTS5 (or PostgreSQL full-text search) for search
- Committed UI tests with Testing Library and an end-to-end test
- Fill `actor_id` once there is authentication
- RFC 9457 problem-details format for errors

## AI usage disclosure

This project was built with the help of Claude (Anthropic) as a coding assistant: it generated the initial code, tests and this README from the assignment brief, ran the test suite and a browser check, and I reviewed and run it. I can explain every part of the code. (Edit this section to describe your own review and changes accurately before submitting.)

## References

- [SQLite transactions](https://www.sqlite.org/lang_transaction.html)
- [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457)
- [MDN HTTP status codes](https://developer.mozilla.org/docs/Web/HTTP/Status)
