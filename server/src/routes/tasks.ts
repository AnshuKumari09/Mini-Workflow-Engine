import { Router } from "express";
import {
  createTaskSchema,
  idParamSchema,
  listQuerySchema,
  updateTaskSchema,
} from "../domain/schemas";
import type { TaskService } from "../services/taskService";

/** HTTP only: parse and validate input, call the service, shape the response. */
export function tasksRouter(service: TaskService): Router {
  const r = Router();

  r.post("/", (req, res) => {
    const task = service.create(createTaskSchema.parse(req.body));
    res.status(201).json(task);
  });

  r.get("/", (req, res) => {
    res.json(service.list(listQuerySchema.parse(req.query)));
  });

  r.get("/:id", (req, res) => {
    res.json(service.get(idParamSchema.parse(req.params.id)));
  });

  r.patch("/:id", (req, res) => {
    const id = idParamSchema.parse(req.params.id);
    res.json(service.update(id, updateTaskSchema.parse(req.body)));
  });

  r.delete("/:id", (req, res) => {
    service.delete(idParamSchema.parse(req.params.id));
    res.status(204).end();
  });

  r.get("/:id/activities", (req, res) => {
    res.json(service.activities(idParamSchema.parse(req.params.id)));
  });

  return r;
}
