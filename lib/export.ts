import { db, schema } from "@/db";
import { makeZip } from "@/lib/zip";

// Firm export (F101): every record of the main kinds, as CSV and JSON, in one zip. Admin-only (checked by the route).
// Never includes sign-in secrets: password hashes, sessions and Gmail tokens live in other tables and are left out.
type Row = Record<string, string | number | boolean | null>;

const cell = (v: unknown): string | number | boolean | null =>
  v instanceof Date ? v.toISOString() : v === undefined ? null : (v as string | number | boolean | null);
const clean = (r: Record<string, unknown>): Row => Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), cell(v)]));
const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

// CSV with a header row. Text that a spreadsheet would run as a formula (= + - @) is prefixed with ' (CSV injection).
export function toCsv(rows: Row[]): string {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const esc = (v: Row[string]) => {
    if (v === null) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c] ?? null)).join(","))].join("\r\n") + "\r\n";
}

export function firmRecords() {
  const users = db.select().from(schema.user).all();
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const matters = db.select().from(schema.matter).all();
  const matterNo = new Map(matters.map((m) => [m.id, m.number]));
  const contacts = db.select().from(schema.contact).all();
  const contactName = new Map(contacts.map((c) => [c.id, [c.firstName, c.lastName].filter(Boolean).join(" ")]));
  const clients = db.select().from(schema.matterClient).all();
  const links = db.select().from(schema.matterPerson).all();
  const invoices = db.select().from(schema.invoice).all();
  const invoiceNo = new Map(invoices.map((i) => [i.id, i.number]));
  const name = (id: string | null) => (id ? userName.get(id) ?? null : null);

  const sets: Record<string, Row[]> = {
    matters: matters.map((m) => clean({
      ...m,
      clients: clients.filter((c) => c.matterId === m.id).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((c) => contactName.get(c.contactId)).join("; "),
      attorneyName: name(m.attorneyId), paralegalName: name(m.paralegalId), originatedByName: name(m.originatedById),
    })),
    leads: db.select().from(schema.lead).all().map((l) => clean({ ...l, convertedMatterNumber: l.convertedMatterId ? matterNo.get(l.convertedMatterId) ?? null : null })),
    people: contacts.map((c) => clean({
      ...c,
      onMatters: [
        ...clients.filter((x) => x.contactId === c.id).map((x) => `${matterNo.get(x.matterId)} (${x.isPrimary ? "client" : "additional client"})`),
        ...links.filter((x) => x.contactId === c.id).map((x) => `${matterNo.get(x.matterId)} (${x.role.replace(/_/g, " ")})`),
      ].join("; "),
    })),
    staff: users.map((u) => clean({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, billableTargetHours: u.billableTargetHours, createdAt: u.createdAt })),
    tasks: db.select().from(schema.task).all().map((t) => clean({ ...t, matterNumber: matterNo.get(t.matterId) ?? null, ownerName: name(t.ownerId), completedByName: name(t.completedById) })),
    time_entries: db.select().from(schema.timeEntry).all().map((e) => clean({ ...e, hours: e.tenths / 10, matterNumber: matterNo.get(e.matterId) ?? null, userName: name(e.userId), invoiceNumber: e.invoiceId ? invoiceNo.get(e.invoiceId) ?? null : null })),
    invoices: invoices.map((i) => clean({ ...i, total: i.totalCents / 100, matterNumber: matterNo.get(i.matterId) ?? null, createdByName: name(i.createdById), sentByName: name(i.sentById) })),
    invoice_lines: db.select().from(schema.invoiceLine).all().map((l) => clean({ ...l, invoiceNumber: invoiceNo.get(l.invoiceId) ?? null })),
  };
  return sets;
}

export function buildExportZip(now = new Date()) {
  const sets = firmRecords();
  const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const files = Object.entries(sets).flatMap(([k, rows]) => [
    { name: `csv/${k}.csv`, data: Buffer.from("﻿" + toCsv(rows), "utf8") },
    { name: `json/${k}.json`, data: Buffer.from(JSON.stringify(rows, null, 2), "utf8") },
  ]);
  const counts = Object.fromEntries(Object.entries(sets).map(([k, rows]) => [k, rows.length]));
  files.unshift({ name: "README.txt", data: Buffer.from(
    `Open Case Manager export, ${now.toISOString()}\n\nOne CSV and one JSON file per record type:\n` +
    Object.entries(counts).map(([k, n]) => `  ${k}: ${n} rows`).join("\n") +
    "\n\nMoney columns ending in _cents are whole cents. Dates are YYYY-MM-DD; times are ISO 8601 (UTC).\n" +
    "Sign-in passwords, sessions and email tokens are never exported.\n", "utf8") });
  return { zip: makeZip(files, now), fileName: `open-case-manager-export-${stamp}.zip`, counts };
}
