import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Until sign-in arrives (M2, F018/F019), the app acts as the firm's admin user from the database.
// Every caller goes through this one function so M2 can swap in the real session.
export type CurrentUser = {
  id: string | null;
  name: string; // short display name, e.g. "Masai B."
  firstName: string;
  initials: string;
  role: "admin" | "attorney" | "paralegal";
};

const ROLE_LABEL: Record<CurrentUser["role"], string> = { admin: "Admin", attorney: "Attorney", paralegal: "Paralegal" };

export function shortName(full: string) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : full;
}

export async function getCurrentUser(): Promise<CurrentUser> {
  let admin: typeof schema.user.$inferSelect | undefined;
  try {
    admin = db.select().from(schema.user).where(eq(schema.user.role, "admin")).limit(1).get();
  } catch {
    admin = undefined; // database not migrated yet
  }
  if (!admin) return { id: null, name: "Masai B.", firstName: "Masai", initials: "MB", role: "admin" };
  return {
    id: admin.id,
    name: shortName(admin.name),
    firstName: admin.name.split(/\s+/)[0],
    initials: admin.initials,
    role: admin.role,
  };
}

export function sidebarLabel(u: CurrentUser) {
  return `${u.name} · ${ROLE_LABEL[u.role]}`;
}
