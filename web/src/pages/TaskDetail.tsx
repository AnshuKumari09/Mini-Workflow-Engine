import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { PriorityChip, StatusChip } from "../components/Chip";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { navigate } from "../router";
import type { Activity, Meta, Task } from "../types";
import { NotFound } from "./NotFound";

type View =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "ready"; task: Task; activities: Activity[] };

const describe = (a: Activity) => {
  switch (a.action) {
    case "created": return `Task created: "${a.new_value}"`;
    case "status_changed": return "Status changed";
    case "updated": return `Edited ${a.field}`;
    case "deleted": return "Task deleted";
  }
};

export function TaskDetail({ id, meta, notify }: { id: number; meta: Meta; notify: (m: string) => void }) {
  const [view, setView] = useState<View>({ state: "loading" });
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [task, activities] = await Promise.all([api.get(id), api.activities(id)]);
      setView({ state: "ready", task, activities });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setView({ state: "missing" });
      else setView({ state: "error", message: (e as Error).message });
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (view.state === "loading") return <p className="state" aria-busy="true">Loading task…</p>;
  if (view.state === "missing") return <NotFound />;
  if (view.state === "error") {
    return (
      <div className="state error" role="alert">
        <p>Could not load task: {view.message}</p>
        <button onClick={() => { setView({ state: "loading" }); load(); }}>Retry</button>
      </div>
    );
  }

  const { task, activities } = view;

  async function changeStatus(status: string) {
    setStatusSaving(true);
    setStatusError(null);
    try {
      await api.update(task.id, { status, version: task.version });
      notify(`Status changed to ${status}`);
      await load();
    } catch (e) {
      setStatusError((e as Error).message);
      if (e instanceof ApiError && e.status === 409) await load(); // show the latest values
    } finally {
      setStatusSaving(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.remove(task.id);
      notify("Task deleted");
      navigate("/");
    } catch (e) {
      setDeleteError((e as Error).message);
      setDeleting(false);
    }
  }

  return (
    <section>
      <p><a href="#/">← Back to tasks</a></p>
      <div className="page-head">
        <h1>{task.title}</h1>
        <div className="actions">
          <button onClick={() => navigate(`/tasks/${task.id}/edit`)}>Edit</button>
          <button className="danger" onClick={() => { setDeleteError(null); setConfirming(true); }}>Delete</button>
        </div>
      </div>

      <dl className="fields">
        <dt>Status</dt>
        <dd>
          <StatusChip value={task.status} />{" "}
          <select
            aria-label="Change status"
            value={task.status}
            disabled={statusSaving}
            onChange={(e) => changeStatus(e.target.value)}
          >
            {meta.statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
          {statusSaving && <span> Saving…</span>}
          {statusError && <span className="field-error" role="alert"> {statusError}</span>}
        </dd>
        <dt>Priority</dt>
        <dd><PriorityChip value={task.priority} /></dd>
        <dt>Description</dt>
        <dd>{task.description || <em>No description</em>}</dd>
        <dt>Created</dt>
        <dd>{new Date(task.created_at).toLocaleString()}</dd>
        <dt>Updated</dt>
        <dd>{new Date(task.updated_at).toLocaleString()}</dd>
      </dl>

      <h2>History</h2>
      <ol className="timeline">
        {activities.map((a) => (
          <li key={a.id}>
            <strong>{describe(a)}</strong>
            {a.action !== "created" && a.action !== "deleted" && (
              <span className="change">
                {" "}{a.old_value === "" ? "(empty)" : a.old_value} → {a.new_value === "" ? "(empty)" : a.new_value}
              </span>
            )}
            <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString()}</time>
          </li>
        ))}
      </ol>

      {confirming && (
        <ConfirmDialog
          title={task.title}
          busy={deleting}
          error={deleteError}
          onConfirm={confirmDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
