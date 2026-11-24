// One phone format everywhere (F120): "(555) 010-1234".
// Accepts any punctuation or spacing, and an optional leading US country code 1.
export const PHONE_ERROR = "Enter a 10-digit phone number, like (555) 010-1234.";

export function normalizePhone(input: string | null | undefined): string | null {
  const digits = (input ?? "").replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (ten.length !== 10) return null;
  return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
}
