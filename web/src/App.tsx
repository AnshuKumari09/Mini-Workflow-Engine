import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useRoute } from "./router";
import { NotFound } from "./pages/NotFound";
import { TaskDetail } from "./pages/TaskDetail";
import { TaskFormPage } from "./pages/TaskFormPage";
import { TaskList } from "./pages/TaskList";
import type { Meta } from "./types";

export default function App() {
  const route = useRoute();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const timer = useRef<number>(undefined);

  useEffect(() => {
    api.meta().then(setMeta).catch((e: Error) => setMetaError(e.message));
  }, []);

  const notify = useCallback((msg: string) => {
    setFlash(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFlash(null), 4000);
  }, []);

  let page;
  if (metaError) {
    page = <p className="state error" role="alert">Could not reach the API: {metaError}</p>;
  } else if (!meta) {
    page = <p className="state" aria-busy="true">Loading…</p>;
  } else if (route.name === "list") {
    page = <TaskList meta={meta} />;
  } else if (route.name === "new") {
    page = <TaskFormPage meta={meta} notify={notify} />;
  } else if (route.name === "edit") {
    page = <TaskFormPage key={route.id} meta={meta} taskId={route.id} notify={notify} />;
  } else if (route.name === "detail") {
    page = <TaskDetail key={route.id} id={route.id} meta={meta} notify={notify} />;
  } else {
    page = <NotFound />;
  }

  return (
    <>
      <header className="topbar">
        <a href="#/">Mini Workflow Engine</a>
      </header>
      {flash && <div className="flash" role="status">{flash}</div>}
      <main>{page}</main>
    </>
  );
}
