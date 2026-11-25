import Link from "next/link";
import MoneyEdit from "@/components/MoneyEdit";
import MonthSelect from "@/components/MonthSelect";
import { Panel } from "@/components/Panel";
import { saveAiLimit, saveFirmCap } from "@/lib/actions/ai-limits";
import { aiSpend, HOURS_PER_APPROVED_DRAFT } from "@/lib/ai-spend";
import { requireUser } from "@/lib/current-user";
import { currentMonth, monthRange, recentMonths } from "@/lib/dashboard";
import { aiUsage, attorneyPerformance, collection, originations, realization, unpaidAging, utilization, type PerfRow } from "@/lib/performance";

export const dynamic = "force-dynamic";

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const hours = (tenths: number) => (Math.round(tenths) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
const show = (p: number | null) => (p === null ? "—" : `${p}%`);
const UNDER = 80; // utilization below this is flagged amber, as in Paper
const aiCost = (micros: number) => (micros > 0 && micros < 5_000 ? "<$0.01" : (micros / 1e6).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const TONE = { warn: "font-semibold text-warn", ok: "font-semibold text-primary", danger: "font-semibold text-danger", muted: "text-muted" } as const;

// Admin panel (F092), Paper "Admin · Performance". Admins only: anyone else gets the 403 page.
// F093: firm summary + one row per attorney (partners and associates, never paralegals) for the selected month.
// F094: outstanding A/R by age (as of today) and origination credit for matters signed in the month.
// F095: AI usage log (latest runs in the month) and the month's AI spend vs the firm cap (stored in app_setting).
// F111: AI spend tab — cap, forecast, per-person limits (editable, add up to the cap), spend by feature, daily spend.
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; month?: string }> }) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const tab = sp.tab === "ai" ? "ai" : "performance";
  const months = recentMonths(12);
  const month = months.includes(String(sp.month)) ? String(sp.month) : currentMonth();
  const { rows, firm } = attorneyPerformance(month);
  const fu = utilization(firm);
  const aging = unpaidAging();
  const signed = originations(month);
  const names = new Map(rows.map((r) => [r.id, r.name]));
  const originated = (id: string) => signed.filter((m) => m.originatorId === id).length;
  const over90 = aging.buckets[3].cents;
  const AGE_COLORS = ["bg-ink", "bg-muted", "bg-warn", "bg-[#C2410C]"];
  const ai = aiUsage(month);
  const today = new Date().toDateString();

  return (
    <Panel title="Admin">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex flex-col gap-[18px]">
          <div className="flex items-end gap-4">
            <div className="flex grow flex-col gap-[6px]">
              <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Admin</h1>
              <p className="flex items-center gap-2 text-[14px] leading-[18px] text-muted">
                <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden className="shrink-0"><path d="M8 2.5l4.5 1.8v3.6c0 2.8-1.9 4.9-4.5 5.6-2.6-.7-4.5-2.8-4.5-5.6V4.3L8 2.5z" fill="none" stroke="#6F6E69" strokeWidth="1.4" strokeLinejoin="round" /></svg>
                Visible to admins only
              </p>
            </div>
            <MonthSelect path={tab === "ai" ? "/admin?tab=ai" : "/admin"} value={month} options={months.map((m) => ({ value: m, label: monthRange(m).label }))} />
          </div>
          <nav aria-label="Admin sections" className="flex gap-6 border-b border-line">
            {(["performance", "ai"] as const).map((t) => (
              <Link key={t} href={t === "performance" ? `/admin?month=${month}` : `/admin?tab=ai&month=${month}`} aria-current={tab === t ? "page" : undefined}
                className={`-mb-px flex pb-[10px] text-[13px] leading-4 ${tab === t ? "border-b-2 border-ink font-semibold text-ink" : "text-muted hover:text-ink"}`}>
                {t === "performance" ? "Performance" : "AI spend"}
              </Link>
            ))}
            <Link href="/admin/import" className="-mb-px flex pb-[10px] text-[13px] leading-4 text-muted hover:text-ink">Import</Link>
          </nav>
        </div>

        {tab === "ai" ? (
          <AiSpendTab month={month} />
        ) : (
          <>
            <section aria-label="Firm summary" className="flex border-b border-line">
              <Summary first label="Utilization" value={show(fu)} note={firm.targetHours ? `${hours(firm.tenths)} of ${firm.targetHours} attorney billable hours` : "No targets set"} />
              <Summary label="Realization" value={show(realization(firm))} note="billed ÷ value of time billed" />
              <Summary label="Collection rate" value={show(collection(firm))} note={`collected ÷ billed, ${money(firm.collected)} of ${money(firm.billed)}`} />
              <Summary label="Outstanding A/R" value={money(aging.total)} note={over90 ? <><span className="font-semibold text-[#C2410C]">{money(over90)}</span> over 90 days</> : "nothing over 90 days"} />
            </section>

            <section aria-label="Attorneys" className="flex flex-col">
              <h2 className="pb-3 text-[14px] font-semibold leading-[18px] text-ink">Attorneys · partners and associates</h2>
              <div className="flex h-8 shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
                <span className="grow">Person</span>
                <span className="w-[120px] shrink-0 text-right">Collected</span>
                <span className="w-[210px] shrink-0 pl-7">Billable hours vs target</span>
                <span className="w-[96px] shrink-0 text-right">Utilization</span>
                <span className="w-[96px] shrink-0 text-right">Realization</span>
                <span className="w-[96px] shrink-0 text-right">Collection</span>
                <span className="w-[96px] shrink-0 text-right">Originated</span>
                <span className="w-[80px] shrink-0 text-right">Open</span>
              </div>
              {rows.map((r) => <Row key={r.id} r={r} originated={originated(r.id)} />)}
              <div data-perf-row="firm" className="flex h-11 shrink-0 items-center font-mono text-[13px] font-semibold text-ink">
                <span className="grow font-sans">Firm total</span>
                <span className="w-[120px] shrink-0 text-right">{money(firm.collected)}</span>
                <span className="w-[210px] shrink-0 pl-7 text-[12px] font-normal text-muted">{hours(firm.tenths)}/{firm.targetHours ?? "—"}</span>
                <span className="w-[96px] shrink-0 text-right">{show(fu)}</span>
                <span className="w-[96px] shrink-0 text-right">{show(realization(firm))}</span>
                <span className="w-[96px] shrink-0 text-right">{show(collection(firm))}</span>
                <span className="w-[96px] shrink-0 text-right">{signed.length}</span>
                <span className="w-[80px] shrink-0 text-right">{firm.open}</span>
              </div>
              <p className="pt-2 text-[12px] leading-4 text-faint">Paralegal time isn&apos;t counted here. Contingency matters bill no hourly time, so their hours count toward utilization but not realization. Originated counts matters signed this month.</p>
            </section>

            <div className="flex gap-12">
              <section aria-label="Unpaid invoices by age" className="flex min-w-0 grow basis-0 flex-col gap-[14px]">
                <h2 className="text-[14px] font-semibold leading-[18px] text-ink">Unpaid invoices by age</h2>
                {aging.total > 0 && (
                  <div className="flex h-[10px] shrink-0 gap-[2px] overflow-hidden rounded-full" aria-hidden>
                    {aging.buckets.filter((b) => b.cents).map((b) => <span key={b.key} className={`h-[10px] ${AGE_COLORS[aging.buckets.indexOf(b)]}`} style={{ width: `${(b.cents / aging.total) * 100}%` }} />)}
                  </div>
                )}
                <ul className="flex flex-col">
                  {aging.buckets.map((b, i) => (
                    <li key={b.key} data-age-bucket={b.key} className="flex min-h-9 shrink-0 items-center border-b border-line-soft last:border-0" title={b.invoices.map((v) => `${v.number} · ${v.matter} · ${v.days} days`).join("\n")}>
                      <span className={`size-[10px] shrink-0 rounded-[2px] ${AGE_COLORS[i]}`} aria-hidden />
                      <span className="grow pl-[10px] text-[14px] leading-[18px] text-ink">{b.label}</span>
                      <span className="w-[60px] shrink-0 text-right font-mono text-[12px] text-faint">{b.count} inv</span>
                      <span className={`w-[90px] shrink-0 text-right font-mono text-[13px] ${i === 3 && b.cents ? "font-semibold text-[#C2410C]" : "text-ink"}`}>{money(b.cents)}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[12px] leading-4 text-faint">Days since the invoice was issued, as of today. <Link href="/invoices" className="underline">All invoices</Link></p>
              </section>

              <section aria-label="AI usage log" className="flex min-w-0 grow-[1.3] basis-0 flex-col gap-[14px]">
                <div className="flex items-baseline gap-3">
                  <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">AI usage log</h2>
                  <span data-ai-total className="font-mono text-[12px] text-muted">{aiCost(ai.totalMicros)} of {money(ai.capCents)} cap · {ai.runCount.toLocaleString("en-US")} {ai.runCount === 1 ? "run" : "runs"}</span>
                </div>

                <div className="flex flex-col">
                  <div className="flex h-[30px] shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
                    <span className="w-[70px] shrink-0">Time</span>
                    <span className="grow">Action · matter</span>
                    <span className="w-[110px] shrink-0">By</span>
                    <span className="w-[90px] shrink-0">Outcome</span>
                    <span className="w-[64px] shrink-0 text-right">Cost</span>
                  </div>
                  {ai.runs.length === 0 && <p className="py-3 text-[13px] text-faint">No AI runs this month.</p>}
                  {ai.runs.map((r) => (
                    <div key={r.id} data-ai-run className="flex min-h-9 shrink-0 items-center border-b border-line-soft text-[13px] last:border-0" title={`${r.model} · ${r.at.toLocaleString("en-US")}`}>
                      <span className="w-[70px] shrink-0 font-mono text-[12px] text-muted">{r.at.toDateString() === today ? r.at.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }) : r.at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                      <span className="grow truncate pr-3 text-ink">{r.action}{r.matter ? <> · {r.matterId ? <Link href={`/matters/${r.matterId}`} className="hover:underline">{r.matter}</Link> : r.matter}</> : ""}</span>
                      <span className="w-[110px] shrink-0 truncate text-body">{r.by}</span>
                      <span className={`w-[90px] shrink-0 text-[12px] ${TONE[r.outcome.tone]}`}>{r.outcome.label}</span>
                      <span className="w-[64px] shrink-0 text-right font-mono text-[12px] text-body">{aiCost(r.costMicros)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[12px] leading-4 text-faint">Every AI call is logged with its tokens and cost. AI drafts stay drafts until someone approves them.</p>
              </section>
            </div>

            <section aria-label="Origination credit" className="flex flex-col gap-[14px]">
              <div className="flex items-baseline">
                <h2 className="grow text-[14px] font-semibold leading-[18px] text-ink">Origination credit</h2>
                <span className="font-mono text-[12px] text-muted">{signed.length} signed in {monthRange(month).label}</span>
              </div>
              <div className="flex flex-col">
                <div className="flex h-[30px] shrink-0 items-center border-b border-line text-[12px] leading-4 text-faint">
                  <span className="w-[86px] shrink-0">Signed</span>
                  <span className="grow">Matter</span>
                  <span className="w-[130px] shrink-0">Originated by</span>
                  <span className="w-[130px] shrink-0">Responsible</span>
                </div>
                {signed.length === 0 && <p className="py-3 text-[13px] text-faint">No matters signed this month.</p>}
                {signed.map((m) => (
                  <div key={m.id} data-origination={m.number} className="flex min-h-9 shrink-0 items-center border-b border-line-soft text-[13px] last:border-0">
                    <span className="w-[86px] shrink-0 font-mono text-[12px] text-muted">{new Date(`${m.openedOn}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                    <Link href={`/matters/${m.id}`} className="grow truncate pr-3 text-ink hover:underline"><span className="font-mono text-[12px] text-muted">{m.number}</span> {m.name}</Link>
                    <span className="w-[130px] shrink-0 font-medium text-ink">{names.get(m.originatorId) ?? "—"}</span>
                    <span className="w-[130px] shrink-0 text-body">{names.get(m.attorneyId) ?? "—"}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </Panel>
  );
}

function Summary({ label, value, note, first }: { label: string; value: string; note: React.ReactNode; first?: boolean }) {
  return (
    <div className={`flex grow basis-0 flex-col gap-[6px] pb-5 ${first ? "pr-5" : "border-l border-line px-5"}`}>
      <span className="text-[12px] leading-4 text-muted">{label}</span>
      <span className="font-mono text-[28px] font-medium leading-[34px] tracking-[-0.03em] text-ink">{value}</span>
      <span className="text-[12px] leading-4 text-muted">{note}</span>
    </div>
  );
}

function Row({ r, originated }: { r: PerfRow; originated: number }) {
  const u = utilization(r);
  const low = u !== null && u < UNDER;
  return (
    <div data-perf-row={r.id} className="flex h-14 shrink-0 items-center border-b border-line-soft font-mono text-[13px] text-ink">
      <span className="flex grow items-center gap-[10px] font-sans">
        <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-panel" style={{ backgroundColor: r.avatarColor }}>{r.initials}</span>
        <span className="flex flex-col gap-px">
          <span className="text-[14px] font-medium leading-[18px]">{r.name}</span>
          <span className="text-[12px] leading-4 text-muted">{r.title}</span>
        </span>
      </span>
      <span className="w-[120px] shrink-0 text-right font-semibold">{money(r.collected)}</span>
      <span className="flex w-[210px] shrink-0 items-center gap-[10px] pl-7">
        <span className="flex h-[6px] grow rounded-full bg-line-soft" aria-hidden>
          <span className={`h-[6px] rounded-full ${low ? "bg-warn" : "bg-ink"}`} style={{ width: `${Math.min(100, u ?? 0)}%` }} />
        </span>
        <span className="text-[12px] text-muted">{hours(r.tenths)}/{r.targetHours ?? "—"}</span>
      </span>
      <span className={`w-[96px] shrink-0 text-right ${low ? "font-semibold text-warn" : ""}`}>{show(u)}</span>
      <span className="w-[96px] shrink-0 text-right">{show(realization(r))}</span>
      <span className="w-[96px] shrink-0 text-right">{show(collection(r))}</span>
      <span className="w-[96px] shrink-0 text-right">{originated}</span>
      <span className="w-[80px] shrink-0 text-right">{r.open}</span>
    </div>
  );
}

// ---------- AI spend (F111), Paper "Admin · AI spend" ----------
const usd = (cents: number) => {
  const d = cents / 100;
  return d.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: d < 100 ? 2 : 0, maximumFractionDigits: d < 100 ? 2 : 0 });
};

function AiSpendTab({ month }: { month: string }) {
  const a = aiSpend(month);
  const pctUsed = a.capCents ? (a.spentCents / a.capCents) * 100 : 0;
  const pctLabel = pctUsed > 0 && pctUsed < 1 ? "<1%" : `${Math.round(pctUsed)}%`;
  const overForecast = a.forecastCents > a.capCents;
  const monthName = monthRange(month).start.toLocaleDateString("en-US", { month: "long" });
  const featureMax = Math.max(0.0001, ...a.features.map((f) => f.cents));
  const perDay = a.capCents / a.daysInMonth;
  const actualMax = Math.max(...a.daily.map((d) => d.cents), 0);
  // Scale to the pace line unless real spend is far below it (then the bars would be invisible).
  const showPace = actualMax * 5 >= perDay;
  const dailyMax = showPace ? Math.max(perDay, actualMax) * 1.1 : Math.max(actualMax * 1.2, 0.01);
  const over = a.rows.filter((r) => r.limitCents !== null && r.limitCents > 0 && r.spentCents > r.limitCents);
  // Daily chart geometry (Paper: 600×170, axis at x=36, baseline y=140).
  const CW = 600, X0 = 52, Y0 = 140, YT = 20;
  const bw = (CW - X0) / a.daysInMonth;
  const y = (c: number) => Y0 - (c / dailyMax) * (Y0 - YT);

  return (
    <>
      <section aria-label="Firm AI budget" className="flex items-center gap-14 py-1">
        <div className="flex shrink-0 flex-col gap-[6px]">
          <span className="text-[13px] leading-4 text-muted">Firm AI spend · {monthName}</span>
          <span className="flex items-baseline gap-[10px]">
            <span className="font-mono text-[52px] font-medium leading-[60px] tracking-[-0.045em] text-ink" data-ai-spent>{usd(a.spentCents)}</span>
            <span className="font-mono text-[18px] leading-[22px] text-faint">/ <MoneyEdit cents={a.capCents} label="firm AI cap" save={saveFirmCap} /></span>
          </span>
        </div>
        <div className="flex shrink grow basis-0 flex-col gap-[10px]">
          <div className="flex justify-between gap-4 text-[13px] leading-4">
            <span className="font-medium text-ink" data-ai-pct>{pctLabel} used · {a.daysLeft} {a.daysLeft === 1 ? "day" : "days"} left</span>
            <span className="text-muted">Forecast <span className="font-mono font-medium text-ink">{usd(a.forecastCents)}</span> by {a.lastDay.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · <span className={overForecast ? "font-medium text-danger" : ""}>{overForecast ? "over cap" : "under cap"}</span></span>
          </div>
          <div className="relative flex h-[14px] shrink-0 rounded-[4px] bg-line-soft">
            <div className={`h-[14px] rounded-[4px] ${pctUsed >= 100 ? "bg-danger" : pctUsed >= 80 ? "bg-warn" : "bg-ink"}`} style={{ width: `${Math.min(100, pctUsed)}%` }} />
            {a.elapsed > 0 && a.elapsed < 1 && <div className="absolute -top-1 h-[22px] w-[2px] rounded-[1px] bg-primary" style={{ left: `${a.elapsed * 100}%` }} title="Where spend would be at an even pace" />}
          </div>
          <div className="flex justify-between text-[12px] leading-4 text-faint">
            <span className="font-mono text-[11px]">$0</span>
            <span>Admins get an alert at 80% and AI pauses for non-admins at 100%</span>
            <span className="font-mono text-[11px]">{usd(a.capCents)}</span>
          </div>
        </div>
      </section>

      <section aria-label="AI stats" className="flex border-y border-line">
        {[
          ["AI runs", a.runs.toLocaleString("en-US"), ""],
          ["Avg cost per run", a.avgCostCents === null ? "—" : usd(a.avgCostCents), ""],
          ["Drafts approved", a.approvedRate === null ? "—" : `${Math.round(a.approvedRate * 100)}%`, ""],
          ["Est. hours saved", `${a.hoursSaved.toLocaleString("en-US", { maximumFractionDigits: 1 })} h`, `${HOURS_PER_APPROVED_DRAFT} h per approved draft`],
        ].map(([label, value, note], i) => (
          <div key={label} className={`flex shrink grow basis-0 flex-col gap-[6px] py-4 ${i ? "border-l border-line px-5" : "pr-5"}`}>
            <span className="text-[13px] leading-4 text-muted">{label}</span>
            <span className={`font-mono text-[28px] font-medium leading-8 tracking-[-0.04em] ${i === 3 ? "text-primary" : "text-ink"}`}>{value}</span>
            {note && <span className="text-[11px] leading-[14px] text-faint">{note}</span>}
          </div>
        ))}
      </section>

      <section aria-label="Who's using it" className="flex flex-col">
        <div className="flex items-baseline justify-between pb-3">
          <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Who&apos;s using it</h2>
          <span className="text-[12px] leading-4 text-faint">Each person has a monthly limit · limits add up to the firm cap · click a limit to change it</span>
        </div>
        <div className="flex h-8 shrink-0 items-center gap-4 border-b border-line text-[12px] leading-4 text-faint">
          <span className="shrink grow basis-0">Person</span>
          <span className="w-[340px] shrink-0">Spend vs personal limit</span>
          <span className="w-[90px] shrink-0 text-right">Spend</span>
          <span className="w-[80px] shrink-0 text-right">Of firm</span>
          <span className="w-[70px] shrink-0 text-right">Runs</span>
          <span className="w-[160px] shrink-0 pl-4">Top use</span>
        </div>
        {a.rows.map((r) => {
          const used = r.limitCents ? r.spentCents / r.limitCents : 0;
          const isOver = r.limitCents !== null && r.spentCents > r.limitCents;
          return (
            <div key={r.id} data-ai-person={r.id} className="flex h-14 shrink-0 items-center gap-4 border-b border-line-soft">
              <span className="flex shrink grow basis-0 items-center gap-3">
                {r.id === "automation"
                  ? <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full border border-input bg-ground text-[13px] font-semibold text-body">↻</span>
                  : <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-panel" style={{ backgroundColor: r.color }}>{r.initials}</span>}
                <span className="flex flex-col gap-px">
                  <span className="text-[14px] font-medium leading-[18px] text-ink">{r.name}</span>
                  <span className="text-[12px] leading-4 text-muted">{r.title}</span>
                </span>
              </span>
              <span className="flex w-[340px] shrink-0 items-center gap-[10px]">
                <span className="flex h-2 shrink grow basis-0 rounded-[4px] bg-line-soft"><span className={`h-2 rounded-[4px] ${isOver ? "bg-danger" : "bg-ink"}`} style={{ width: `${Math.min(100, used * 100)}%` }} /></span>
                <span className="w-[96px] shrink-0 text-[11px] leading-[14px] text-faint">of <MoneyEdit cents={r.limitCents} label={`${r.name} AI limit`} save={saveAiLimit.bind(null, r.id)} /></span>
              </span>
              <span className={`w-[90px] shrink-0 text-right font-mono text-[14px] font-medium leading-[18px] ${isOver ? "text-danger" : "text-ink"}`}>{usd(r.spentCents)}</span>
              <span className="w-[80px] shrink-0 text-right font-mono text-[13px] text-body">{Math.round(r.share * 100)}%</span>
              <span className="w-[70px] shrink-0 text-right font-mono text-[13px] text-body">{r.runs.toLocaleString("en-US")}</span>
              <span className="w-[160px] shrink-0 truncate pl-4 text-[13px] text-body">{r.top ?? "—"}</span>
            </div>
          );
        })}
        <div className="flex h-12 shrink-0 items-center gap-4">
          <span className="flex shrink grow basis-0 items-center gap-[10px]">
            <span className="text-[14px] font-semibold leading-[18px] text-ink">Firm total</span>
            {over.length > 0 && <span className="text-[12px] leading-4 text-danger">{over.map((o) => o.name).join(", ")} {over.length === 1 ? "is" : "are"} over {over.length === 1 ? "its" : "their"} limit. Click the limit to raise it.</span>}
          </span>
          <span className={`w-[340px] shrink-0 font-mono text-[11px] leading-[14px] ${a.limitsTotal > a.capCents ? "text-danger" : "text-faint"}`} data-limits-total>
            limits total {usd(a.limitsTotal)}{a.limitsTotal !== a.capCents ? ` · cap ${usd(a.capCents)}` : ""}
          </span>
          <span className="w-[90px] shrink-0 text-right font-mono text-[14px] font-semibold leading-[18px] text-ink">{usd(a.spentCents)}</span>
          <span className="w-[80px] shrink-0 text-right font-mono text-[13px] text-body">{a.runs ? "100%" : "—"}</span>
          <span className="w-[70px] shrink-0 text-right font-mono text-[13px] text-body">{a.runs.toLocaleString("en-US")}</span>
          <span className="w-[160px] shrink-0" />
        </div>
      </section>

      <div className="flex border-t border-line pt-7">
        <section aria-label="Daily spend" className="flex w-[640px] shrink-0 flex-col gap-4 pr-8">
          <div className="flex items-center justify-between gap-4">
            <h2 className="shrink-0 text-[15px] font-semibold leading-[18px] text-ink">Daily spend</h2>
            <span className="flex items-center gap-[6px] text-[12px] leading-4 text-muted"><span className="w-[14px] shrink-0 border-t-[1.5px] border-dashed border-primary" />{usd(perDay)}/day keeps you under the cap</span>
          </div>
          {!showPace && <p className="-mt-2 text-[12px] leading-4 text-faint">Spend is far below that pace, so the chart is scaled to actual spend.</p>}
          <svg viewBox={`0 0 ${CW} 170`} className="h-auto w-full" role="img" aria-label={`AI spend per day in ${monthName}`}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={X0} x2={CW} y1={y(dailyMax * f)} y2={y(dailyMax * f)} stroke="var(--color-line-soft)" />
                <text x={X0 - 8} y={y(dailyMax * f) + 4} textAnchor="end" fontSize="11" fill="var(--color-faint)" fontFamily="var(--font-mono)">{usd(dailyMax * f)}</text>
              </g>
            ))}
            {a.daily.map((d) => d.cents > 0 && (
              <rect key={d.day} x={X0 + (d.day - 1) * bw + bw * 0.15} y={y(d.cents)} width={bw * 0.7} height={Y0 - y(d.cents)} rx="2"
                fill={d.day === a.dayNow ? "var(--color-primary)" : d.weekend ? "var(--color-input)" : "var(--color-ink)"}><title>{`${monthName} ${d.day}: ${usd(d.cents)}`}</title></rect>
            ))}
            {[1, 8, 15, 22, a.daysInMonth].map((day) => (
              <text key={day} x={day === a.daysInMonth ? CW : X0 + (day - 0.5) * bw} y="158" textAnchor={day === a.daysInMonth ? "end" : "middle"} fontSize="11" fill="var(--color-faint)" fontFamily="var(--font-mono)">{monthRange(month).start.toLocaleDateString("en-US", { month: "short" })} {day}</text>
            ))}
            {showPace && <line x1={X0} x2={CW} y1={y(perDay)} y2={y(perDay)} stroke="var(--color-primary)" strokeWidth="1.2" strokeDasharray="4 4" />}
          </svg>
        </section>

        <section aria-label="Spend by feature" className="flex shrink grow basis-0 flex-col gap-[14px] border-l border-line pl-8">
          <h2 className="pb-1 text-[15px] font-semibold leading-[18px] text-ink">Spend by feature</h2>
          {a.features.length === 0 && <p className="text-[13px] text-faint">No AI runs this month.</p>}
          {a.features.map((f) => (
            <div key={f.feature} data-ai-feature={f.feature} className="flex items-center gap-3">
              <span className="w-[160px] shrink-0 truncate text-[13px] leading-4 text-body">{f.feature}</span>
              <span className="flex h-[10px] shrink grow basis-0"><span className="h-[10px] rounded-[3px] bg-ink" style={{ width: `${Math.max(2, (f.cents / featureMax) * 100)}%` }} /></span>
              <span className="w-[64px] shrink-0 text-right font-mono text-[13px] font-medium leading-4 text-ink">{usd(f.cents)}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
