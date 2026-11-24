import Link from "next/link";
import { notFound } from "next/navigation";
import { updateLead } from "@/app/leads/actions";
import { ArchiveLeadButton } from "@/components/ArchiveButtons";
import LeadForm from "@/components/LeadForm";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { getLead } from "@/lib/leads";
import { personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = getLead(id);
  if (!l || l.archivedAt) notFound();
  const name = personName(l);

  return (
    <Panel
      title={
        <>
          <Link href="/leads" className="font-normal text-muted hover:text-ink">Leads</Link>
          <span className="font-normal text-muted">  /  </span>{name}
        </>
      }
    >
      <Content>
        <PageHeader
          title={name}
          subtitle="Edit lead · changes are saved to the audit log"
          actions={<ArchiveLeadButton id={l.id} label={name} />}
        />
        <LeadForm
          action={updateLead.bind(null, l.id)}
          initial={{
            name, email: l.email ?? "", phone: l.phone ?? "", caseType: l.caseType,
            referralSource: l.referralSource ?? "", status: l.status, notes: l.notes ?? "",
          }}
        />
      </Content>
    </Panel>
  );
}
