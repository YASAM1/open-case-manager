import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";

export type Role = "admin" | "attorney" | "paralegal";
export type CurrentUser = {
  id: string;
  name: string; // short display name, e.g. "Masai B."
  fullName: string;
  firstName: string;
  email: string;
  initials: string;
  role: Role;
};

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", attorney: "Attorney", paralegal: "Paralegal" };
export const roleLabel = (r: Role) => ROLE_LABEL[r];

export function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : full;
}

// The signed-in staff member from the Better Auth session, or null. Cached per request.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; initials?: string };
  const role: Role = u.role === "admin" || u.role === "attorney" || u.role === "paralegal" ? u.role : "paralegal";
  return {
    id: u.id, name: shortName(u.name), fullName: u.name, firstName: u.name.split(/\s+/)[0], email: u.email,
    initials: u.initials ?? u.name.slice(0, 2).toUpperCase(), role,
  };
});

// Pages and server actions call this. No session -> /sign-in. Wrong role -> NotAllowedError (403 in routes).
export class NotAllowedError extends Error {
  constructor(message = "You don't have permission to do that.") { super(message); }
}

export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const me = await getCurrentUser();
  if (!me) redirect("/sign-in");
  if (roles && !roles.includes(me.role)) throw new NotAllowedError();
  return me;
}

export function sidebarLabel(u: CurrentUser) {
  return `${u.name} · ${ROLE_LABEL[u.role]}`;
}
