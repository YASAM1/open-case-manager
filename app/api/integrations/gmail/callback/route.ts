import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/current-user";
import { gmailConfig, saveGmailToken } from "@/lib/gmail/token";

export const runtime = "nodejs";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// GET /api/integrations/gmail/callback — Google sends the admin back here (F052). Checks the state value,
// exchanges the code (with the PKCE verifier), reads the connected address and stores the tokens server-side.
export async function GET(req: NextRequest) {
  const me = await requireUser(["admin"]);
  const back = (q: string) => {
    const res = NextResponse.redirect(new URL(`/settings/integrations?${q}`, req.url));
    res.cookies.delete({ name: "gmail_oauth_state", path: "/api/integrations/gmail" });
    res.cookies.delete({ name: "gmail_oauth_verifier", path: "/api/integrations/gmail" });
    return res;
  };
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back("error=denied");
  const state = p.get("state") ?? "";
  const expected = req.cookies.get("gmail_oauth_state")?.value ?? "";
  const verifier = req.cookies.get("gmail_oauth_verifier")?.value ?? "";
  const code = p.get("code") ?? "";
  if (!code || !expected || !verifier || !same(state, expected)) return back("error=state");

  const cfg = gmailConfig();
  const tok = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
  });
  if (!tok.ok) return back("error=exchange");
  const t = (await tok.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
  if (!t.refresh_token) return back("error=no_refresh");

  const prof = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { Authorization: `Bearer ${t.access_token}` } });
  if (!prof.ok) return back("error=profile");
  const { emailAddress } = (await prof.json()) as { emailAddress: string };

  await saveGmailToken({
    email: emailAddress, refreshToken: t.refresh_token, accessToken: t.access_token, expiresAt: Date.now() + t.expires_in * 1000,
    scope: t.scope, connectedBy: me.name, connectedAt: new Date().toISOString(),
  });
  audit(db, me, "update", "integration", "gmail", `Connected Gmail as ${emailAddress}`);
  return back("connected=1");
}
