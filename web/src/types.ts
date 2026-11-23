export interface Task {
  id: number;
  title: string;
  description: string;
  priority: string;
  status: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: number;
  task_id: number;
  action: "created" | "updated" | "status_changed" | "deleted";
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

/** Allowed values come from the API (/meta), so the UI never hard-codes them. */
export interface Meta {
  statuses: string[];
  priorities: string[];
  defaultStatus: string;
  defaultPriority: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface TaskValues {
  title: string;
  description: string;
  priority: string;
  status: string;
}
