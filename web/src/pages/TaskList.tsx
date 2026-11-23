import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { PriorityChip, StatusChip } from "../components/Chip";
import { navigate } from "../router";
import type { Meta, Page, Task } from "../types";

const SORTS = [
  { label: "Newest first", sort: "created_at", order: "desc" },
  { label: "Oldest first", sort: "created_at", order: "asc" },
  { label: "Recently updated", sort: "updated_at", order: "desc" },
  { label: "Title A–Z", sort: "title", order: "asc" },
] as const;
const PAGE_SIZE = 8;

type View =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; data: Page<Task> };

export function TaskList({ meta }: { meta: Meta }) {
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [sortIdx, setSortIdx] = useState(0);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [view, setView] = useState<View>({ state: "loading" });
  const latest = useRef(0);

  // Debounce typing so we do not query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    const id = ++latest.current;
    setView({ state: "loading" });
    const s = SORTS[sortIdx];
    api
      .list({ status, priority, q, page, pageSize: PAGE_SIZE, sort: s.sort, order: s.order })
      .then((data) => id === latest.current && setView({ state: "ready", data }))
      .catch((e: Error) => id === latest.current && setView({ state: "error", message: e.message }));
  }, [status, priority, q, sortIdx, page, reload]);

  const filtered = !!(status || priority || qInput);
  const clear = () => {
    setStatus("");
    setPriority("");
    setQInput("");
    setQ("");
    setPage(1);
  };

  return (
    <section>
      <div className="page-head">
        <h1>Tasks</h1>
        <button className="primary" onClick={() => navigate("/tasks/new")}>New task</button>
      </div>

      <div className="filters" role="search">
        <input
          type="search"
          placeholder="Search title or description"
          aria-label="Search tasks"
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
        />
        <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {meta.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Filter by priority" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}>
          <option value="">All priorities</option>
          {meta.priorities.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select aria-label="Sort" value={sortIdx} onChange={(e) => { setSortIdx(Number(e.target.value)); setPage(1); }}>
          {SORTS.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}
        </select>
        <button onClick={clear} disabled={!filtered}>Clear filters</button>
      </div>

      {view.state === "loading" && <p className="state" aria-busy="true">Loading tasks…</p>}

      {view.state === "error" && (
        <div className="state error" role="alert">
          <p>Could not load tasks: {view.message}</p>
          <button onClick={() => setReload((n) => n + 1)}>Retry</button>
        </div>
      )}

      {view.state === "ready" && view.data.total === 0 && (
        <div className="state">
          {filtered ? (
            <>
              <p>No tasks match these filters.</p>
              <button onClick={clear}>Clear filters</button>
            </>
          ) : (
            <>
              <p>No tasks yet. Create your first one.</p>
              <button className="primary" onClick={() => navigate("/tasks/new")}>New task</button>
            </>
          )}
        </div>
      )}

      {view.state === "ready" && view.data.total > 0 && (
        <>
          <table className="tasks">
            <thead>
              <tr><th>Title</th><th>Status</th><th>Priority</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {view.data.items.map((t) => (
                <tr key={t.id}>
                  <td><a href={`#/tasks/${t.id}`}>{t.title}</a></td>
                  <td><StatusChip value={t.status} /></td>
                  <td><PriorityChip value={t.priority} /></td>
                  <td>{new Date(t.updated_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <button onClick={() => setPage(page - 1)} disabled={page <= 1}>Previous</button>
            <span>
              Page {view.data.page} of {view.data.totalPages} · {view.data.total} task{view.data.total === 1 ? "" : "s"}
            </span>
            <button onClick={() => setPage(page + 1)} disabled={page >= view.data.totalPages}>Next</button>
          </div>
        </>
      )}
    </section>
  );
}
