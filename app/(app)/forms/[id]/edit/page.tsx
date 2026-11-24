import Link from "next/link";
import { notFound } from "next/navigation";
import FormBuilder from "@/components/FormBuilder";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { updateForm } from "@/lib/actions/forms";
import { requireUser } from "@/lib/current-user";
import { getForm } from "@/lib/forms";

export const dynamic = "force-dynamic";

export default async function EditFormPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const f = getForm((await params).id);
  if (!f || f.archivedAt) notFound();
  return (
    <Panel title={<><Link href="/forms" className="font-normal text-muted hover:text-ink">Forms</Link><span className="font-normal text-muted">  /  </span>{f.title}</>}>
      <Content>
        <PageHeader title={f.title} subtitle="Edit form · changes are saved to the audit log" />
        <FormBuilder action={updateForm.bind(null, f.id)} initial={{ title: f.title, intro: f.intro ?? "", caseType: f.caseType, fields: f.fieldList }} />
      </Content>
    </Panel>
  );
}
