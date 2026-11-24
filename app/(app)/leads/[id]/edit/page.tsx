import Link from "next/link";
import { notFound } from "next/navigation";
import { updateLead } from "@/lib/actions/leads";
import { ArchiveLeadButton } from "@/components/ArchiveButtons";
import { btnPrimary } from "@/components/ui";
import LeadForm from "@/components/LeadForm";
import { referralLabels } from "@/lib/referral-sources";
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
          actions={
            <div className="flex gap-2">
              <ArchiveLeadButton id={l.id} label={name} />
              {l.status === "Qualified" && !l.convertedMatterId && <Link href={`/leads/${l.id}/convert`} className={btnPrimary}>Convert to matter</Link>}
            </div>
          }
        />
        <LeadForm
          sources={referralLabels()}
          action={updateLead.bind(null, l.id)}
          initial={{
            name, email: l.email ?? "", phone: l.phone ?? "", caseType: l.caseType,
            referralSource: l.referralSource ?? "", referredBy: l.referredBy ?? "", status: l.status, notes: l.notes ?? "",
          }}
        />
      </Content>
    </Panel>
  );
}
