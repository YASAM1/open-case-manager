import type { ReactNode } from "react";
import MonthSelect from "@/components/MonthSelect";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { currentMonth, getDashboard, monthRange, recentMonths } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

const mono = "font-mono text-[13px] leading-4";
const NOT_TRACKED = "Not tracked yet";

// Paper v2 "Metrics strip" cell.
function Metric({ label, value, sub, grow = 1, first = false, last = false }: { label: string; value: ReactNode; sub: ReactNode; grow?: number; first?: boolean; last?: boolean }) {
  return (
    <div style={{ flexGrow: grow }} className={`flex basis-0 flex-col gap-[6px] py-[18px] ${first ? "pr-5" : last ? "border-l border-line pl-5" : "border-l border-line px-5"}`} data-metric={label}>
      <span className="text-[12px] leading-4 text-muted">{label}</span>
      <span className="font-mono text-[30px] font-medium leading-9 tracking-[-0.03em] text-ink">{value}</span>
      <span className="text-[12px] leading-4 text-muted">{sub}</span>
    </div>
  );
}

const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);

// Dashboard (F087/F088): lead channels and funnel from the database. Spend, revenue and fees wait for M6 / F089.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireUser();
  const requested = String((await searchParams).month ?? "");
  const months = recentMonths(12);
  const month = months.includes(requested) ? requested : currentMonth();
  const { label } = monthRange(month);
  const d = getDashboard(month);
  const maxFunnel = Math.max(1, d.funnel[0].n);
  const barColor = ["#1A1A19", "#3A3A38", "#6F6E69", "#1E5B47"];

  return (
    <Panel title="Dashboard" actions={<MonthSelect value={month} options={months.map((m) => ({ value: m, label: monthRange(m).label }))} />}>
      <Content>
        <PageHeader title="Dashboard" subtitle={`Firm performance · ${label}`} />

        <section aria-label="Metrics" className="flex border-y border-line">
          <Metric first grow={1.3} label="Revenue collected" value="—" sub={NOT_TRACKED} />
          <Metric label="Ad spend" value="—" sub={NOT_TRACKED} />
          <Metric label="Cost per signed case" value="—" sub="Needs ad spend" />
          <Metric grow={0.8} label="Signed cases" value={d.totals.signed} sub={`${d.signedByType.pi} PI · ${d.signedByType.family} Family`} />
          <Metric last label="Pipeline · est. fees" value="—" sub={`${d.openMatters} open matters`} />
        </section>

        <div className="flex gap-12">
          <section aria-label="Lead channels" className="flex min-w-0 basis-0 flex-col gap-1" style={{ flexGrow: 1.35 }}>
            <h2 className="pb-[10px] text-[14px] font-semibold leading-[18px] text-ink">Lead channels this month</h2>
            <div className="flex h-[30px] shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
              <span className="grow">Channel</span>
              <span className="w-20 shrink-0 text-right">Spend</span>
              <span className="w-16 shrink-0 text-right">Leads</span>
              <span className="w-16 shrink-0 text-right">Signed</span>
              <span className="w-[84px] shrink-0 text-right">Cost / case</span>
              <span className="w-[90px] shrink-0 text-right">Fees signed</span>
            </div>
            {d.channels.length === 0 && <p className="py-3 text-[13px] text-faint">No leads or new matters this month.</p>}
            {d.channels.map((c) => (
              <div key={c.channel} data-channel={c.channel} className="flex h-10 shrink-0 items-center border-b border-line-soft last:border-b-0">
                <span className={`grow truncate text-[14px] leading-[18px] ${c.channel === "Not recorded" ? "text-muted" : "text-ink"}`}>{c.channel}</span>
                <span className={`w-20 shrink-0 text-right text-faint ${mono}`}>—</span>
                <span className={`w-16 shrink-0 text-right text-body ${mono}`} data-col="leads">{c.leads}</span>
                <span className={`w-16 shrink-0 text-right text-body ${mono}`} data-col="signed">{c.signed}</span>
                <span className={`w-[84px] shrink-0 text-right text-faint ${mono}`}>—</span>
                <span className={`w-[90px] shrink-0 text-right text-faint ${mono}`}>—</span>
              </div>
            ))}
            <div className="flex h-10 shrink-0 items-center border-t border-line">
              <span className="grow text-[13px] font-semibold text-ink">Total</span>
              <span className="w-20 shrink-0" />
              <span className={`w-16 shrink-0 text-right font-semibold text-ink ${mono}`}>{d.totals.leads}</span>
              <span className={`w-16 shrink-0 text-right font-semibold text-ink ${mono}`}>{d.totals.signed}</span>
              <span className="w-[84px] shrink-0" />
              <span className="w-[90px] shrink-0" />
            </div>
            <p className="pt-2 text-[12px] leading-4 text-faint">Leads created and matters opened this month, by referral source. Spend, cost per case and fees appear once ad spend and billing are tracked.</p>
          </section>

          <section aria-label="Lead funnel" className="flex min-w-0 basis-0 flex-col gap-3" style={{ flexGrow: 1 }}>
            <h2 className="pb-[2px] text-[14px] font-semibold leading-[18px] text-ink">Lead funnel</h2>
            {d.funnel.map((s, i) => {
              const prev = i === 0 ? null : d.funnel[i - 1].n;
              const last = i === d.funnel.length - 1;
              return (
                <div key={s.label} className="flex items-center gap-3" data-funnel={s.label}>
                  <span className={`w-[76px] shrink-0 text-[13px] leading-4 ${last ? "font-semibold text-ink" : "text-body"}`}>{s.label}</span>
                  <div className="flex h-[22px] grow rounded-[4px] bg-line-soft">
                    <div className="h-[22px] rounded-[4px]" style={{ width: `${Math.round((s.n / maxFunnel) * 100)}%`, backgroundColor: barColor[i] }} />
                  </div>
                  <span className={`w-10 shrink-0 text-right text-ink ${mono} ${last ? "font-semibold" : ""}`}>{s.n}</span>
                  <span className="w-11 shrink-0 text-right font-mono text-[12px] leading-4 text-faint">{prev === null ? "—" : prev ? `${Math.round((s.n / prev) * 100)}%` : "—"}</span>
                </div>
              );
            })}
            <div className="flex gap-6 border-t border-line-soft pt-[10px]">
              <div className="flex flex-col gap-[2px]"><span className="text-[12px] leading-4 text-muted">Lead → signed</span><span className="font-mono text-[16px] leading-5 text-ink">{pct(d.leadToSigned)}</span></div>
              <div className="flex flex-col gap-[2px]"><span className="text-[12px] leading-4 text-muted">Avg days to sign</span><span className="font-mono text-[16px] leading-5 text-ink">{d.avgDaysToSign === null ? "—" : d.avgDaysToSign.toFixed(1)}</span></div>
              <div className="flex flex-col gap-[2px]"><span className="text-[12px] leading-4 text-muted">Speed to first call</span><span className="font-mono text-[16px] leading-5 text-faint">—</span></div>
            </div>
          </section>
        </div>
      </Content>
    </Panel>
  );
}
