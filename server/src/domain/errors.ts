export interface FieldError {
  field: string;
  message: string;
}

/** One error type for every expected failure. Mapped to a single JSON shape. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: FieldError[],
  ) {
    super(message);
  }
}

export const notFound = (id: number | string) =>
  new AppError(404, "NOT_FOUND", `Task ${id} not found`);

export const conflict = (message: string) => new AppError(409, "CONFLICT", message);

export const validation = (details: FieldError[]) =>
  new AppError(400, "VALIDATION_ERROR", "Request validation failed", details);
