import { amountToCents } from "@/lib/money";

// CSV ad-spend import (F090): parse + validate, shared by the preview and the import (which re-checks everything).
export type CsvRow = { line: number; month: string; channel: string; amount: string; cents: number | null; canonical: string | null; error: string | null };
export const MAX_CSV_BYTES = 200_000;
export const MAX_CSV_ROWS = 500;

// Minimal RFC-4180-style parser: commas, quoted fields, doubled quotes, CRLF.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export function validateSpendCsv(text: string, channels: string[]): { rows: CsvRow[]; error: string | null; columns: string[] } {
  if (text.length > MAX_CSV_BYTES) return { rows: [], error: "That file is larger than 200 KB. Split it into smaller files.", columns: [] };
  const all = parseCsv(text.replace(/^﻿/, ""));
  if (!all.length) return { rows: [], error: "The file is empty.", columns: [] };
  const header = all[0].map((h) => h.trim().toLowerCase());
  const idx = { month: header.indexOf("month"), channel: header.indexOf("channel"), amount: header.indexOf("amount") };
  const missing = (Object.keys(idx) as (keyof typeof idx)[]).filter((k) => idx[k] < 0);
  if (missing.length) return { rows: [], error: `The first row must name the columns month, channel and amount. Missing: ${missing.join(", ")}.`, columns: header };
  if (all.length - 1 > MAX_CSV_ROWS) return { rows: [], error: `Up to ${MAX_CSV_ROWS} rows per file.`, columns: header };
  const byLower = new Map(channels.map((c) => [c.toLowerCase(), c]));
  const rows = all.slice(1).map((r, i): CsvRow => {
    const month = (r[idx.month] ?? "").trim(), channel = (r[idx.channel] ?? "").trim(), amount = (r[idx.amount] ?? "").trim();
    const problems: string[] = [];
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) problems.push(month ? `“${month}” isn't a month like 2026-11` : "the month is missing");
    const canonical = byLower.get(channel.toLowerCase()) ?? null;
    if (!canonical) problems.push(channel ? `${channel} isn't a channel yet` : "the channel is missing");
    const cents = amountToCents(amount);
    if (cents === null) problems.push(amount ? `“${amount}” isn't an amount` : "the amount is missing");
    return { line: i + 1, month, channel, amount, cents, canonical, error: problems.length ? problems.join(", and ") : null };
  });
  return { rows, error: null, columns: header };
}

export const CSV_TEMPLATE = "month,channel,amount\n2026-11,Google Ads,11200\n2026-11,Meta ad,6800\n";
