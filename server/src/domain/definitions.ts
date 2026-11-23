export const STATUSES = ["Todo", "In Progress", "Done"] as const;
export const PRIORITIES = ["Low", "Medium", "High"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export const DEFAULT_STATUS: Status = "Todo";
export const DEFAULT_PRIORITY: Priority = "Medium";
