import type { TaskService } from "./services/taskService";

// Synthetic data only.
const SAMPLE = [
  { title: "Draft project plan", description: "Outline milestones for the first sprint.", priority: "High", status: "In Progress" },
  { title: "Set up CI pipeline", description: "Run tests on every push.", priority: "Medium", status: "Todo" },
  { title: "Write onboarding guide", description: "Steps for a new teammate on day one.", priority: "Low", status: "Todo" },
  { title: "Review pull requests", description: "Clear the review backlog before Friday.", priority: "Medium", status: "Done" },
  { title: "Fix login redirect bug", description: "Users land on a blank page after sign in.", priority: "High", status: "Todo" },
  { title: "Update dependencies", description: "Patch versions only. 100% green tests required.", priority: "Low", status: "Done" },
] as const;

export function seed(service: TaskService): number {
  for (const t of SAMPLE) service.create({ ...t });
  return SAMPLE.length;
}
