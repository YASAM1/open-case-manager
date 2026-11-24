"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { formSchema } from "@/lib/forms";

export type FormBuilderState = { error?: string; attempt?: number };

function read(fd: FormData) {
  let fields: unknown = [];
  try { fields = JSON.parse(String(fd.get("fields") ?? "[]")); } catch { /* invalid JSON -> zod error */ }
  return formSchema.safeParse({ caseType: String(fd.get("caseType") ?? ""), title: String(fd.get("title") ?? ""), intro: String(fd.get("intro") ?? ""), fields });
}

// F062: save a new intake form (staff only; any role can build forms).
export async function createForm(_prev: FormBuilderState, fd: FormData): Promise<FormBuilderState> {
  const me = await requireUser();
  const p = read(fd);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form.", attempt: Date.now() };
  const id = crypto.randomUUID();
  db.transaction((tx) => {
    tx.insert(schema.intakeForm).values({ id, caseType: p.data.caseType, title: p.data.title, intro: p.data.intro || null, fields: JSON.stringify(p.data.fields), createdById: me.id }).run();
    audit(tx, me, "create", "intake_form", id, `Created intake form “${p.data.title}” with ${p.data.fields.length} fields`);
  });
  revalidatePath("/forms");
  redirect("/forms");
}

// F064: create (once) the form's unguessable public token and return the path.
export async function getFormLink(formId: string): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const me = await requireUser();
  const f = db.select().from(schema.intakeForm).where(eq(schema.intakeForm.id, formId)).get();
  if (!f || f.archivedAt) return { ok: false, error: "This form no longer exists." };
  if (f.publicToken) return { ok: true, path: `/f/${f.publicToken}` };
  const token = randomBytes(32).toString("base64url"); // 43 chars, 256 bits
  db.transaction((tx) => {
    tx.update(schema.intakeForm).set({ publicToken: token, updatedAt: new Date() }).where(eq(schema.intakeForm.id, formId)).run();
    audit(tx, me, "update", "intake_form", formId, `Created a public link for intake form “${f.title}”`);
  });
  revalidatePath("/forms");
  return { ok: true, path: `/f/${token}` };
}

export async function updateForm(formId: string, _prev: FormBuilderState, fd: FormData): Promise<FormBuilderState> {
  const me = await requireUser();
  const p = read(fd);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Check the form.", attempt: Date.now() };
  const before = db.select().from(schema.intakeForm).where(eq(schema.intakeForm.id, formId)).get();
  if (!before || before.archivedAt) return { error: "This form no longer exists.", attempt: Date.now() };
  db.transaction((tx) => {
    tx.update(schema.intakeForm).set({ caseType: p.data.caseType, title: p.data.title, intro: p.data.intro || null, fields: JSON.stringify(p.data.fields), updatedAt: new Date() })
      .where(eq(schema.intakeForm.id, formId)).run();
    audit(tx, me, "update", "intake_form", formId, `Edited intake form “${p.data.title}” (${p.data.fields.length} fields)`);
  });
  revalidatePath("/forms");
  redirect("/forms");
}
