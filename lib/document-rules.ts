// Upload rules for matter documents (F047), shared by the browser (early, friendly check) and the server
// (the real check). Safe to import on the client.
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_TYPES = {
  pdf: { label: "PDF", mime: "application/pdf" },
  docx: { label: "Word", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  png: { label: "PNG", mime: "image/png" },
  jpg: { label: "JPG", mime: "image/jpeg" },
} as const;
export type DocumentExt = keyof typeof DOCUMENT_TYPES;
export const DOCUMENT_ACCEPT = ".pdf,.docx,.png,.jpg,.jpeg";
export const TYPE_MESSAGE = "Upload a PDF, Word (.docx), PNG or JPG file.";
export const SIZE_MESSAGE = "This file is larger than 10 MB. Upload a file of 10 MB or less.";

export function extOf(name: string): DocumentExt | null {
  const e = name.toLowerCase().split(".").pop() ?? "";
  if (e === "jpeg" || e === "jpg") return "jpg";
  return e === "pdf" || e === "docx" || e === "png" ? e : null;
}

// Name and size only (the browser can't read magic bytes before upload cheaply). Returns an error or null.
export function checkFileBasics(name: string, size: number): string | null {
  if (!extOf(name)) return TYPE_MESSAGE;
  if (size > MAX_DOCUMENT_BYTES) return SIZE_MESSAGE;
  if (size === 0) return "This file is empty.";
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
