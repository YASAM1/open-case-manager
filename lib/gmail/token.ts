import { chmod, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// Gmail connection (F052). Tokens live in .gmail-token.json at the project root: git-ignored, owner-only
// permissions, never logged, never sent to the browser. Only the connected address is ever shown.
const TOKEN_FILE = path.join(process.cwd(), ".gmail-token.json");

export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly", // sync reads only the demo label (F053)
  "https://www.googleapis.com/auth/gmail.send", // send from a matter when a person clicks Send (F054)
];

export type GmailToken = {
  email: string;
  refreshToken: string;
  accessToken: string;
  expiresAt: number; // ms epoch
  scope: string;
  connectedBy: string;
  connectedAt: string;
};

export function gmailConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  const redirectUri = process.env.GOOGLE_REDIRECT_URI ?? "";
  const label = process.env.GMAIL_DEMO_LABEL ?? "";
  return { clientId, clientSecret, redirectUri, label, ready: !!(clientId && clientSecret && redirectUri && label) };
}

export async function readGmailToken(): Promise<GmailToken | null> {
  try { return JSON.parse(await readFile(TOKEN_FILE, "utf8")) as GmailToken; } catch { return null; }
}

export async function saveGmailToken(t: GmailToken) {
  await writeFile(TOKEN_FILE, JSON.stringify(t, null, 2), { mode: 0o600 });
  await chmod(TOKEN_FILE, 0o600);
}

export async function deleteGmailToken() {
  await rm(TOKEN_FILE, { force: true });
}

// A valid access token, refreshed with the refresh token when it's about to expire.
export async function gmailAccessToken(): Promise<string | null> {
  const t = await readGmailToken();
  if (!t) return null;
  if (t.expiresAt - 60_000 > Date.now()) return t.accessToken;
  const { clientId, clientSecret } = gmailConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: t.refreshToken, grant_type: "refresh_token" }),
  });
  if (!res.ok) return null;
  const j = (await res.json()) as { access_token: string; expires_in: number };
  await saveGmailToken({ ...t, accessToken: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}
