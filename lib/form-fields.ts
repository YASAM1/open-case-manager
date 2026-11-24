// Shared (client + server) definitions for intake form fields (F062).
export const FIELD_TYPES = {
  text: "Short text",
  email: "Email",
  phone: "Phone",
  date: "Date",
  select: "Dropdown",
  textarea: "Long text",
  file: "File upload",
} as const;
export type FieldType = keyof typeof FIELD_TYPES;

// CMS fields a form field can fill (F063), with the field types that fit each one.
export const MAP_TARGETS = {
  clientName: { label: "Client name", types: ["text"] },
  additionalClientName: { label: "Additional client", types: ["text"] },
  email: { label: "Client email", types: ["email"] },
  phone: { label: "Client phone", types: ["phone"] },
  incidentDate: { label: "Incident date", types: ["date"] },
  opposingParty: { label: "Opposing party", types: ["text"] },
  description: { label: "What happened (summary)", types: ["textarea", "text"] },
  referralSource: { label: "Referral source", types: ["select"] }, // options come from the shared list (F122)
  referredBy: { label: "Referred by", types: ["text"] },
  contactPreference: { label: "Best way to reach", types: ["select"] }, // fixed options (F128)
  documents: { label: "Documents (saved to the record)", types: ["file"] },
} as const satisfies Record<string, { label: string; types: readonly FieldType[] }>;
export type MapTarget = keyof typeof MAP_TARGETS;

// F128: how the client prefers to be contacted. Dropdowns mapped to "Best way to reach" use these fixed options.
export const CONTACT_PREFERENCES = { phone: "Phone call", text: "Text message", email: "Email" } as const;
export type ContactPreference = keyof typeof CONTACT_PREFERENCES;
export const PREFERENCE_CHIP: Record<ContactPreference, string> = { phone: "Prefers phone calls", text: "Prefers text", email: "Prefers email" };
export const preferenceFromLabel = (label: string): ContactPreference | null =>
  (Object.keys(CONTACT_PREFERENCES) as ContactPreference[]).find((k) => CONTACT_PREFERENCES[k] === label) ?? null;

export type FormField = {
  id: string; // stable key used in submissions
  type: FieldType;
  label: string;
  required: boolean;
  options?: string[]; // dropdown only (ignored when mapped to referralSource)
  mapTo?: MapTarget | null;
};

export const MAX_FIELDS = 30;
