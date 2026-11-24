"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formatDate } from "@/lib/format";

export type TaskFormState = { errors?: Partial<Record<"title" | "ownerId" | "dueDate" | "form", string>>; values?: Record<string, string>; ok?: boolean; attempt?: number };

const taskSchema = z.object({
  title: z.string().trim().min(1, "Give the task a title.").max(200, "Keep the title to 200 characters."),
  ownerId: z.string().trim().min(1, "Choose who owns this task."),
  dueDate: z.string().trim().refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Choose a valid due date."),
});

// F039: add a task to a matter (any signed-in staff member).
export async function addTask(matterId: string, _prev: TaskFormState, fd: FormData): Promise<TaskFormState> {
  const me = await requireUser();
  const raw = { title: String(fd.get("title") ?? ""), ownerId: String(fd.get("ownerId") ?? ""), dueDate: String(fd.get("dueDate") ?? "") };
  const p = taskSchema.safeParse(raw);
  if (!p.success) {
    const errors: TaskFormState["errors"] = {};
    for (const i of p.error.issues) errors[String(i.path[0]) as "title"] ??= i.message;
    return { errors, values: raw, attempt: Date.now() };
  }
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { errors: { form: "This matter is no longer open." }, values: raw, attempt: Date.now() };
  const owner = db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user)
    .where(and(eq(schema.user.id, p.data.ownerId), inArray(schema.user.role, ["admin", "attorney", "paralegal"]))).get();
  if (!owner) return { errors: { ownerId: "Choose someone from the list." }, values: raw, attempt: Date.now() };

  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.task).values({ id, matterId, title: p.data.title, ownerId: owner.id, dueDate: p.data.dueDate || null, source: "manual" }).run();
    audit(tx, me, "create", "matter", matterId, `Added task “${p.data.title}” for ${owner.name}${p.data.dueDate ? `, due ${formatDate(p.data.dueDate)}` : ""} on ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  return { ok: true, attempt: Date.now() };
}

// F040: tick to complete (records who and when), untick to reopen. Audit-logged.
export async function setTaskDone(taskId: string, done: boolean): Promise<{ ok: boolean; error?: string }> {
  const me = await requireUser();
  const t = db.select().from(schema.task).where(eq(schema.task.id, taskId)).get();
  if (!t) return { ok: false, error: "This task no longer exists." };
  const m = db.select({ number: schema.matter.number, archivedAt: schema.matter.archivedAt }).from(schema.matter).where(eq(schema.matter.id, t.matterId)).get();
  if (!m || m.archivedAt) return { ok: false, error: "This matter is archived." };
  if (!!t.completedAt === done) return { ok: true };
  db.transaction((tx) => {
    tx.update(schema.task)
      .set(done ? { completedAt: new Date(), completedById: me.id, updatedAt: new Date() } : { completedAt: null, completedById: null, updatedAt: new Date() })
      .where(eq(schema.task.id, taskId)).run();
    audit(tx, me, "update", "matter", t.matterId, `${done ? "Completed" : "Reopened"} task “${t.title}” on ${m.number}`);
  });
  revalidatePath(`/matters/${t.matterId}`);
  revalidatePath("/tasks");
  return { ok: true };
}

export type KeyDateState = { errors?: Partial<Record<"label" | "date" | "form", string>>; values?: Record<string, string>; ok?: boolean; attempt?: number };

const keyDateSchema = z.object({
  label: z.string().trim().min(1, "Name the date, e.g. Mediation.").max(120, "Keep the label to 120 characters."),
  date: z.string().trim().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v >= "1900-01-01" && v <= "2100-12-31", "Choose a valid date."),
});

// F043: add a key date (hearing, mediation, statute of limitations…) to a matter.
export async function addKeyDate(matterId: string, _prev: KeyDateState, fd: FormData): Promise<KeyDateState> {
  const me = await requireUser();
  const raw = { label: String(fd.get("label") ?? ""), date: String(fd.get("date") ?? "") };
  const p = keyDateSchema.safeParse(raw);
  if (!p.success) {
    const errors: KeyDateState["errors"] = {};
    for (const i of p.error.issues) errors[String(i.path[0]) as "label"] ??= i.message;
    return { errors, values: raw, attempt: Date.now() };
  }
  const m = db.select().from(schema.matter).where(eq(schema.matter.id, matterId)).get();
  if (!m || m.archivedAt) return { errors: { form: "This matter is no longer open." }, values: raw, attempt: Date.now() };
  db.transaction((tx) => {
    tx.insert(schema.keyDate).values({ id: crypto.randomUUID(), matterId, label: p.data.label, date: p.data.date }).run();
    audit(tx, me, "create", "matter", matterId, `Added key date “${p.data.label}” on ${formatDate(p.data.date)} to ${m.number}`);
  });
  revalidatePath(`/matters/${matterId}`);
  revalidatePath("/matters");
  return { ok: true, attempt: Date.now() };
}
