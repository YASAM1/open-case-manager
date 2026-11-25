import { inArray, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { runSearch } from "@/lib/conflict-checks";
import { parseCsv } from "@/lib/csv-spend";
import type { CurrentUser } from "@/lib/current-user";
import { CASE_TYPES, CLOSED_STAGE, STAGES, type CaseType } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { nextMatterNumber } from "@/lib/matter-number";
import { normalizePhone } from "@/lib/phone";
import { referralLabels } from "@/lib/referral-sources";
import { suggestSol } from "@/lib/sol";

// Legacy tracker import (F130). The old "CASE TRACKER v2" rows (docs/spec.md §1–4) are messy on purpose:
// dates in 5+ formats, phones in 6, "Client v. Opposing party" in one box, free-text statuses, duplicate file numbers.
// parseLegacy() normalizes and flags every row; importLegacy() re-runs it and creates leads and matters.
export const MAX_LEGACY_BYTES = 200_000;
export const MAX_LEGACY_ROWS = 500;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Name = { first: string; last: string };
type Fee = { feeType: "contingency" | "hourly" | "flat" | "flat_hourly"; contingencyPct?: number; contingencySuitPct?: number; hourlyRateCents?: number; flatFeeCents?: number; label: string };

export type LegacyRow = {
  line: number;
  fileNo: string;
  source: { clientOpp: string; type: string; status: string };
  kind: "matter" | "lead" | null;
  caseType: CaseType | null;
  stage: string | null;
  client: Name | null;
  additional: Name | null;
  opposing: string | null;
  opened: string | null;
  incident: string | null;
  phone: string | null;
  attorney: { id: string; name: string } | null;
  referral: string | null;
  referredBy: string | null;
  fee: Fee | null;
  government: boolean;
  outcome: { cents: number | null } | null;
  notes: string;
  fixes: string[]; // what the import changed, so a person can check it
  errors: string[]; // blocks the row: fix the file and upload again, or skip it
  dupLines: number[]; // other rows with the same file number
  imported: string | null; // already imported as this record
  conflicts: { name: string; role: string; record: string }[]; // conflict-search hits: skip, or an admin approves
};

const fullName = (n: Name) => [n.first, n.last].filter(Boolean).join(" ");
const COLS = {
  fileNo: ["no", "file", "fileno", "filenumber"],
  opened: ["opened", "dateopened"],
  clientOpp: ["clientopp", "clientoppparty", "clientopposingparty", "client"],
  type: ["type", "casetype"],
  status: ["status", "stage"],
  atty: ["atty", "attorney"],
  phone: ["phone"],
  incident: ["incident", "incidentdt", "incidentdate"],
  src: ["src", "source"],
  fee: ["fee"],
  notes: ["notes"],
} as const;

// ---- Dates: ISO, or US month/day with a 2- or 4-digit year. "04-01-2026" is read as April 1 (US firm rule).
export function parseDate(raw: string): { iso: string | null; note: string | null } {
  const s = raw.trim();
  if (!s) return { iso: null, note: null };
  let y: number, m: number, d: number;
  let iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let us = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (us) { m = Number(us[1]); d = Number(us[2]); y = Number(us[3]); if (us[3].length === 2) y += 2000; }
  else return { iso: null, note: `“${s}” isn't a date` };
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return { iso: null, note: `“${s}” isn't a real date` };
  const out = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  iso = null; us = s.match(/^(\d{1,2})[/.-](\d{1,2})/);
  const ambiguous = us && Number(us[1]) <= 12 && Number(us[2]) <= 12 && us[1] !== us[2] && !/^\d{4}/.test(s);
  return { iso: out, note: out === s ? null : `${s} → ${out}${ambiguous ? " (read as month/day)" : ""}` };
}

// ---- Names: "Last, First" or "First Last".
function parseName(raw: string): Name | null {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return null;
  if (s.includes(",")) {
    const [last, ...rest] = s.split(",");
    return { first: rest.join(",").trim(), last: last.trim() };
  }
  const parts = s.split(" ");
  return parts.length === 1 ? { first: s, last: "" } : { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}
const ORG = /\b(llc|l\.l\.c|inc|corp|co|company|ltd|llp|group|markets?|freight|rideshare|apartments?|insurance|transit|auth|authority|services|hospital|city|county|state|district|department|school)\b\.?/i;
const GOV = /\b(transit|auth|authority|city of|county|state of|department|district|municipal|school district)\b/i; // word boundaries: "Estate" doesn't count (spec M9)

function splitParties(raw: string) {
  const s = raw.trim();
  const v = s.split(/\s+v\.?\s+|\s+vs\.?\s+/i);
  const [left, right] = v.length > 1 ? [v[0], v.slice(1).join(" v. ")] : s.split(/\s+\/\s+/).length > 1 ? [s.split(/\s+\/\s+/)[0], s.split(/\s+\/\s+/).slice(1).join(" / ")] : [s, ""];
  const clients = left.split(/\s*&\s*|\s*;\s*/).map(parseName).filter((n): n is Name => !!n && !!n.first);
  const oppRaw = right.trim();
  const opposing = !oppRaw ? null : ORG.test(oppRaw) || !oppRaw.includes(",") ? oppRaw : fullName(parseName(oppRaw)!);
  return { clients, opposing, split: v.length > 1 || !!oppRaw };
}

function caseTypeOf(type: string): CaseType | null {
  const t = type.toLowerCase();
  if (/^\s*pi\b|injur|accident/.test(t)) return "pi";
  if (/famil|divorce|custody|support|dissolution/.test(t)) return "family";
  return null;
}

const STATUS_MAP: Record<CaseType, [RegExp, string][]> = {
  pi: [[/intake|new/, "Intake"], [/investigat/, "Investigation"], [/treat/, "Treatment"], [/demand/, "Demand"], [/negotiat|offer/, "Negotiation"], [/litigat|suit|lawsuit/, "Litigation"], [/closed|settled/, CLOSED_STAGE]],
  family: [[/consult|intake|new/, "Consultation"], [/retain/, "Retained"], [/petition/, "Petition Filed"], [/disclos/, "Disclosures"], [/mediat/, "Mediation"], [/hearing|trial/, "Hearing"], [/judgment|decree/, "Judgment"], [/closed/, CLOSED_STAGE]],
};

function parseFee(raw: string): { fee: Fee | null; note: string | null } {
  const s = raw.trim();
  if (!s) return { fee: null, note: null };
  const money = (x: string) => Math.round(Number(x.replace(/,/g, "")) * 100);
  let m = s.match(/(\d+(?:\.\d+)?)\s*%\s*\/\s*(\d+(?:\.\d+)?)\s*%/);
  if (m) return { fee: { feeType: "contingency", contingencyPct: Number(m[1]), contingencySuitPct: Number(m[2]), label: `Contingency ${m[1]}% (${m[2]}% if suit filed)` }, note: null };
  m = s.match(/flat\s*\$?\s*([\d,]+(?:\.\d+)?)\s*\+\s*hourly/i);
  if (m) return { fee: { feeType: "flat_hourly", flatFeeCents: money(m[1]), label: `Flat ${formatMoney(money(m[1]))} + hourly` }, note: null };
  m = s.match(/flat\s*\$?\s*([\d,]+(?:\.\d+)?)/i);
  if (m) return { fee: { feeType: "flat", flatFeeCents: money(m[1]), label: `Flat ${formatMoney(money(m[1]))}` }, note: null };
  m = s.match(/hourly\s*\$?\s*([\d,]+(?:\.\d+)?)|\$\s*([\d,]+(?:\.\d+)?)\s*\/\s*h/i);
  if (m) { const c = money(m[1] ?? m[2]); return { fee: { feeType: "hourly", hourlyRateCents: c, label: `Hourly ${formatMoney(c)}/h` }, note: null }; }
  m = s.match(/(\d+(?:\.\d+)?)\s*%/);
  if (m) return { fee: { feeType: "contingency", contingencyPct: Number(m[1]), label: `Contingency ${m[1]}%` }, note: null };
  return { fee: null, note: `Fee “${s}” not recognized; kept in the notes` };
}

function mapSource(raw: string, labels: string[]): { referral: string | null; referredBy: string | null; note: string | null } {
  const s = raw.trim();
  if (!s) return { referral: null, referredBy: null, note: null };
  const t = s.toLowerCase();
  const by = s.replace(/^referral\s*[-:–]\s*/i, "").trim();
  let referral: string;
  let referredBy: string | null = null;
  if (/^referral/.test(t) && /former client|past client|client/.test(t)) referral = "Past client";
  else if (/^referral/.test(t) && /\b(atty|attorney|esq|lawyer)\b/.test(t)) { referral = "Attorney referral"; referredBy = by; }
  else if (/^referral/.test(t)) { referral = "Referral partner"; referredBy = by || null; }
  else if (/google\s*ads?|adwords|ppc/.test(t)) referral = "Google Ads";
  else if (/google/.test(t)) referral = "Google search";
  else if (/instagram|\big\b/.test(t)) referral = "Instagram";
  else if (/facebook|\bfb\b/.test(t)) referral = "Facebook";
  else if (/meta/.test(t)) referral = "Meta ad";
  else if (/web|form|site/.test(t)) referral = "Website intake";
  else if (/walk/.test(t)) referral = "Walk-in";
  else if (/yelp|maps|local/.test(t)) referral = "Local search";
  else referral = "Other";
  if (!labels.includes(referral)) referral = labels.includes("Other") ? "Other" : labels[labels.length - 1];
  return { referral, referredBy, note: `Source “${s}” → ${referral}${referredBy ? ` (referred by ${referredBy})` : ""}` };
}

function matchAttorney(raw: string, staff: { id: string; name: string; initials: string; role: string }[]) {
  const s = raw.trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (!s) return null;
  const lawyers = staff.filter((u) => u.role !== "paralegal");
  return lawyers.find((u) => u.initials.toUpperCase() === s) ?? lawyers.find((u) => u.initials.toUpperCase() === s[0] + s[s.length - 1]) ?? undefined;
}

export function parseLegacy(text: string): { rows: LegacyRow[]; error: string | null; columns: string[] } {
  if (text.length > MAX_LEGACY_BYTES) return { rows: [], error: "That file is larger than 200 KB. Split it into smaller files.", columns: [] };
  const all = parseCsv(text.replace(/^﻿/, ""));
  if (!all.length) return { rows: [], error: "The file is empty.", columns: [] };
  const header = all[0].map((h) => h.trim());
  const norm = header.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const idx = Object.fromEntries(Object.entries(COLS).map(([k, names]) => [k, norm.findIndex((h) => (names as readonly string[]).includes(h))])) as Record<keyof typeof COLS, number>;
  const missing = (["clientOpp", "type", "status"] as const).filter((k) => idx[k] < 0);
  if (missing.length) return { rows: [], error: `The first row must name the tracker's columns. Missing: ${missing.map((k) => ({ clientOpp: "Client + Opp Party", type: "Type", status: "Status" })[k]).join(", ")}.`, columns: header };
  if (all.length - 1 > MAX_LEGACY_ROWS) return { rows: [], error: `Up to ${MAX_LEGACY_ROWS} rows per file.`, columns: header };

  const staff = db.select({ id: schema.user.id, name: schema.user.name, initials: schema.user.initials, role: schema.user.role }).from(schema.user).all();
  const labels = referralLabels();
  const cell = (r: string[], k: keyof typeof COLS) => (idx[k] >= 0 ? (r[idx[k]] ?? "").trim() : "");

  const rows = all.slice(1).map((r, i): LegacyRow => {
    const fixes: string[] = [];
    const errors: string[] = [];
    const clientOpp = cell(r, "clientOpp"), type = cell(r, "type"), status = cell(r, "status");

    const parties = splitParties(clientOpp);
    if (!parties.clients.length) errors.push("no client name");
    else if (parties.split || parties.clients.length > 1) fixes.push(`Split “${clientOpp}” → client ${parties.clients.map(fullName).join(" + ")}${parties.opposing ? `; opposing party ${parties.opposing}` : ""}`);
    else if (clientOpp.includes(",")) fixes.push(`Name “${clientOpp}” → ${fullName(parties.clients[0])}`);
    if (parties.clients.length > 2) errors.push("more than two clients in one row");

    const caseType = caseTypeOf(type);
    if (!caseType) errors.push(type ? `type “${type}” isn't Personal Injury or Family Law` : "the type is missing");
    let stage: string | null = null;
    if (caseType) {
      const s = status.toLowerCase();
      stage = STATUS_MAP[caseType].find(([re]) => re.test(s))?.[1] ?? null;
      if (!stage) errors.push(status ? `status “${status}” doesn't match a ${CASE_TYPES[caseType]} stage` : "the status is missing");
      else if (stage !== status) fixes.push(`Status “${status}” → ${stage}`);
    }

    const opened = parseDate(cell(r, "opened"));
    if (!cell(r, "opened")) errors.push("the opened date is missing");
    else if (!opened.iso) errors.push(`opened date ${opened.note}`);
    else if (opened.note) fixes.push(`Opened ${opened.note}`);
    const incident = parseDate(cell(r, "incident"));
    if (cell(r, "incident") && !incident.iso) errors.push(`incident date ${incident.note}`);
    else if (incident.note) fixes.push(`Incident ${incident.note}`);

    const rawPhone = cell(r, "phone");
    const phone = rawPhone ? normalizePhone(rawPhone) : null;
    if (rawPhone && !phone) errors.push(`phone “${rawPhone}” isn't a 10-digit number`);
    else if (phone && phone !== rawPhone) fixes.push(`Phone ${rawPhone} → ${phone}`);

    const rawAtty = cell(r, "atty");
    const atty = matchAttorney(rawAtty, staff);
    if (rawAtty && !atty) errors.push(`attorney “${rawAtty}” doesn't match an attorney's initials`);
    else if (atty && rawAtty.toUpperCase() !== atty.initials) fixes.push(`Atty ${rawAtty} → ${atty.name}`);

    // Not signed yet (first stage, nobody assigned) → a lead. Everything else → a matter at its stage.
    const first = caseType ? STAGES[caseType][0] : null;
    const kind = !caseType || !stage ? null : stage === first && !atty ? "lead" : "matter";
    if (kind === "lead") fixes.push("First stage with no attorney → imported as a lead");
    if (kind === "matter" && !atty) errors.push("a matter needs an attorney (Atty is blank)");

    const src = mapSource(cell(r, "src"), labels);
    if (src.note) fixes.push(src.note);
    const fee = parseFee(cell(r, "fee"));
    if (fee.note) fixes.push(fee.note);

    const government = caseType === "pi" && !!parties.opposing && GOV.test(parties.opposing);
    if (government) fixes.push(`Government defendant (${parties.opposing}): suggested SOL is 6 months from the incident; an attorney must confirm`);

    const notes = cell(r, "notes");
    let outcome: LegacyRow["outcome"] = null;
    if (stage === CLOSED_STAGE) {
      const amt = `${status} ${notes}`.match(/settle\w*\s*\$\s?([\d,]+(?:\.\d{2})?)\s*(k)?/i);
      outcome = { cents: amt ? Math.round(Number(amt[1].replace(/,/g, "")) * (amt[2] ? 1000 : 1) * 100) : null };
      fixes.push(`Closed → outcome Settled${outcome.cents ? ` ${formatMoney(outcome.cents)}` : ""} (from the notes)`);
    }

    return {
      line: i + 1, fileNo: cell(r, "fileNo"), source: { clientOpp, type, status }, kind, caseType, stage,
      client: parties.clients[0] ?? null, additional: parties.clients[1] ?? null, opposing: parties.opposing,
      opened: opened.iso, incident: incident.iso, phone, attorney: atty ? { id: atty.id, name: atty.name } : null,
      referral: src.referral, referredBy: src.referredBy, fee: fee.fee, government, outcome,
      notes: [
        `Imported from the legacy tracker${cell(r, "fileNo") ? ` (file #${cell(r, "fileNo")})` : ""}.`,
        notes ? `Legacy notes: ${notes}` : null,
        `Legacy row: “${clientOpp}” · type “${type}” · status “${status}”${cell(r, "fee") ? ` · fee “${cell(r, "fee")}”` : ""}${cell(r, "src") ? ` · source “${cell(r, "src")}”` : ""}${rawAtty ? ` · atty ${rawAtty}` : ""}`,
      ].filter(Boolean).join("\n"),
      fixes, errors, dupLines: [], imported: null, conflicts: [],
    };
  });

  // Duplicate file numbers in the file (spec M10), and file numbers imported before.
  const byFile = new Map<string, number[]>();
  for (const row of rows) if (row.fileNo) byFile.set(row.fileNo, [...(byFile.get(row.fileNo) ?? []), row.line]);
  for (const row of rows) if (row.fileNo) row.dupLines = (byFile.get(row.fileNo) ?? []).filter((l) => l !== row.line);
  const fileNos = [...byFile.keys()];
  if (fileNos.length) {
    const ms = db.select({ f: schema.matter.legacyFileNo, n: schema.matter.number }).from(schema.matter).where(inArray(schema.matter.legacyFileNo, fileNos)).all();
    const ls = db.select({ f: schema.lead.legacyFileNo, a: schema.lead.firstName, b: schema.lead.lastName }).from(schema.lead).where(inArray(schema.lead.legacyFileNo, fileNos)).all();
    for (const row of rows) {
      const m = ms.find((x) => x.f === row.fileNo), l = ls.find((x) => x.f === row.fileNo);
      if (m || l) row.imported = m ? `matter ${m.n}` : `lead ${[l!.a, l!.b].filter(Boolean).join(" ")}`;
    }
  }

  // Conflict search (F033) on everyone named in the row: clients, opposing party, referring person.
  for (const row of rows) {
    if (!row.client) continue;
    const names = [...new Set([row.client, row.additional].filter((n): n is Name => !!n).map(fullName).concat(row.opposing ? [row.opposing] : [], row.referredBy ? [row.referredBy.replace(/^(atty|attorney)\.?\s+/i, "")] : []))];
    row.conflicts = runSearch(names).flatMap((r) => r.hits.map((h) => ({ name: h.name, role: h.role, record: h.recordNumber ? `${h.recordNumber} · ${h.recordLabel}` : h.recordLabel })));
  }
  return { rows, error: null, columns: header };
}

// What still blocks a row, given the rows the person chose to skip.
export function blockers(row: LegacyRow, skipped: Set<number>) {
  const out = [...row.errors];
  const dups = row.dupLines.filter((l) => !skipped.has(l));
  if (dups.length) out.push(`file #${row.fileNo} is also on row ${dups.join(", ")}; skip all but one`);
  if (row.imported) out.push(`file #${row.fileNo} was already imported as ${row.imported}`);
  return out;
}

function matterName(row: LegacyRow) {
  const c = row.client!;
  const last = c.last || c.first;
  if (row.caseType === "pi") return row.opposing ? `${last} v. ${row.opposing.replace(/\.$/, "")}` : `${fullName(c)} · Personal Injury`;
  const t = row.source.type.toLowerCase();
  if (/divorce|dissolution/.test(t)) return `In re Marriage of ${last}`;
  if (/custody/.test(t)) return `${last} custody`;
  if (/support/.test(t)) return `${last} support`;
  return `${last} · Family Law`;
}

const id = () => crypto.randomUUID();

function insertImportedMatter(tx: Tx, me: CurrentUser, row: LegacyRow, approved: boolean) {
  const matterId = id();
  const caseType = row.caseType!;
  const [y, mo, d] = row.opened!.split("-").map(Number);
  const number = nextMatterNumber(tx, caseType, new Date(y, mo - 1, d));
  const sol = caseType === "pi" ? suggestSol(row.incident, row.government) : null;
  const names = [...new Set([row.client, row.additional].filter((n): n is Name => !!n).map(fullName).concat(row.opposing ? [row.opposing] : []))];

  tx.insert(schema.matter).values({
    id: matterId, number, name: matterName(row), caseType, stage: row.stage!, attorneyId: row.attorney!.id, originatedById: row.attorney!.id,
    referralSource: row.referral, referredBy: row.referredBy, description: `Imported from the legacy tracker${row.fileNo ? ` (file #${row.fileNo})` : ""}.`,
    openedOn: row.opened!, incidentDate: row.incident, governmentDefendant: row.government,
    ...(sol ? { solDate: sol, solStatus: "suggested" as const } : {}),
    feeType: row.fee?.feeType ?? (caseType === "pi" ? "contingency" : null), contingencyPct: row.fee?.contingencyPct ?? null, contingencySuitPct: row.fee?.contingencySuitPct ?? null,
    hourlyRateCents: row.fee?.hourlyRateCents ?? null, flatFeeCents: row.fee?.flatFeeCents ?? null,
    ...(row.outcome ? { outcome: "settled" as const, outcomeAmountCents: row.outcome.cents } : {}),
    legacyFileNo: row.fileNo || null,
  }).run();

  const clientId = id();
  tx.insert(schema.contact).values({ id: clientId, firstName: row.client!.first, lastName: row.client!.last, phone: row.phone }).run();
  tx.insert(schema.matterClient).values({ matterId, contactId: clientId, isPrimary: true }).run();
  if (row.additional) {
    const second = id();
    tx.insert(schema.contact).values({ id: second, firstName: row.additional.first, lastName: row.additional.last }).run();
    tx.insert(schema.matterClient).values({ matterId, contactId: second, isPrimary: false }).run();
  }
  if (row.opposing) {
    const opp = id();
    tx.insert(schema.contact).values({ id: opp, firstName: row.opposing, lastName: "" }).run();
    tx.insert(schema.matterPerson).values({ id: id(), matterId, contactId: opp, role: "opposing_party" }).run();
  }
  // No matter opens without a recorded conflict check (F034–F036). A hit needs the admin's explicit approval.
  const hit = row.conflicts.length > 0;
  tx.insert(schema.conflictCheck).values({
    id: id(), matterId, names: JSON.stringify(names), hitCount: row.conflicts.length, hits: JSON.stringify(row.conflicts),
    decision: hit ? "potential" : "cleared", note: hit ? "Found during the legacy tracker import." : null, runById: me.id,
    ...(hit && approved ? { approvedById: me.id, approvedAt: new Date(), approvalNote: "Approved by an admin during the legacy tracker import." } : {}),
  }).run();
  tx.insert(schema.note).values({ id: id(), matterId, authorId: me.id, body: row.notes }).run();
  audit(tx, me, "create", "matter", matterId, `Imported ${number} ${matterName(row)} from the legacy tracker${row.fileNo ? ` (file #${row.fileNo})` : ""} · stage ${row.stage}`);
  return { kind: "matter" as const, id: matterId, label: `${number} · ${matterName(row)}`, href: `/matters/${matterId}` };
}

function insertImportedLead(tx: Tx, me: CurrentUser, row: LegacyRow) {
  const leadId = id();
  const [y, mo, d] = row.opened!.split("-").map(Number);
  const when = new Date(y, mo - 1, d, 12);
  tx.insert(schema.lead).values({
    id: leadId, firstName: row.client!.first, lastName: row.client!.last, additionalClientName: row.additional ? fullName(row.additional) : null,
    phone: row.phone, caseType: row.caseType!, referralSource: row.referral, referredBy: row.referredBy, status: "New", channel: "manual",
    notes: row.notes, legacyFileNo: row.fileNo || null, createdAt: when, updatedAt: new Date(),
  }).run();
  audit(tx, me, "create", "lead", leadId, `Imported lead ${fullName(row.client!)} from the legacy tracker${row.fileNo ? ` (file #${row.fileNo})` : ""}`);
  return { kind: "lead" as const, id: leadId, label: fullName(row.client!), href: `/leads/${leadId}/edit` };
}

export type ImportResult = { ok: true; created: { kind: "matter" | "lead"; id: string; label: string; href: string }[]; skipped: number } | { ok: false; error: string };

// Re-checks every row on the server, then creates everything in one transaction (all or nothing).
export function importLegacy(me: CurrentUser, text: string, fileName: string, skip: number[], approve: number[]): ImportResult {
  const { rows, error } = parseLegacy(text);
  if (error) return { ok: false, error };
  const skipped = new Set(skip);
  const approved = new Set(approve);
  const todo = rows.filter((r) => !skipped.has(r.line));
  for (const r of todo) {
    const b = blockers(r, skipped);
    if (b.length) return { ok: false, error: `Row ${r.line}: ${b.join("; ")}. Fix the file or skip the row.` };
    if (r.conflicts.length && !approved.has(r.line)) return { ok: false, error: `Row ${r.line} has conflict-search matches. Skip it, or approve it.` };
  }
  if (!todo.length) return { ok: false, error: "Every row is skipped. Nothing to import." };
  const created = db.transaction((tx) => {
    const out = todo.map((r) => (r.kind === "lead" ? insertImportedLead(tx, me, r) : insertImportedMatter(tx, me, r, approved.has(r.line))));
    const matters = out.filter((o) => o.kind === "matter").length;
    audit(tx, me, "import", "firm", "legacy-tracker", `Imported “${fileName.slice(0, 80)}” from the legacy tracker: ${matters} ${matters === 1 ? "matter" : "matters"}, ${out.length - matters} ${out.length - matters === 1 ? "lead" : "leads"}, ${skipped.size} skipped${approve.length ? `, ${todo.filter((r) => r.conflicts.length).length} conflict ${todo.filter((r) => r.conflicts.length).length === 1 ? "match" : "matches"} approved` : ""}`);
    return out;
  });
  return { ok: true, created, skipped: skipped.size };
}

export const importedCount = () =>
  db.select({ id: schema.matter.id }).from(schema.matter).where(isNotNull(schema.matter.legacyFileNo)).all().length +
  db.select({ id: schema.lead.id }).from(schema.lead).where(isNotNull(schema.lead.legacyFileNo)).all().length;
