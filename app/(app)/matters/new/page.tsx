import { inArray } from "drizzle-orm";
import Link from "next/link";
import MatterForm from "@/components/MatterForm";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

export default async function NewMatterPage() {
  const attorneys = db
    .select({ id: schema.user.id, name: schema.user.name })
    .from(schema.user)
    .where(inArray(schema.user.role, ["attorney", "admin"]))
    .orderBy(schema.user.name)
    .all();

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
        <PageHeader title="New matter" subtitle="The matter number is assigned when you save." />
        <MatterForm attorneys={attorneys} />
      </Content>
    </Panel>
  );
}
