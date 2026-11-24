import { asc } from "drizzle-orm";
import { Avatar } from "@/components/Avatar";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { db, schema } from "@/db";
import { requireUser, roleLabel } from "@/lib/current-user";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

const ROLE_NOTE = {
  admin: "Everything, including users, audit log and permanent delete",
  attorney: "Matters, leads, people and billing rates",
  paralegal: "Matters, leads and people · no delete, no rates",
} as const;

// Staff and their roles (F020). Admins only.
export default async function UsersPage() {
  await requireUser(["admin"]);
  const users = db.select().from(schema.user).orderBy(asc(schema.user.name)).all();

  return (
    <Panel title="Users">
      <Content>
        <PageHeader title="Users" subtitle={`${users.length} staff · three roles control what each person can see and do`} />
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={`${th} w-[320px]`}>Email</th>
              <th className={`${th} w-[120px]`}>Role</th>
              <th className={`${th} w-[330px]`}>Can do</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className={td}>
                  <span className="flex items-center gap-[10px]">
                    <Avatar initials={u.initials} color={u.avatarColor} size={26} />
                    <span className="flex flex-col">
                      <span className="font-medium">{u.name}</span>
                      <span className="text-[12px] leading-4 text-muted">{u.title}</span>
                    </span>
                  </span>
                </td>
                <td className={`${td} whitespace-nowrap text-[13px] text-body`}>{u.email}</td>
                <td className={td} data-role={u.role}>
                  <span className="inline-flex h-6 items-center rounded-full border border-line px-[9px] text-[12px] leading-4 text-body">
                    {roleLabel(u.role)}
                  </span>
                </td>
                <td className={`${td} text-[13px] text-muted`}>{ROLE_NOTE[u.role]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Content>
    </Panel>
  );
}
