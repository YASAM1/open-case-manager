import Link from "next/link";
import Metric from "@/components/Metric";
import MarkPaidButton from "@/components/MarkPaidButton";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { InvoiceStatusPill } from "@/components/StatusPill";
import { requireUser } from "@/lib/current-user";
import { formatDate, formatMoney } from "@/lib/format";
import { INVOICE_STATUSES, listInvoices, type InvoiceStatus } from "@/lib/invoices";

export const dynamic = "force-dynamic";

const th = "h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 text-faint";
const td = "h-12 border-b border-line-soft pr-4 text-[14px] leading-[18px] text-ink";
const LABEL: Record<InvoiceStatus, string> = { draft: "Draft", sent: "Sent", paid: "Paid" };

// F061: every invoice with status filters and totals. Attorneys and admins only (amounts reveal rates).
export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser(["admin", "attorney"]);
  const raw = (await searchParams).status;
  const status = INVOICE_STATUSES.includes(raw as InvoiceStatus) ? (raw as InvoiceStatus) : undefined;
  const { invoices, totals, count } = listInvoices(status);

  return (
    <Panel title="Billing">
      <Content>
        <PageHeader title="Invoices" subtitle="Draft invoices are prepared from a matter's Billing tab. Payments are recorded by hand with Mark as paid." />
        <section aria-label="Invoice totals" className="flex border-y border-line">
          <Metric first label="Draft" value={formatMoney(totals.draft.cents)} sub={`${totals.draft.count} not sent yet`} />
          <Metric label="Outstanding" value={formatMoney(totals.sent.cents)} sub={`${totals.sent.count} sent, not paid`} />
          <Metric last label="Paid" value={formatMoney(totals.paid.cents)} sub={`${totals.paid.count} paid`} />
        </section>
        <nav aria-label="Invoice status" className="flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
          {([undefined, ...INVOICE_STATUSES] as const).map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/invoices?status=${s}` : "/invoices"}
              aria-current={status === s ? "page" : undefined}
              className={`flex h-7 items-center gap-[6px] rounded-[6px] px-3 text-[13px] leading-4 ${status === s ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}
            >
              {s ? LABEL[s] : "All"}<span className="font-mono text-[11px] text-faint">{s ? totals[s].count : count}</span>
            </Link>
          ))}
        </nav>
        {invoices.length === 0 ? (
          <p className="text-[13px] text-faint">{count === 0 ? "No invoices yet. Prepare one from a matter's Billing tab." : `No ${status ? LABEL[status].toLowerCase() : ""} invoices.`}</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={`${th} w-[140px]`}>Invoice</th>
                <th className={th}>Matter</th>
                <th className={`${th} w-[170px]`}>Client</th>
                <th className={`${th} w-[120px]`}>Issued</th>
                <th className={`${th} w-[120px]`}>Due</th>
                <th className={`${th} w-[100px]`}>Status</th>
                <th className={`${th} w-[110px] text-right`}>Total</th>
                <th className={`${th} w-[130px] text-right`}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id} data-invoice={i.number}>
                  <td className={td}><Link href={`/invoices/${i.id}`} className="font-mono text-[13px] hover:underline">{i.number}</Link></td>
                  <td className={td}><Link href={`/matters/${i.matterId}?tab=billing`} className="hover:underline">{i.matterName}</Link> <span className="font-mono text-[12px] text-muted">{i.matterNumber}</span></td>
                  <td className={`${td} text-body`}>{i.client}</td>
                  <td className={`${td} font-mono text-[12px] text-muted`}>{formatDate(i.issuedOn)}</td>
                  <td className={`${td} font-mono text-[12px] text-muted`}>{formatDate(i.dueOn)}</td>
                  <td className={td}><InvoiceStatusPill status={i.status} /></td>
                  <td className={`${td} text-right font-mono text-[13px]`}>{formatMoney(i.totalCents)}</td>
                  <td className={`${td} pr-0 text-right`}>{i.status === "sent" && <MarkPaidButton invoiceId={i.id} label={`${i.number} (${formatMoney(i.totalCents)})`} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Content>
    </Panel>
  );
}
