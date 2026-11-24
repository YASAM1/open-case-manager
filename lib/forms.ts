import { desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { FIELD_TYPES, MAP_TARGETS, MAX_FIELDS, type FieldType, type FormField, type MapTarget } from "@/lib/form-fields";

const fieldSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6,16}$/),
  type: z.enum(Object.keys(FIELD_TYPES) as [FieldType, ...FieldType[]]),
  label: z.string().trim().min(1, "Every field needs a label.").max(120, "Keep field labels to 120 characters."),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  mapTo: z.enum(Object.keys(MAP_TARGETS) as [MapTarget, ...MapTarget[]]).nullable().optional(),
});

export const formSchema = z.object({
  caseType: z.enum(["pi", "family"], { message: "Choose the case type for leads from this form." }),
  title: z.string().trim().min(1, "Give the form a title.").max(120, "Keep the title to 120 characters."),
  intro: z.string().trim().max(1000, "Keep the intro to 1,000 characters."),
  fields: z
    .array(fieldSchema)
    .min(1, "Add at least one field.")
    .max(MAX_FIELDS, `A form can have up to ${MAX_FIELDS} fields.`)
    .refine((f) => new Set(f.map((x) => x.id)).size === f.length, "Field ids must be unique.")
    .refine((f) => f.every((x) => x.type !== "select" || x.mapTo === "referralSource" || x.mapTo === "contactPreference" || (x.options?.length ?? 0) >= 1), "Each dropdown needs at least one option.")
    .refine((f) => f.every((x) => !x.mapTo || (MAP_TARGETS[x.mapTo].types as readonly string[]).includes(x.type)), "A field is mapped to a CMS field of a different type.")
    .refine((f) => { const m = f.map((x) => x.mapTo).filter(Boolean); return new Set(m).size === m.length; }, "Each CMS field can be mapped only once."),
});

const parse = (row: typeof schema.intakeForm.$inferSelect) => ({ ...row, fieldList: JSON.parse(row.fields) as FormField[] });

export function listForms() {
  return db.select().from(schema.intakeForm).where(isNull(schema.intakeForm.archivedAt)).orderBy(desc(schema.intakeForm.createdAt)).all().map(parse);
}

// Public lookup by token: only live forms, and only what the public page needs.
export function getPublicForm(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const row = db.select().from(schema.intakeForm).where(eq(schema.intakeForm.publicToken, token)).get();
  if (!row || row.archivedAt) return null;
  return { id: row.id, title: row.title, intro: row.intro, caseType: row.caseType, fieldList: JSON.parse(row.fields) as FormField[] };
}

export function getForm(formId: string) {
  const row = db.select().from(schema.intakeForm).where(eq(schema.intakeForm.id, formId)).get();
  return row ? parse(row) : null;
}

// Submissions linked to a lead, newest first (F066).
export function leadSubmissions(leadId: string) {
  return db.select({ s: schema.formSubmission, title: schema.intakeForm.title })
    .from(schema.formSubmission)
    .innerJoin(schema.intakeForm, eq(schema.intakeForm.id, schema.formSubmission.formId))
    .where(eq(schema.formSubmission.leadId, leadId))
    .orderBy(desc(schema.formSubmission.createdAt))
    .all()
    .map((r) => ({
      ...r.s, formTitle: r.title,
      answerList: JSON.parse(r.s.answers) as { fieldId: string; label: string; type: string; value: string }[],
      fileList: JSON.parse(r.s.files) as { name: string; size: number }[],
    }));
}
