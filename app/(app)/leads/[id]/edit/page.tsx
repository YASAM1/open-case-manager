import Link from "next/link";
import { notFound } from "next/navigation";
import { updateLead } from "@/lib/actions/leads";
import { ArchiveLeadButton } from "@/components/ArchiveButtons";
import { SectionTitle, btnPrimary } from "@/components/ui";
import LeadForm from "@/components/LeadForm";
import { referralLabels } from "@/lib/referral-sources";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { getLead } from "@/lib/leads";
import { leadSubmissions } from "@/lib/forms";
import AiReadout from "@/components/AiReadout";
import { PREFERENCE_CHIP } from "@/lib/form-fields";
import RequestFormDialog from "@/components/RequestFormDialog";
import RequestList from "@/components/RequestList";
import { createLeadRequest } from "@/lib/actions/form-requests";
import { leadRequests } from "@/lib/form-requests";
import { listForms } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = getLead(id);
  if (!l || l.archivedAt) notFound();
  const name = personName(l);
  const clients = l.additionalClientName ? `${name} & ${l.additionalClientName}` : name; // F072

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
          title={clients}
          subtitle={<>{l.contactPreference && <span data-preference={l.contactPreference} className="mr-2 inline-flex rounded-[5px] bg-primary-soft px-[7px] py-px text-[12px] font-medium text-primary">{PREFERENCE_CHIP[l.contactPreference]}</span>}Edit lead · changes are saved to the audit log</>}
          actions={
            <div className="flex gap-2">
              {!l.archivedAt && <RequestFormDialog label="Request form" create={createLeadRequest.bind(null, l.id)} forms={listForms().map((f) => ({ id: f.id, title: f.title }))} />}
              <ArchiveLeadButton id={l.id} label={name} />
              {l.status === "Qualified" && !l.convertedMatterId && <Link href={`/leads/${l.id}/convert`} className={btnPrimary}>Convert to matter</Link>}
            </div>
          }
        />
        <section aria-label="Form requests" className="max-w-[640px]">
          <SectionTitle>Form requests</SectionTitle>
          <RequestList rows={leadRequests(l.id)} empty="No form links yet. Use Request form to send this lead a form." />
        </section>
        {leadSubmissions(l.id).map((sub) => (
          <section key={sub.id} aria-label="Web form answers" className="flex max-w-[640px] flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
            <div className="flex items-baseline gap-2">
              <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">Web form · {sub.formTitle}</h2>
              <span className="font-mono text-[12px] text-muted">{formatDateTime(sub.createdAt)}</span>
            </div>
            <dl className="grid grid-cols-[180px_1fr] gap-x-3 gap-y-[6px] text-[13px] leading-[19px]">
              {sub.answerList.filter((a) => a.value).map((a) => (
                <div key={a.fieldId} className="contents"><dt className="text-muted">{a.label}</dt><dd className="whitespace-pre-wrap text-ink">{a.value}</dd></div>
              ))}
              {sub.fileList.length > 0 && (
                <div className="contents"><dt className="text-muted">Files</dt><dd className="text-ink">{sub.fileList.map((f) => `${f.name} (${Math.ceil(f.size / 1024)} KB)`).join(", ")}</dd></div>
              )}
            </dl>
            {(sub.aiAnalyzedAt || sub.aiFlagged) && <AiReadout summary={sub.aiSummary} flagged={!!sub.aiFlagged} note={sub.aiFlagNote} />}
          </section>
        ))}
        <LeadForm
          sources={referralLabels()}
          action={updateLead.bind(null, l.id)}
          initial={{
            name, additionalClientName: l.additionalClientName ?? "", contactPreference: l.contactPreference ?? "", email: l.email ?? "", phone: l.phone ?? "", caseType: l.caseType,
            referralSource: l.referralSource ?? "", referredBy: l.referredBy ?? "", status: l.status, notes: l.notes ?? "",
          }}
        />
      </Content>
    </Panel>
  );
}
