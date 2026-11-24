import Metric from "@/components/Metric";
import MonthSelect from "@/components/MonthSelect";
import { Content, PageHeader, Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { currentMonth, getDashboard, monthRange, recentMonths } from "@/lib/dashboard";
import { channelEconomics, costByType, firmMetrics, revenueSeries } from "@/lib/metrics";

export const dynamic = "force-dynamic";

const mono = "font-mono text-[13px] leading-4";
// $184,250 · $1.42M (compact for big pipeline numbers).
const money = (cents: number, compact = false) => {
  const d = cents / 100;
  if (compact && Math.abs(d) >= 1_000_000) return `$${(d / 1_000_000).toFixed(2)}M`;
  if (compact && Math.abs(d) >= 10_000) return `$${Math.round(d / 1000)}k`;
  return d.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
};
// Paper: "▲ 12.4% vs Oct · " in evergreen when up.
const change = (now: number, before: number, prev: string) => {
  if (!before) return now ? <span className="font-semibold text-primary">New vs {prev} · </span> : null;
  const p = ((now - before) / before) * 100;
  return <span className={`font-semibold ${p >= 0 ? "text-primary" : "text-danger"}`}>{p >= 0 ? "▲" : "▼"} {Math.abs(p).toFixed(1)}% vs {prev} · </span>;
};
// Lower cost is better: "▼ $214 vs Oct" in evergreen.
const costChange = (now: number, before: number | null, prev: string) => {
  if (before === null) return `No comparison for ${prev}`;
  const diff = now - before;
  return <span className={`font-semibold ${diff <= 0 ? "text-primary" : "text-danger"}`}>{diff <= 0 ? "▼" : "▲"} {money(Math.abs(diff))} <span className="font-normal text-muted">vs {prev}</span></span>;
};


const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);

