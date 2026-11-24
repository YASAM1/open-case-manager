import { z } from "zod";
import { CASE_TYPE_KEYS, REFERRAL_SOURCES } from "@/lib/domain";

// Server-side validation for every form (CLAUDE.md: validate every input with zod).
const name = (label: string, max = 160) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

export const matterFormSchema = z.object({
  clientName: name("Client name"),
  matterName: name("Matter name", 200),
  caseType: z.enum(CASE_TYPE_KEYS as ["pi", "family"], { message: "Choose Family Law or Personal Injury." }),
  opposingParty: z.string().trim().max(160, "Opposing party must be 160 characters or fewer."),
  attorneyId: z.string().trim().min(1, "Choose the responsible attorney."),
  // Chat's extra field (F008): one shared list of referral sources (spec §6).
  referralSource: z.union([z.literal(""), z.enum(REFERRAL_SOURCES, { message: "Choose a referral source from the list." })]),
  referredBy: z.string().trim().max(160, "Referred by must be 160 characters or fewer."),
});
export type MatterFormValues = z.input<typeof matterFormSchema>;

export type FormState<V> = {
  errors?: Partial<Record<keyof V | "form", string>>;
  values?: Partial<Record<keyof V, string>>;
  // Changes on every failed submit so the form remounts with the submitted values
  // (React 19 resets uncontrolled fields after an action, which would clear selects).
  attempt?: number;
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
  email: z.union([z.literal(""), z.string().trim().max(254).email("Enter an email like name@example.com.")]),
  phone: z.string().trim().max(40, "Phone must be 40 characters or fewer."),
  caseType: z.enum(CASE_TYPE_KEYS as ["pi", "family"], { message: "Choose Family Law or Personal Injury." }),
  referralSource: z.union([z.literal(""), z.enum(REFERRAL_SOURCES, { message: "Choose a source from the list." })]),
});
export type LeadFormValues = z.input<typeof leadFormSchema>;
