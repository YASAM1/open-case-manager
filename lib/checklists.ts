import { z } from "zod";

// Checklist items shared by matter templates (F073) and stage checklists (F074). Safe to import on the client.
export type ChecklistItem = { title: string; dueInDays: number; owner: "attorney" | "paralegal" };
export type KeyDateItem = { label: string; daysAfterOpening: number };

export const checklistItemSchema = z.object({
  title: z.string().trim().min(1, "Every task needs a title.").max(160, "Keep task titles to 160 characters."),
  dueInDays: z.number().int("Due in days must be a whole number.").min(0, "Due in days can't be negative.").max(365, "Due in days must be 365 or less."),
  owner: z.enum(["attorney", "paralegal"]),
});
export const keyDateItemSchema = z.object({
  label: z.string().trim().min(1, "Every key date needs a label.").max(120, "Keep key date labels to 120 characters."),
  daysAfterOpening: z.number().int("Days must be a whole number.").min(0).max(3650),
});
export const checklistSchema = z.array(checklistItemSchema).max(30, "Up to 30 tasks.");
export const keyDatesSchema = z.array(keyDateItemSchema).max(20, "Up to 20 key dates.");

export const addDays = (n: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};
