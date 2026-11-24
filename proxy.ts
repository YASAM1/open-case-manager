import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Fast first gate (F018): no session cookie -> /sign-in. This only checks that a cookie exists;
// every page layout and server action still verifies the real session on the server.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/sign-in", request.url);
    const back = request.nextUrl.pathname + request.nextUrl.search;
    if (back !== "/") url.searchParams.set("next", back);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except the sign-in page, public form links (/f/<token>, F064; request links /r/<token>, F067), Better Auth's own endpoints and static files.
  matcher: ["/((?!sign-in|f/|r/|api/auth|_next/static|_next/image|favicon.ico).*)"],
};
