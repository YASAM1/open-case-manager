import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/current-user";
import { GMAIL_SCOPES, gmailConfig } from "@/lib/gmail/token";

export const runtime = "nodejs";

// GET /api/integrations/gmail/connect — admin only. Sends the admin to Google's sign-in and consent page,
// with a one-time state value and a PKCE challenge kept in short-lived httpOnly cookies (F052).
export async function GET(req: NextRequest) {
  await requireUser(["admin"]);
  const cfg = gmailConfig();
  if (!cfg.ready) return NextResponse.redirect(new URL("/settings/integrations?error=config", req.url));

  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: "code", scope: GMAIL_SCOPES.join(" "),
    access_type: "offline", prompt: "consent", state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();

  const res = NextResponse.redirect(url);
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: req.nextUrl.protocol === "https:", path: "/api/integrations/gmail", maxAge: 600 };
  res.cookies.set("gmail_oauth_state", state, opts);
  res.cookies.set("gmail_oauth_verifier", verifier, opts);
  return res;
}
