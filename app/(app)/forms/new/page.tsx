import Link from "next/link";
import FormBuilder from "@/components/FormBuilder";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { createForm } from "@/lib/actions/forms";
import { requireUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

export default async function NewFormPage() {
  await requireUser();
  return (
    <Panel title={<><Link href="/forms" className="font-normal text-muted hover:text-ink">Forms</Link><span className="font-normal text-muted">  /  </span>New form</>}>
      <Content>
        <PageHeader title="New form" subtitle="Add the fields clients will fill in. You can map them to lead and matter fields next." />
        <FormBuilder action={createForm} />
      </Content>
    </Panel>
  );
}
