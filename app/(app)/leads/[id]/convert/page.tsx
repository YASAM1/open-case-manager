import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import ApproveConflictForm from "@/components/ApproveConflictForm";
import ConflictDecisionForm from "@/components/ConflictDecisionForm";
import ConflictRecord from "@/components/ConflictRecord";
import ConflictSearch from "@/components/ConflictSearch";
import ConvertLeadButton from "@/components/ConvertLeadButton";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { StatusPill } from "@/components/StatusPill";
import { approveConflictCheck, recordConflictCheck } from "@/lib/actions/conflict-checks";
import { convertLead } from "@/lib/actions/leads";
import { canApprove, checkGate, latestLeadCheck, parseNames, runSearch } from "@/lib/conflict-checks";
import { requireUser } from "@/lib/current-user";
import { CASE_TYPES, STAGES } from "@/lib/domain";
import { getLead } from "@/lib/leads";
import { personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

function Card({ title, step, children }: { title: string; step?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
      <h2 className="text-[14px] font-semibold leading-[18px] text-ink">
        {step && <span className="mr-2 font-mono text-[12px] font-normal text-faint">{step}</span>}{title}
      </h2>
      {children}
    </section>
  );
}

// Lead → matter (F034–F037): conflict check first, then one-click conversion.
export default async function ConvertLeadPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ names?: string; rerun?: string }>;
}) {
  const me = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const l = getLead(id);
  if (!l || l.archivedAt) notFound();
  if (l.convertedMatterId) redirect(`/matters/${l.convertedMatterId}`);
  const name = personName(l);

  const check = latestLeadCheck(l.id);
  const usable = check && !check.matterId ? check : null;
  const showSearch = !usable || sp.rerun === "1" || sp.names !== undefined;
  const names = sp.names !== undefined ? parseNames(String(sp.names)) : [name];
  const results = sp.names !== undefined && names.length ? runSearch(names, l.id) : null;
  const gate = l.status !== "Qualified" ? { ok: false as const, reason: "Only a Qualified lead can be converted" } : checkGate(usable);

  return (
    <Panel
      title={
        <>
          <Link href="/leads" className="font-normal text-muted hover:text-ink">Leads</Link>
          <span className="font-normal text-muted">  /  </span>
          <Link href={`/leads/${l.id}/edit`} className="font-normal text-muted hover:text-ink">{name}</Link>
          <span className="font-normal text-muted">  /  </span>Convert to matter
        </>
      }
    >
      <Content>
        <PageHeader title="Convert to matter" subtitle={`${name} · ${CASE_TYPES[l.caseType]} · opens in ${STAGES[l.caseType][0]}`} />

        <div className="grid max-w-[1040px] grid-cols-[1fr_320px] items-start gap-6">
          <div className="flex flex-col gap-6">
            <Card title="Conflict check" step="01">
              {usable && !showSearch ? (
                <>
                  <ConflictRecord c={usable} />
                  {usable.decision === "potential" && !usable.approvedAt && (
                    canApprove(me)
                      ? <ApproveConflictForm action={approveConflictCheck.bind(null, usable.id)} />
                      : <p className="text-[13px] text-muted">Ask an attorney or admin to review and approve this check.</p>
                  )}
                  <Link href={`/leads/${l.id}/convert?rerun=1`} className="self-start text-[13px] text-muted underline-offset-2 hover:text-ink hover:underline">Run a new check</Link>
                </>
              ) : (
                <>
                  <ConflictSearch path={`/leads/${l.id}/convert`} names={names} results={results} />
                  {results && <ConflictDecisionForm action={recordConflictCheck.bind(null, l.id)} names={names} hitCount={results.reduce((n, r) => n + r.hits.length, 0)} />}
                </>
              )}
            </Card>

            <Card title="Open the matter" step="02">
              <p className="text-[13px] leading-[19px] text-body">
                Creates <strong className="font-semibold text-ink">{name} · {CASE_TYPES[l.caseType]}</strong> in {STAGES[l.caseType][0]} with the lead&apos;s contact details, referral source and notes. The lead is marked Engaged.
              </p>
              <ConvertLeadButton action={convertLead.bind(null, l.id)} blockedReason={gate.ok ? null : gate.reason} />
            </Card>
          </div>

          <Card title="Lead">
            <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-[6px] text-[13px] leading-[19px]">
              <dt className="text-muted">Status</dt><dd><StatusPill status={l.status} /></dd>
              <dt className="text-muted">Email</dt><dd className="break-all text-ink">{l.email ?? "—"}</dd>
              <dt className="text-muted">Phone</dt><dd className="font-mono text-[12px] text-ink">{l.phone ?? "—"}</dd>
              <dt className="text-muted">Source</dt><dd className="text-ink">{l.referralSource ?? "—"}</dd>
              <dt className="text-muted">Referred by</dt><dd className="text-ink">{l.referredBy ?? "—"}</dd>
              <dt className="text-muted">Notes</dt><dd className="text-ink">{l.notes ?? "—"}</dd>
            </dl>
          </Card>
        </div>
      </Content>
    </Panel>
  );
}
