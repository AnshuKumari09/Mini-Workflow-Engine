import { z } from "zod";
import { STATUSES, PRIORITIES, DEFAULT_STATUS, DEFAULT_PRIORITY } from "./definitions";

// Every allowed value comes from definitions.ts. Nothing is repeated here.
const status = z.enum(STATUSES);
const priority = z.enum(PRIORITIES);
const title = z.string().trim().min(1, "Title is required").max(200, "Title must be 200 characters or fewer");
const description = z.string().max(5000, "Description must be 5000 characters or fewer");

export const createTaskSchema = z
  .object({
    title,
    description: description.default(""),
    priority: priority.default(DEFAULT_PRIORITY),
    status: status.default(DEFAULT_STATUS),
  })
  .strict();

export const updateTaskSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    priority: priority.optional(),
    status: status.optional(),
    // Optimistic concurrency token. Optional for API clients, always sent by the UI.
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .refine(
    (v) => ["title", "description", "priority", "status"].some((k) => k in v),
    { message: "Provide at least one field to update" },
  );

export const SORT_FIELDS = ["created_at", "updated_at", "title"] as const;

export const listQuerySchema = z.object({
  status: status.optional(),
  priority: priority.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(SORT_FIELDS).default("created_at"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const idParamSchema = z.coerce.number().int().min(1);

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
