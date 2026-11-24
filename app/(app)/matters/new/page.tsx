import { inArray } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import ApproveConflictForm from "@/components/ApproveConflictForm";
import ConflictDecisionForm from "@/components/ConflictDecisionForm";
import ConflictRecord from "@/components/ConflictRecord";
import ConflictSearch from "@/components/ConflictSearch";
import MatterForm from "@/components/MatterForm";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { db, schema } from "@/db";
import { approveConflictCheck, recordConflictCheck } from "@/lib/actions/conflict-checks";
import { canApprove, checkGate, getCheck, parseNames, runSearch } from "@/lib/conflict-checks";
import { requireUser } from "@/lib/current-user";
import { referralLabels } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";

function Card({ title, step, children }: { title: string; step: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex max-w-[640px] flex-col gap-3 rounded-[12px] border border-line bg-card-soft p-[18px]">
      <h2 className="text-[14px] font-semibold leading-[18px] text-ink"><span className="mr-2 font-mono text-[12px] font-normal text-faint">{step}</span>{title}</h2>
      {children}
    </section>
  );
}

// New matter: a recorded conflict check comes first (F034), then the matter form.
export default async function NewMatterPage({ searchParams }: { searchParams: Promise<{ check?: string; names?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const attorneys = db
    .select({ id: schema.user.id, name: schema.user.name })
    .from(schema.user)
    .where(inArray(schema.user.role, ["attorney", "admin"]))
    .orderBy(schema.user.name)
    .all();

  const found = sp.check ? getCheck(String(sp.check)) : null;
  const check = found && !found.leadId && !found.matterId ? found : null;
  const gate = checkGate(check);
  const names = sp.names !== undefined ? parseNames(String(sp.names)) : [];
  const results = names.length ? runSearch(names) : null;

  return (
    <Panel
      title={
        <>
          <Link href="/matters" className="font-normal text-muted hover:text-ink">Matters</Link>
          <span className="font-normal text-muted">  /  </span>New matter
        </>
      }
    >
      <Content>
        <PageHeader title="New matter" subtitle="Run a conflict check first · the matter number is assigned when you save." />
        <Card title="Conflict check" step="01">
          {check ? (
            <>
              <ConflictRecord c={check} />
              {check.decision === "potential" && !check.approvedAt && (
                canApprove(me)
                  ? <ApproveConflictForm action={approveConflictCheck.bind(null, check.id)} />
                  : <p className="text-[13px] text-muted">Ask an attorney or admin to review and approve this check.</p>
              )}
              <Link href="/matters/new" className="self-start text-[13px] text-muted underline-offset-2 hover:text-ink hover:underline">Run a new check</Link>
            </>
          ) : (
            <>
              <ConflictSearch path="/matters/new" names={names} results={results} />
              {results && <ConflictDecisionForm action={recordConflictCheck.bind(null, null)} names={names} hitCount={results.reduce((n, r) => n + r.hits.length, 0)} />}
            </>
          )}
        </Card>

        <section aria-label="Matter details" className="flex flex-col gap-3">
          <h2 className="text-[14px] font-semibold leading-[18px] text-ink"><span className="mr-2 font-mono text-[12px] font-normal text-faint">02</span>Matter details</h2>
          {gate.ok && check ? (
            <MatterForm attorneys={attorneys} sources={referralLabels()} conflictCheckId={check.id} defaults={{ clientName: check.namesList[0] ?? "", opposingParty: check.namesList[1] ?? "" }} />
          ) : (
            <p role="status" className="text-[13px] text-warn">{gate.ok ? "Run a conflict check first" : gate.reason}</p>
          )}
        </section>
      </Content>
    </Panel>
  );
}
