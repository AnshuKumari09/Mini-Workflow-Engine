import { useState, type FormEvent } from "react";
import { ApiError } from "../api";
import type { Meta, Task, TaskValues } from "../types";

interface Props {
  meta: Meta;
  initial?: Task;
  submitLabel: string;
  onSubmit: (values: TaskValues) => Promise<void>;
  onCancel: () => void;
}

/** One form for both create and edit. */
export function TaskForm({ meta, initial, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<TaskValues>({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    priority: initial?.priority ?? meta.defaultPriority,
    status: initial?.status ?? meta.defaultStatus,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (k: keyof TaskValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!values.title.trim()) {
      setErrors({ title: "Title is required" });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSubmit(values);
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      } else {
        setFormError(err instanceof Error ? err.message : "Something went wrong");
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="form">
      <label>
        Title
        <input
          value={values.title}
          onChange={set("title")}
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "err-title" : undefined}
          maxLength={200}
          autoFocus
        />
        {errors.title && <span id="err-title" className="field-error">{errors.title}</span>}
      </label>

      <label>
        Description
        <textarea value={values.description} onChange={set("description")} rows={4} />
        {errors.description && <span className="field-error">{errors.description}</span>}
      </label>

      <div className="row">
        <label>
          Priority
          <select value={values.priority} onChange={set("priority")}>
            {meta.priorities.map((p) => <option key={p}>{p}</option>)}
          </select>
          {errors.priority && <span className="field-error">{errors.priority}</span>}
        </label>
        <label>
          Status
          <select value={values.status} onChange={set("status")}>
            {meta.statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
          {errors.status && <span className="field-error">{errors.status}</span>}
        </label>
      </div>

      {formError && <p className="error" role="alert">{formError}</p>}

      <div className="actions">
        <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
