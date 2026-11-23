import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, type FieldError } from "../domain/errors";

export const zodDetails = (err: ZodError): FieldError[] =>
  err.issues.map((i) => ({ field: i.path.join(".") || "body", message: i.message }));

/** Every error leaves the API in the same shape: { error: { code, message, details? } } */
const body = (code: string, message: string, details?: FieldError[]) => ({
  error: { code, message, ...(details ? { details } : {}) },
});

export const notFoundRoute: RequestHandler = (req, res) => {
  res.status(404).json(body("NOT_FOUND", `Route ${req.method} ${req.path} not found`));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
  } else if (err instanceof ZodError) {
    res.status(400).json(body("VALIDATION_ERROR", "Request validation failed", zodDetails(err)));
  } else if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json(body("INVALID_JSON", "Request body is not valid JSON"));
  } else {
    // Never leak raw database or stack details to the client.
    console.error(err);
    res.status(500).json(body("INTERNAL_ERROR", "Something went wrong"));
  }
};
