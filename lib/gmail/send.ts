import { gmailAccessToken, readGmailToken } from "./token";

// Send one plain-text email (optionally with attachments) through the connected Gmail (F054, F060).
// Only ever called from a person's Send click.
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

export type Attachment = { filename: string; contentType: string; data: Buffer };

export async function sendGmail(to: string, subject: string, body: string, attachments: Attachment[] = []): Promise<{ ok: true; id: string; from: string } | { ok: false; error: string }> {
  const conn = await readGmailToken();
  const token = await gmailAccessToken();
  if (!conn || !token) return { ok: false, error: "Gmail isn't connected. Ask an admin to connect it, or use Log email instead." };
  if (/[\r\n]/.test(to + subject + attachments.map((a) => a.filename).join(""))) return { ok: false, error: "The address, subject and file names can't contain line breaks." };
  const text = Buffer.from(body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64");
  const head = [`From: ${conn.email}`, `To: ${to}`, `Subject: ${encodeHeader(subject)}`, "MIME-Version: 1.0"];
  let mime: string;
  if (!attachments.length) {
    mime = [...head, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", text].join("\r\n");
  } else {
    // multipart/mixed: the message text, then each attachment (base64, wrapped at 76 characters).
    const boundary = `occm_${crypto.randomUUID().replace(/-/g, "")}`;
    const wrap = (b64: string) => b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
    mime = [
      ...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, "",
      `--${boundary}`, 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", wrap(text),
      ...attachments.flatMap((a) => [
        `--${boundary}`, `Content-Type: ${a.contentType}; name="${a.filename.replace(/"/g, "")}"`, "Content-Transfer-Encoding: base64",
        `Content-Disposition: attachment; filename="${a.filename.replace(/"/g, "")}"`, "", wrap(a.data.toString("base64")),
      ]),
      `--${boundary}--`, "",
    ].join("\r\n");
  }
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
  });
  if (!res.ok) return { ok: false, error: `Gmail didn't send it (error ${res.status}). Nothing was sent.` };
  const { id } = (await res.json()) as { id: string };
  return { ok: true, id, from: conn.email };
}
