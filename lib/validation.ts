import { z } from "zod";
import { CASE_TYPE_KEYS } from "@/lib/domain";
import { PHONE_ERROR, normalizePhone } from "@/lib/phone";

// Server-side validation for every form (CLAUDE.md: validate every input with zod).

// Optional phone: blank, or anything with 10 digits. Output is the standard format (F120).
const phoneField = z
  .string()
  .trim()
  .max(40, PHONE_ERROR)
  .refine((v) => v === "" || normalizePhone(v) !== null, PHONE_ERROR)
  .transform((v) => (v === "" ? "" : normalizePhone(v)!));
const emailField = z.union([z.literal(""), z.string().trim().max(254).email("Enter an email like name@example.com.")]);
// F125: incident date (not in the future) and the government-defendant checkbox.
const optionalDate = z.string().trim().refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && v >= "1900-01-01" && v <= new Date().toLocaleDateString("en-CA")), "Enter a past date, or leave it blank.");
const checkbox = z.string().transform((v) => v === "on" || v === "1" || v === "true");
const referralField = z.string().trim().max(60, "Choose a referral source from the list.");
const name = (label: string, max = 160) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

export const matterFormSchema = z.object({
  clientName: name("Client name"),
  additionalClientName: z.string().trim().max(160, "Additional client name must be 160 characters or fewer."), // F119
  clientPhone: phoneField,
  clientEmail: emailField,
  matterName: name("Matter name", 200),
  caseType: z.enum(CASE_TYPE_KEYS as ["pi", "family"], { message: "Choose Family Law or Personal Injury." }),
  opposingParty: z.string().trim().max(160, "Opposing party must be 160 characters or fewer."),
  incidentDate: optionalDate,
  governmentDefendant: checkbox,
  attorneyId: z.string().trim().min(1, "Choose the responsible attorney."),
  // Chat's extra field (F008): one shared list of referral sources (spec §6).
  referralSource: referralField, // checked against the shared list in the action (F122)
  referredBy: z.string().trim().max(160, "Referred by must be 160 characters or fewer."),
});
export type MatterFormValues = z.input<typeof matterFormSchema>;

export type FormState<V> = {
  errors?: Partial<Record<keyof V | "form", string>>;
  values?: Partial<Record<keyof V, string>>;
  // Changes on every failed submit so the form remounts with the submitted values
  // (React 19 resets uncontrolled fields after an action, which would clear selects).
  attempt?: number;
  // Set when a possible duplicate was found and the user hasn't chosen "Create anyway" (F118).
  duplicate?: { id: string; number: string; name: string };
};

export function fieldErrors<V>(error: z.ZodError): FormState<V>["errors"] {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out as FormState<V>["errors"];
}

// "Zoë Ñúñez-Østergaard Abernathy-Whitfield" -> first "Zoë", last "Ñúñez-Østergaard Abernathy-Whitfield"
export function splitName(full: string) {
  const t = full.trim().replace(/\s+/g, " ");
  const i = t.indexOf(" ");
  return i === -1 ? { firstName: t, lastName: "" } : { firstName: t.slice(0, i), lastName: t.slice(i + 1) };
}

export const leadFormSchema = z.object({
  name: name("Name"),
  additionalClientName: z.string().trim().max(160, "Additional client name must be 160 characters or fewer."), // F072
  contactPreference: z.enum(["", "phone", "text", "email"], "Choose how they prefer to be contacted."), // F128
  email: emailField,
  phone: phoneField,
  caseType: z.enum(CASE_TYPE_KEYS as ["pi", "family"], { message: "Choose Family Law or Personal Injury." }),
  referralSource: referralField, // checked against the shared list in the action (F122)
  referredBy: z.string().trim().max(160, "Referred by must be 160 characters or fewer."),
});
export type LeadFormValues = z.input<typeof leadFormSchema>;

const percentField = (label: string) => z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{1,2}(\.\d)?%?$/.test(v) && Number(v.replace("%", "")) > 0 && Number(v.replace("%", "")) <= 60), `${label}: enter a percentage from 1 to 60, like 33.`)
  .transform((v) => (v === "" ? null : Number(v.replace("%", ""))));

export const matterEditSchema = z.object({
  matterName: name("Matter name", 200),
  incidentDate: optionalDate,
  governmentDefendant: checkbox,
  stage: z.string().trim().min(1, "Choose a stage."), // checked against the case type's stages in the action
  attorneyId: z.string().trim().min(1, "Choose the responsible attorney."),
  paralegalId: z.string().trim(),
  referralSource: referralField, // checked against the shared list in the action (F122)
  referredBy: z.string().trim().max(160, "Referred by must be 160 characters or fewer."),
  description: z.string().trim().max(2000, "Summary must be 2,000 characters or fewer."),
  // Billing rate in dollars, e.g. "325" or "325.50". Admins and attorneys only (F021).
  hourlyRate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\$?\d{1,5}(\.\d{1,2})?$/.test(v), "Enter an hourly rate like 325 or 325.50.")
    .transform((v) => (v === "" ? null : Math.round(Number(v.replace("$", "")) * 100))),
  // Fee arrangement (F127). Which of these are required depends on feeType (checked in the action).
  feeType: z.enum(["", "contingency", "hourly", "flat", "flat_hourly"], "Choose a fee type."),
  contingencyPct: percentField("Contingency %"),
  contingencySuitPct: percentField("Higher % if suit is filed"),
  flatFee: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\$?\d{1,3}(,?\d{3})*(\.\d{1,2})?$/.test(v), "Enter a flat fee like 4500 or 4,500.")
    .transform((v) => (v === "" ? null : Math.round(Number(v.replace(/[$,]/g, "")) * 100))),
});
export type MatterEditValues = z.input<typeof matterEditSchema>;

export const leadEditSchema = leadFormSchema.extend({
  status: z.enum(["New", "Contacted", "Qualified", "Engaged", "Declined"], { message: "Choose a status." }),
  notes: z.string().trim().max(2000, "Notes must be 2,000 characters or fewer."),
});
export type LeadEditValues = z.input<typeof leadEditSchema>;

// Lists which fields changed, for the audit summary: "name, attorney".
export function changedFields<T extends Record<string, unknown>>(before: T, after: Partial<T>, labels: Partial<Record<keyof T, string>>) {
  return (Object.keys(after) as (keyof T)[])
    .filter((k) => (before[k] ?? null) !== (after[k] ?? null))
    .map((k) => labels[k] ?? String(k));
}

export const personSchema = z.object({
  name: name("Name"),
  role: z.enum(["opposing_party", "opposing_counsel", "witness", "referring_attorney", "insurance_adjuster", "other"], { message: "Choose a role." }),
  organization: z.string().trim().max(160, "Organization must be 160 characters or fewer."),
  email: emailField,
  phone: phoneField,
});
export type PersonValues = z.input<typeof personSchema>;

export const personLinkSchema = z.object({
  existingContactId: z.string().trim().min(1, "Choose a person."),
  role: personSchema.shape.role,
});
