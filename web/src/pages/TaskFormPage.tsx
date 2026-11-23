import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { TaskForm } from "../components/TaskForm";
import { navigate } from "../router";
import type { Meta, Task, TaskValues } from "../types";
import { NotFound } from "./NotFound";

interface Props {
  meta: Meta;
  taskId?: number; // present = edit, absent = create
  notify: (msg: string) => void;
}

export function TaskFormPage({ meta, taskId, notify }: Props) {
  const editing = taskId !== undefined;
  const [task, setTask] = useState<Task | null>(null);
  const [load, setLoad] = useState<"loading" | "ready" | "missing" | "error">(editing ? "loading" : "ready");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!editing) return;
    api
      .get(taskId)
      .then((t) => { setTask(t); setLoad("ready"); })
      .catch((e: Error) => {
        if (e instanceof ApiError && e.status === 404) setLoad("missing");
        else { setLoadError(e.message); setLoad("error"); }
      });
  }, [editing, taskId]);

  if (load === "loading") return <p className="state" aria-busy="true">Loading task…</p>;
  if (load === "missing") return <NotFound />;
  if (load === "error") return <p className="state error" role="alert">Could not load task: {loadError}</p>;

  async function onSubmit(values: TaskValues) {
    if (editing && task) {
      await api.update(task.id, { ...values, version: task.version });
      notify("Task updated");
      navigate(`/tasks/${task.id}`);
    } else {
      const created = await api.create(values);
      notify("Task created");
      navigate(`/tasks/${created.id}`);
    }
  }

  return (
    <section>
      <h1>{editing ? "Edit task" : "New task"}</h1>
      <TaskForm
        meta={meta}
        initial={task ?? undefined}
        submitLabel={editing ? "Save changes" : "Create task"}
        onSubmit={onSubmit}
        onCancel={() => navigate(editing ? `/tasks/${taskId}` : "/")}
      />
    </section>
  );
}
