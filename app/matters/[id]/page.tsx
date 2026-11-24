import Link from "next/link";
import { notFound } from "next/navigation";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { CASE_TYPES } from "@/lib/domain";
import { getMatter, getMatterClients, personName } from "@/lib/matters";

export const dynamic = "force-dynamic";

export default async function MatterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = getMatter(id);
  if (!m) notFound();
  const clients = getMatterClients(m.id);
  const clientLine = clients.map(personName).join(" & ");

  return (
    <Panel
      title={
        <>
          <Link href="/matters" className="font-normal text-muted hover:text-ink">Matters</Link>
          <span className="font-normal text-muted">  /  </span>{m.name}
        </>
      }
    >
      <Content>
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[12px] leading-4 text-muted">{m.number}</span>
          <PageHeader title={m.name} subtitle={[clientLine, CASE_TYPES[m.caseType], m.stage].filter(Boolean).join(" · ")} />
        </div>
        <dl className="flex flex-col gap-[2px]">
          <dt className="text-[12px] leading-4 text-muted">Referral source</dt>
          <dd className="text-[14px] leading-[18px] text-ink">{m.referralSource ?? "Not recorded"}</dd>
          {m.referredBy && <dd className="text-[13px] leading-[18px] text-muted">Referred by {m.referredBy}</dd>}
        </dl>
      </Content>
    </Panel>
  );
}
