import { gmailAccessToken, readGmailToken } from "./token";

// Send one plain-text email through the connected Gmail (F054). Only ever called from a person's Send click.
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

export async function sendGmail(to: string, subject: string, body: string): Promise<{ ok: true; id: string; from: string } | { ok: false; error: string }> {
  const conn = await readGmailToken();
  const token = await gmailAccessToken();
  if (!conn || !token) return { ok: false, error: "Gmail isn't connected. Ask an admin to connect it, or use Log email instead." };
  if (/[\r\n]/.test(to + subject)) return { ok: false, error: "The address and subject can't contain line breaks." };
  const mime = [
    `From: ${conn.email}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64"),
  ].join("\r\n");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
  });
  if (!res.ok) return { ok: false, error: `Gmail didn't send it (error ${res.status}). Nothing was sent.` };
  const { id } = (await res.json()) as { id: string };
  return { ok: true, id, from: conn.email };
}
