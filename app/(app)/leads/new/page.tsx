import Link from "next/link";
import LeadForm from "@/components/LeadForm";
import { referralLabels } from "@/lib/referral-sources";
import { Content, PageHeader, Panel } from "@/components/Panel";

export default function NewLeadPage() {
  return (
    <Panel
      title={
        <>
          <Link href="/leads" className="font-normal text-muted hover:text-ink">Leads</Link>
          <span className="font-normal text-muted">  /  </span>New lead
        </>
      }
    >
      <Content>
        <PageHeader title="New lead" subtitle="A prospect who hasn't hired the firm yet." />
        <LeadForm sources={referralLabels()} />
      </Content>
    </Panel>
  );
}