// Dashboard: firm metrics (F085), lead channels and funnel (F087/F088), all from the database.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireUser();
  const requested = String((await searchParams).month ?? "");
  const months = recentMonths(12);
  const month = months.includes(requested) ? requested : currentMonth();
  const { label } = monthRange(month);
  const d = getDashboard(month);
  const m = firmMetrics(month); // F085
  const cbt = costByType(month); // F086
  const series = revenueSeries(month);
  // F087: channels with spend, leads or signed matters; cost per case = spend ÷ signed; fees = signed × avg fee by type.
  const channels = channelEconomics(month, d.channels);
  const maxRev = Math.max(1, ...series.flatMap((r) => [r.collected, r.billed]));
  const prevLabel = monthRange(m.prev).start.toLocaleDateString("en-US", { month: "short" });
  const maxFunnel = Math.max(1, d.funnel[0].n);
  const barColor = ["#1A1A19", "#3A3A38", "#6F6E69", "#1E5B47"];

  return (
    <Panel title="Dashboard" actions={<MonthSelect value={month} options={months.map((m) => ({ value: m, label: monthRange(m).label }))} />}>
      <Content>
        <PageHeader title="Dashboard" subtitle={`Firm performance · ${label}`} />

        <section aria-label="Metrics" className="flex border-y border-line">
          <Metric first grow={1.3} label="Revenue collected" value={money(m.collected)} sub={<>{change(m.collected, m.collectedPrev, prevLabel)}billed {money(m.billed)}</>} />
          <Metric label="Ad spend" value={money(m.adSpend)} sub={m.spendChannels ? `${m.spendChannels} ${m.spendChannels === 1 ? "channel" : "channels"}` : "No spend entered · add it in Marketing"} />
          <Metric label="Cost per signed case" value={m.costPerSigned === null ? "—" : money(m.costPerSigned)} sub={m.costPerSigned === null ? (m.adSpend ? "No signed cases" : "Needs ad spend") : costChange(m.costPerSigned, m.costPerSignedPrev, prevLabel)} />
          <Metric grow={0.8} label="Signed cases" value={m.signed} sub={`${m.signedPi} PI · ${m.signedFamily} Family`} />
          <Metric last label="Pipeline · est. fees" value={money(m.pipeline, true)} sub={`${m.openMatters} open matters`} />
        </section>

        {/* Paper "Unit economics" (F108): lifetime value vs cost to sign, per matter type. */}
        <section aria-label="Unit economics" className="-mt-8 flex border-b border-line">
          {cbt.rows.map((r, i) => <UnitEconomics key={r.type} first={i === 0} title={r.type === "pi" ? "Personal Injury" : "Family Law"} value={r.avgFee} cpa={r.cpa} />)}
        </section>

        {/* Paper "Row · Revenue + CPA" (F086). */}
        <div className="flex gap-12">
          <section aria-label="Revenue" className="flex min-w-0 basis-0 flex-col gap-1" style={{ flexGrow: 1.35 }}>
            <h2 className="pb-[10px] text-[14px] font-semibold leading-[18px] text-ink">Revenue · collected vs billed</h2>
            <div className="flex h-[150px] items-end gap-5 border-b border-line pb-1" role="img" aria-label={`Collected and billed for the last ${series.length} months`}>
              {series.map((r) => (
                <div key={r.month} className="flex grow basis-0 flex-col items-center gap-1">
                  <div className="flex h-[120px] items-end gap-[3px]">
                    <span title={`Billed ${money(r.billed)}`} className="w-3 rounded-t-[2px] bg-line" style={{ height: `${(r.billed / maxRev) * 120}px` }} />
                    <span title={`Collected ${money(r.collected)}`} className="w-3 rounded-t-[2px] bg-ink" style={{ height: `${(r.collected / maxRev) * 120}px` }} />
                  </div>
                  <span className="font-mono text-[11px] text-faint">{monthRange(r.month).start.toLocaleDateString("en-US", { month: "short" })}</span>
                </div>
              ))}
            </div>
            <p className="flex gap-4 pt-1 text-[12px] text-muted"><span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-ink" />Collected</span><span className="flex items-center gap-1"><span className="size-2 rounded-[2px] bg-line" />Billed</span></p>
          </section>
          <section aria-label="Acquisition cost by matter type" className="flex min-w-0 grow basis-0 flex-col gap-1">
            <h2 className="pb-[10px] text-[14px] font-semibold leading-[18px] text-ink">Acquisition cost by matter type</h2>
            <div className="flex h-[30px] shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
              <span className="grow">Type</span>
              <span className="w-[70px] shrink-0 text-right">Spend</span>
              <span className="w-[52px] shrink-0 text-right">Signed</span>
              <span className="w-[70px] shrink-0 text-right">CPA</span>
              <span className="w-[76px] shrink-0 text-right">Avg fee</span>
            </div>
            {cbt.rows.map((r) => (
              <div key={r.type} data-cpa-row={r.type} className="flex h-[52px] shrink-0 items-center border-b border-line-soft">
                <div className="flex grow flex-col gap-[2px]">
                  <span className="text-[14px] font-medium leading-[18px] text-ink">{r.type === "pi" ? "Personal Injury" : "Family Law"}</span>
                  <span className="flex h-1 w-[120px] rounded-full bg-line-soft"><span className="h-1 rounded-full bg-ink" style={{ width: `${cbt.total ? Math.round((r.spend / cbt.total) * 100) : 0}%` }} /></span>
                </div>
                <span className={`w-[70px] shrink-0 text-right text-body ${mono}`} data-col="spend">{money(r.spend, true)}</span>
                <span className={`w-[52px] shrink-0 text-right text-body ${mono}`} data-col="signed">{r.signed}</span>
                <span className={`w-[70px] shrink-0 text-right font-semibold text-ink ${mono}`} data-col="cpa">{r.cpa === null ? "—" : money(r.cpa)}</span>
                <span className={`w-[76px] shrink-0 text-right text-body ${mono}`} data-col="avg">{r.avgFee === null ? "—" : money(r.avgFee, true)}</span>
              </div>
            ))}
            <p className="pt-[10px] font-serif text-[14px] leading-[21px] text-body">
              {(() => {
                const [pi, fam] = cbt.rows;
                if (pi.cpa && fam.cpa && pi.avgFee && fam.avgFee) return `PI costs ${(pi.cpa / fam.cpa).toFixed(1)}× ${pi.cpa >= fam.cpa ? "more" : "less"} to sign, and each case is worth about ${(pi.avgFee / fam.avgFee).toFixed(1)}× ${pi.avgFee >= fam.avgFee ? "more" : "less"} in fees.`;
                if (!cbt.total) return "Add this month's ad spend in Marketing to see cost per signed case by type.";
                return "Not enough signed cases yet to compare the two types.";
              })()}{" "}
              <span className="font-sans text-[12px] text-faint">Calculated · from {cbt.leads} leads{cbt.unallocated ? ` · ${money(cbt.unallocated)} spend on channels with no leads this month` : ""}</span>
            </p>
          </section>
        </div>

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
            {channels.length === 0 && <p className="py-3 text-[13px] text-faint">No leads or new matters this month.</p>}
            {channels.map((c) => (
              <div key={c.channel} data-channel={c.channel} className="flex h-10 shrink-0 items-center border-b border-line-soft last:border-b-0">
                <span className={`grow truncate text-[14px] leading-[18px] ${c.channel === "Not recorded" ? "text-muted" : "text-ink"}`}>{c.channel}</span>
                <span className={`w-20 shrink-0 text-right ${c.spend ? "text-body" : "text-faint"} ${mono}`} data-col="spend">{c.spend ? money(c.spend, true) : "—"}</span>
                <span className={`w-16 shrink-0 text-right text-body ${mono}`} data-col="leads">{c.leads}</span>
                <span className={`w-16 shrink-0 text-right text-body ${mono}`} data-col="signed">{c.signed}</span>
                <span className={`w-[84px] shrink-0 text-right ${c.spend && c.signed ? "font-semibold text-ink" : "text-faint"} ${mono}`} data-col="cpc">{c.spend && c.signed ? money(Math.round(c.spend / c.signed)) : "—"}</span>
                <span className={`w-[90px] shrink-0 text-right ${c.fees ? "text-body" : "text-faint"} ${mono}`} data-col="fees">{c.fees ? money(c.fees, true) : "—"}</span>
              </div>
            ))}
            <div className="flex h-10 shrink-0 items-center border-t border-line">
              <span className="grow text-[13px] font-semibold text-ink">Total</span>
              <span className={`w-20 shrink-0 text-right font-semibold text-ink ${mono}`} data-total="spend">{money(m.adSpend, true)}</span>
              <span className={`w-16 shrink-0 text-right font-semibold text-ink ${mono}`}>{d.totals.leads}</span>
              <span className={`w-16 shrink-0 text-right font-semibold text-ink ${mono}`}>{d.totals.signed}</span>
              <span className={`w-[84px] shrink-0 text-right font-semibold text-ink ${mono}`}>{m.costPerSigned === null ? "—" : money(m.costPerSigned)}</span>
              <span className={`w-[90px] shrink-0 text-right font-semibold text-ink ${mono}`}>{money(channels.reduce((n, c) => n + c.fees, 0), true)}</span>
            </div>
            <p className="pt-2 text-[12px] leading-4 text-faint">Leads created and matters opened this month, by referral source. Spend comes from Marketing; fees signed are estimated from each matter type’s average fee.</p>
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

// F108: average case value (PI: settlement × contingency on closed cases; Family: billed per matter), cost to sign
// (this month's CPA by type) and LTV:CAC = average case value ÷ CPA.
function UnitEconomics({ title, value, cpa, first }: { title: string; value: number | null; cpa: number | null; first: boolean }) {
  const ratio = value && cpa ? value / cpa : null;
  const ratioLabel = ratio === null ? "—" : `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×`;
  const cpaShare = value && cpa ? Math.max(1, Math.min(100, (cpa / (value + cpa)) * 100)) : 0;
  return (
    <div data-unit={title} className={`flex shrink grow basis-0 flex-col gap-[14px] pb-[22px] pt-5 ${first ? "pr-8" : "border-l border-line pl-8"}`}>
      <div className="flex items-center gap-2">
        <h2 className="text-[14px] font-semibold leading-[18px] text-ink">{title}</h2>
        <span className="text-[12px] leading-4 text-faint">lifetime value vs cost to sign</span>
      </div>
      <div className="flex items-end gap-7">
        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-4 text-muted"><span className="text-primary" aria-hidden>■</span> Avg case value</span>
          <span className="font-mono text-[30px] font-medium leading-[34px] tracking-[-0.04em] text-ink">{value === null ? "—" : money(value)}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-4 text-muted"><span className="text-danger" aria-hidden>■</span> Cost to sign</span>
          <span className="font-mono text-[30px] font-medium leading-[34px] tracking-[-0.04em] text-ink">{cpa === null ? "—" : money(cpa)}</span>
        </div>
        <div className="ml-auto flex shrink grow basis-0 flex-col items-end gap-1">
          <span className="text-[12px] leading-4 text-muted">LTV : CAC</span>
          <span className="font-mono text-[44px] font-medium leading-[46px] tracking-[-0.05em] text-primary">{ratioLabel}</span>
        </div>
      </div>
      {ratio === null ? (
        <p className="text-[12px] leading-4 text-faint">{value === null ? "No closed cases with a fee yet." : `No ad spend is tied to ${title} cases signed this month, so there's no cost to sign.`}</p>
      ) : (
        <div className="flex h-2 shrink-0 gap-[2px]" aria-hidden>
          <span className="h-2 rounded-[2px] bg-danger" style={{ width: `${cpaShare}%` }} />
          <span className="h-2 shrink grow basis-0 rounded-[2px] bg-primary" />
        </div>
      )}
    </div>
  );
}
