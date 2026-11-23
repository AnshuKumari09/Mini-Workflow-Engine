import cors from "cors";
import express from "express";
import type { Db } from "./db/connection";
import { DEFAULT_PRIORITY, DEFAULT_STATUS, PRIORITIES, STATUSES } from "./domain/definitions";
import { errorHandler, notFoundRoute } from "./middleware/errorHandler";
import { TaskRepo } from "./repo/taskRepo";
import { tasksRouter } from "./routes/tasks";
import { TaskService } from "./services/taskService";

export function createApp(db: Db) {
  const service = new TaskService(db, new TaskRepo(db));
  const app = express();
  app.use(cors());
  app.use(express.json());

  // The UI reads its dropdown options from here, so allowed values live in ONE place.
  app.get("/meta", (_req, res) => {
    res.json({
      statuses: STATUSES,
      priorities: PRIORITIES,
      defaultStatus: DEFAULT_STATUS,
      defaultPriority: DEFAULT_PRIORITY,
    });
  });

  app.use("/tasks", tasksRouter(service));
  app.use(notFoundRoute);
  app.use(errorHandler);
  return { app, service };
}
