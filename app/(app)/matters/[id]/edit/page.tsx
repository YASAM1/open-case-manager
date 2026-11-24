import { inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import MatterEditForm from "@/components/MatterEditForm";
import { referralLabels } from "@/lib/referral-sources";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { db, schema } from "@/db";
import { updateMatter } from "@/lib/actions/matters";
import { CASE_TYPES, STAGES } from "@/lib/domain";
import { requireUser } from "@/lib/current-user";
import { getMatter } from "@/lib/matters";

export const dynamic = "force-dynamic";

export default async function EditMatterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const canSetRate = me.role === "admin" || me.role === "attorney"; // paralegals never see the rate (F021)
  const m = getMatter(id);
  if (!m || m.archivedAt) notFound();

  const staff = (roles: ("admin" | "attorney" | "paralegal")[]) =>
    db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.role, roles)).orderBy(schema.user.name).all();

  return (
    <Panel
      title={
        <>
          <Link href="/matters" className="font-normal text-muted hover:text-ink">Matters</Link>
          <span className="font-normal text-muted">  /  </span>
          <Link href={`/matters/${m.id}`} className="font-normal text-muted hover:text-ink">{m.name}</Link>
          <span className="font-normal text-muted">  /  </span>Edit
        </>
      }
    >
      <Content>
        <PageHeader title="Edit matter" subtitle={`${m.number} · changes are saved to the audit log`} />
        <MatterEditForm
          sources={referralLabels()}
          action={updateMatter.bind(null, m.id)}
          number={m.number}
          caseTypeLabel={CASE_TYPES[m.caseType]}
          cancelHref={`/matters/${m.id}`}
          canSetRate={canSetRate}
          stages={STAGES[m.caseType]}
          attorneys={staff(["attorney", "admin"])}
          paralegals={staff(["paralegal"])}
          initial={{
            matterName: m.name, stage: m.stage, attorneyId: m.attorneyId, paralegalId: m.paralegalId ?? "",
            referralSource: m.referralSource ?? "", referredBy: m.referredBy ?? "", description: m.description ?? "",
            incidentDate: m.incidentDate ?? "", governmentDefendant: m.governmentDefendant ? "on" : "",
            ...(canSetRate ? {
              hourlyRate: m.hourlyRateCents == null ? "" : String(m.hourlyRateCents / 100),
              feeType: m.feeType ?? "", contingencyPct: m.contingencyPct == null ? "" : String(m.contingencyPct),
              contingencySuitPct: m.contingencySuitPct == null ? "" : String(m.contingencySuitPct),
              flatFee: m.flatFeeCents == null ? "" : String(m.flatFeeCents / 100),
            } : {}),
          }}
        />
      </Content>
    </Panel>
  );
}
