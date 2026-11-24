import Link from "next/link";
import { Content, PageHeader, Panel } from "@/components/Panel";
import FormLinkButton from "@/components/FormLinkButton";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { requireUser } from "@/lib/current-user";
import { formatDate } from "@/lib/format";
import { listForms } from "@/lib/forms";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";

// F062: intake forms the firm has built.
export default async function FormsPage() {
  await requireUser();
  const forms = listForms();
  return (
    <Panel title="Forms">
      <Content>
        <PageHeader title="Forms" subtitle={`${forms.length} intake ${forms.length === 1 ? "form" : "forms"} · public links create leads`} actions={<div className="flex gap-2"><Link href="/requests" className={btnSecondary}>Requests</Link><Link href="/forms/new" className={btnPrimary}>+ New form</Link></div>} />
        {forms.length === 0 ? (
          <p className="text-[13px] text-faint">No forms yet.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Form</th>
                <th className={`${th} w-[110px] text-right`}>Fields</th>
                <th className={`${th} w-[160px]`}>Updated</th>
                <th className={`${th} w-[460px] text-right`}>Public link</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => (
                <tr key={f.id} data-form={f.title}>
                  <td className={`${td} font-medium`}>
                    <Link href={`/forms/${f.id}/edit`} className="hover:underline">{f.title}</Link>
                    {f.intro && <div className="truncate text-[12px] font-normal leading-4 text-muted">{f.intro}</div>}
                  </td>
                  <td className={`${td} text-right font-mono text-[12px] text-body`}>{f.fieldList.length}</td>
                  <td className={`${td} font-mono text-[12px] text-body`}>{formatDate(f.updatedAt.toLocaleDateString("en-CA"))}</td>
                  <td className={`${td} pr-0`}><div className="flex justify-end"><FormLinkButton formId={f.id} existingPath={f.publicToken ? `/f/${f.publicToken}` : null} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Content>
    </Panel>
  );
}
