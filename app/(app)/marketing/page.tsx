import { and, gte, inArray, isNull, lt } from "drizzle-orm";
import Link from "next/link";
import AddSpendDialog from "@/components/AddSpendDialog";
import AdConnections from "@/components/AdConnections";
import CsvImport from "@/components/CsvImport";
import { Panel } from "@/components/Panel";
import SpendCell from "@/components/SpendCell";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { currentMonth, monthRange, recentMonths } from "@/lib/dashboard";
import { prevMonth } from "@/lib/metrics";
import { referralLabels } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";

const money = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const short = (m: string) => monthRange(m).start.toLocaleDateString("en-US", { month: "short" });

// Marketing · Spend & imports (F089 manual spend, F090 CSV import), from Paper "Marketing · Spend & imports".
export default async function MarketingPage() {
  const me = await requireUser();
  const canEdit = me.role === "admin" || me.role === "attorney";
  const cur = currentMonth();
  const months = [prevMonth(prevMonth(cur)), prevMonth(cur), cur];
  const rows = db.select().from(schema.adSpend).where(inArray(schema.adSpend.month, months)).all();
  const channels = [...new Set(rows.map((r) => r.channel))].sort((a, b) => {
    const sum = (c: string) => rows.filter((r) => r.channel === c && r.month === cur).reduce((n, r) => n + r.amountCents, 0);
    return sum(b) - sum(a) || a.localeCompare(b);
  });
  const cell = (ch: string, m: string) => rows.find((r) => r.channel === ch && r.month === m) ?? null;
  const total = (m: string) => rows.filter((r) => r.month === m).reduce((n, r) => n + r.amountCents, 0);

  const { start, end } = monthRange(cur);
  const noSource = db.select({ id: schema.lead.id }).from(schema.lead)
    .where(and(isNull(schema.lead.archivedAt), isNull(schema.lead.referralSource), gte(schema.lead.createdAt, start), lt(schema.lead.createdAt, end))).all().length;

  return (
    <Panel title="Marketing">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Marketing</h1>
            <p className="text-[14px] leading-[18px] text-muted">Ad spend and lead sources · this feeds cost per signed case on the dashboard</p>
            <nav aria-label="Marketing sections" className="mt-[10px] flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
              <span aria-current="page" className="flex h-7 items-center rounded-[6px] bg-ground px-3 text-[13px] font-medium leading-4 text-ink">Spend &amp; imports</span>
            </nav>
          </div>
          {canEdit && <CsvImport />}
          {canEdit && <AddSpendDialog channels={referralLabels()} months={recentMonths(12).map((m) => ({ value: m, label: monthRange(m).label }))} defaultMonth={cur} />}
        </div>

        <AdConnections />

        <section aria-label="Monthly ad spend" className="flex min-w-0 flex-col">
          <div className="flex items-baseline pb-3">
            <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">Monthly ad spend</h2>
            {canEdit && <span className="text-[12px] leading-4 text-faint">Click a {monthRange(cur).start.toLocaleDateString("en-US", { month: "long" })} cell to edit</span>}
          </div>
          <div className="flex h-8 shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
            <span className="grow">Channel</span>
            <span className="w-[84px] shrink-0 text-right">{short(months[0])}</span>
            <span className="w-[84px] shrink-0 text-right">{short(months[1])}</span>
            <span className="w-[120px] shrink-0 text-right font-semibold text-ink">{short(cur)}</span>
            <span className="w-[150px] shrink-0 pl-6">Budget used</span>
            <span className="w-[72px] shrink-0 text-right">Source</span>
          </div>
          {channels.length === 0 && <p className="py-3 text-[13px] text-faint">No ad spend yet. Use + Add spend.</p>}
          {channels.map((ch) => {
            const now = cell(ch, cur);
            return (
              <div key={ch} data-spend-row={ch} className="flex min-h-12 shrink-0 items-center border-b border-line-soft py-1">
                <span className="grow text-[14px] leading-[18px] text-ink">{ch}</span>
                <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(cell(ch, months[0])?.amountCents ?? null)}</span>
                <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(cell(ch, months[1])?.amountCents ?? null)}</span>
                <span className="flex w-[120px] shrink-0 justify-end"><SpendCell month={cur} channel={ch} cents={now?.amountCents ?? null} canEdit={canEdit} /></span>
                <span className="w-[150px] shrink-0 pl-6 text-[12px] text-faint">No budget set</span>
                <span className="w-[72px] shrink-0 text-right text-[12px] text-muted">{now ? (now.source === "csv" ? "CSV" : "Manual") : "—"}</span>
              </div>
            );
          })}
          <div className="flex h-11 shrink-0 items-center">
            <span className="grow text-[13px] font-semibold text-ink">Total</span>
            <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(total(months[0]))}</span>
            <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(total(months[1]))}</span>
            <span className="w-[120px] shrink-0 pr-[9px] text-right font-mono text-[13px] font-semibold text-ink" data-spend-total>{money(total(cur))}</span>
            <span className="w-[150px] shrink-0" />
            <span className="w-[72px] shrink-0" />
          </div>
        </section>

        {noSource > 0 && (
          <div className="flex items-center gap-[10px] rounded-[10px] bg-note px-[14px] py-3">
            <span className="size-[7px] shrink-0 rounded-full bg-warn" aria-hidden />
            <p className="grow text-[13px] leading-4 text-[#5C4310]"><span className="font-semibold">{noSource} {noSource === 1 ? "lead" : "leads"} this month {noSource === 1 ? "has" : "have"} no source,</span> so {noSource === 1 ? "it's" : "they're"} left out of cost per case.</p>
            <Link href="/leads" className="text-[13px] font-semibold text-[#5C4310] underline">Assign sources</Link>
          </div>
        )}
      </div>
    </Panel>
  );
}
