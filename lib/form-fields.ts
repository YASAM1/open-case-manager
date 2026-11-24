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

export type FormField = {
  id: string; // stable key used in submissions
  type: FieldType;
  label: string;
  required: boolean;
  options?: string[]; // dropdown only
};

export const MAX_FIELDS = 30;
