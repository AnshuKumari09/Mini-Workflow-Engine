import type { Activity, Meta, Page, Task, TaskValues } from "./types";

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      headers: { "Content-Type": "application/json" },
      ...init,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Cannot reach the server. Is the API running?");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? res.statusText, e?.details ?? []);
  }
  return data as T;
}

export interface ListParams {
  status?: string;
  priority?: string;
  q?: string;
  page: number;
  pageSize: number;
  sort: string;
  order: string;
}

export const api = {
  meta: () => request<Meta>("/meta"),
  list: (p: ListParams) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") qs.set(k, String(v));
    return request<Page<Task>>(`/tasks?${qs}`);
  },
  get: (id: number) => request<Task>(`/tasks/${id}`),
  create: (v: TaskValues) => request<Task>("/tasks", { method: "POST", body: JSON.stringify(v) }),
  update: (id: number, v: Partial<TaskValues> & { version: number }) =>
    request<Task>(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(v) }),
  remove: (id: number) => request<void>(`/tasks/${id}`, { method: "DELETE" }),
  activities: (id: number) => request<Activity[]>(`/tasks/${id}/activities`),
};
