// Until sign-in arrives (M2, F018/F019), the app acts as the firm's admin.
// Every caller goes through this one function so M2 can swap in the real session.
export type CurrentUser = {
  id: string | null;
  name: string;
  firstName: string;
  initials: string;
  role: "admin" | "attorney" | "paralegal";
};

const ROLE_LABEL: Record<CurrentUser["role"], string> = { admin: "Admin", attorney: "Attorney", paralegal: "Paralegal" };

export async function getCurrentUser(): Promise<CurrentUser> {
  return { id: null, name: "Masai B.", firstName: "Masai", initials: "MB", role: "admin" };
}

export function sidebarLabel(u: CurrentUser) {
  return `${u.name} · ${ROLE_LABEL[u.role]}`;
}
