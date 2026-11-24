import { eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { gmailAccessToken, gmailConfig, readGmailToken } from "./token";

// Gmail sync (F053). Reads ONLY messages under the demo label: the list call always passes labelIds, and each
// fetched message is checked for the label again before anything is stored. Email text is data (F116).
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const MAX_MESSAGES = 200;

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };
type GmailMessage = { id: string; labelIds?: string[]; internalDate?: string; payload?: Part & { headers?: { name: string; value: string }[] } };

async function gmail<T>(token: string, pathAndQuery: string): Promise<T> {
  const res = await fetch(`${API}${pathAndQuery}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Gmail returned ${res.status}`);
  return res.json() as Promise<T>;
}

const b64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
function textOf(p?: Part): string {
  if (!p) return "";
  if (p.mimeType === "text/plain" && p.body?.data) return b64(p.body.data);
  for (const c of p.parts ?? []) { const t = textOf(c); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return b64(p.body.data).replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return "";
}
const addressOf = (h: string) => (h.match(/<([^>]+)>/)?.[1] ?? h).trim().toLowerCase();

// Which open matter an email belongs to: a client's email address first, then a client's full name, then a
// client's last name in the subject. Only a single, unambiguous match counts.
function matcher() {
  const open = db.select({ id: schema.matter.id }).from(schema.matter).where(isNull(schema.matter.archivedAt)).all().map((m) => m.id);
  const clients = open.length
    ? db.select({ matterId: schema.matterClient.matterId, first: schema.contact.firstName, last: schema.contact.lastName, email: schema.contact.email })
        .from(schema.matterClient).innerJoin(schema.contact, eq(schema.contact.id, schema.matterClient.contactId))
        .where(inArray(schema.matterClient.matterId, open)).all()
    : [];
  const unique = (ids: string[]) => { const s = [...new Set(ids)]; return s.length === 1 ? s[0] : null; };
  const word = (name: string) => new RegExp(`(^|[^\\p{L}-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}-])`, "iu");
  return (addresses: string[], subject: string): string | null => {
    const byEmail = unique(clients.filter((c) => c.email && addresses.includes(c.email.toLowerCase())).map((c) => c.matterId));
    if (byEmail) return byEmail;
    const byFull = unique(clients.filter((c) => c.last && word(`${c.first} ${c.last}`).test(subject)).map((c) => c.matterId));
    if (byFull) return byFull;
    return unique(clients.filter((c) => c.last && word(c.last).test(subject)).map((c) => c.matterId));
  };
}

export type SyncResult = { ok: true; imported: number; matched: number; unmatched: number; skipped: number; label: string } | { ok: false; error: string };

export async function syncDemoLabel(): Promise<SyncResult> {
  const cfg = gmailConfig();
  const conn = await readGmailToken();
  const token = await gmailAccessToken();
  if (!conn || !token) return { ok: false, error: "Gmail isn't connected." };
  if (!cfg.label) return { ok: false, error: "GMAIL_DEMO_LABEL isn't set in .env." };

  const { labels = [] } = await gmail<{ labels?: { id: string; name: string }[] }>(token, "/labels");
  const label = labels.find((l) => l.name === cfg.label);
  if (!label) return { ok: false, error: `The Gmail label “${cfg.label}” wasn't found in ${conn.email}.` };

  // List ONLY the demo label.
  const ids: string[] = [];
  let page: string | undefined;
  do {
    const q = new URLSearchParams({ labelIds: label.id, maxResults: "100", ...(page ? { pageToken: page } : {}) });
    const r = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(token, `/messages?${q}`);
    ids.push(...(r.messages ?? []).map((m) => m.id));
    page = r.nextPageToken;
  } while (page && ids.length < MAX_MESSAGES);

  const known = new Set(ids.length ? db.select({ g: schema.emailMessage.gmailMessageId }).from(schema.emailMessage).where(inArray(schema.emailMessage.gmailMessageId, ids)).all().map((r) => r.g) : []);
  const match = matcher();
  let imported = 0, matched = 0, skipped = 0;
  for (const id of ids.slice(0, MAX_MESSAGES)) {
    if (known.has(id)) { skipped++; continue; }
    const msg = await gmail<GmailMessage>(token, `/messages/${encodeURIComponent(id)}?format=full`);
    if (!msg.labelIds?.includes(label.id)) { skipped++; continue; } // belt and braces: never store mail outside the label
    const h = (n: string) => msg.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
    const from = addressOf(h("from")), to = h("to").split(",").map(addressOf).filter(Boolean);
    const subject = h("subject").slice(0, 300) || "(no subject)";
    const outbound = from === conn.email.toLowerCase();
    const matterId = match(outbound ? to : [from], subject);
    db.insert(schema.emailMessage).values({
      id: crypto.randomUUID(), matterId, direction: outbound ? "outbound" : "inbound",
      fromAddress: from, toAddress: to.join(", ") || "(unknown)", subject, body: textOf(msg.payload).slice(0, 50_000),
      sentAt: new Date(Number(msg.internalDate ?? Date.now())), source: "gmail", gmailMessageId: msg.id,
    }).onConflictDoNothing().run();
    imported++;
    if (matterId) matched++;
  }
  return { ok: true, imported, matched, unmatched: imported - matched, skipped, label: cfg.label };
}
