import { and, gte, inArray, isNull, lt } from "drizzle-orm";
import Link from "next/link";
import AddSpendDialog from "@/components/AddSpendDialog";
import AdConnections from "@/components/AdConnections";
import BudgetForm from "@/components/BudgetForm";
import CsvImport from "@/components/CsvImport";
import MetricTabs, { type MetricTab } from "@/components/MetricTabs";
import { Panel } from "@/components/Panel";
import SpendCell from "@/components/SpendCell";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/current-user";
import { currentMonth, monthRange, recentMonths } from "@/lib/dashboard";
import { marketingOverview } from "@/lib/marketing";
import { prevMonth } from "@/lib/metrics";
import { referralLabels } from "@/lib/referral-sources";

export const dynamic = "force-dynamic";

const money = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
const compact = (c: number) => (c >= 100_000_00 ? `$${Math.round(c / 100_000)}k` : c >= 1_000_00 ? `$${(c / 100_000).toFixed(1)}k` : money(c));
const short = (m: string) => monthRange(m).start.toLocaleDateString("en-US", { month: "short" });
// Paper chart colors: evergreen, slate blue, amber, stone (+ a darker stone for a fifth channel).
const CHANNEL_COLORS = ["#1E5B47", "#6B8BA4", "#C99A3E", "#B9B7B0", "#8E8D88"];

// Marketing (Paper "Marketing · Overview" F109 and "Marketing · Spend & imports" F089–F091).
export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireUser();
  const canEdit = me.role === "admin" || me.role === "attorney";
  const tab = (await searchParams).tab === "spend" ? "spend" : "overview";
  const cur = currentMonth();
  const monthName = monthRange(cur).start.toLocaleDateString("en-US", { month: "long" });

  return (
    <Panel title="Marketing">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Marketing</h1>
            <p className="text-[14px] leading-[18px] text-muted">
              {tab === "overview" ? `Where your cases come from and what each one costs · ${monthName}` : "Ad spend and lead sources · this feeds cost per signed case on the dashboard"}
            </p>
            <nav aria-label="Marketing sections" className="mt-[10px] flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
              {(["overview", "spend"] as const).map((t) => (
                <Link key={t} href={t === "overview" ? "/marketing" : "/marketing?tab=spend"} aria-current={tab === t ? "page" : undefined}
                  className={`flex h-7 items-center rounded-[6px] px-3 text-[13px] leading-4 ${tab === t ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}>
                  {t === "overview" ? "Overview" : "Spend & imports"}
                </Link>
              ))}
            </nav>
          </div>
          {tab === "spend" && canEdit && <CsvImport />}
          {tab === "spend" && canEdit && <AddSpendDialog channels={referralLabels()} months={recentMonths(12).map((m) => ({ value: m, label: monthRange(m).label }))} defaultMonth={cur} />}
        </div>

        {tab === "overview" ? <Overview month={cur} canEdit={canEdit} /> : <SpendAndImports cur={cur} canEdit={canEdit} />}
      </div>
    </Panel>
  );
}

// ---------- Overview (F109) ----------
function Overview({ month, canEdit }: { month: string; canEdit: boolean }) {
  const o = marketingOverview(month);
  const prevLabel = short(prevMonth(month));
  const pctChange = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null);
  const leadsDelta = pctChange(o.cur.leads, o.prev.leads);
  const cpaDelta = o.cur.cpa !== null && o.prev.cpa !== null ? o.cur.cpa - o.prev.cpa : null;
  const budgetPct = o.budget.cents ? Math.round((o.budget.spent / o.budget.cents) * 100) : null;
  const tabs: MetricTab[] = [
    { key: "spend", label: "Ad spend", value: compact(o.cur.spend), sub: budgetPct !== null ? `${budgetPct}% of budget` : `${o.byChannel.length} channels` },
    { key: "leads", label: "Leads", value: String(o.cur.leads), sub: leadsDelta === null ? `${o.prev.leads} in ${prevLabel}` : <><span className={`font-semibold ${leadsDelta >= 0 ? "text-primary" : "text-danger"}`}>{leadsDelta >= 0 ? "▲" : "▼"} {Math.abs(leadsDelta)}%</span> vs {prevLabel}</> },
    { key: "signed", label: "Signed cases", value: String(o.cur.signed), sub: `${o.signedPi} PI · ${o.signedFamily} Family` },
    { key: "cpa", label: "Cost per signed case", value: money(o.cur.cpa), sub: cpaDelta === null ? (o.cur.cpa === null ? "Needs spend and a signed case" : `no ${prevLabel} figure`) : <><span className={`font-semibold ${cpaDelta <= 0 ? "text-primary" : "text-danger"}`}>{cpaDelta <= 0 ? "▼" : "▲"} {money(Math.abs(cpaDelta))}</span> vs {prevLabel}</> },
    { key: "fees", label: "Est. fees signed", value: compact(o.cur.fees), sub: o.cur.spend ? `$${Math.round(o.cur.fees / o.cur.spend)} per $1 spent` : "No ad spend" },
  ];

  // Donut geometry (stroke-dasharray segments on one circle).
  const R = 64, C = 2 * Math.PI * R, total = o.byChannel.reduce((n, c) => n + c.cents, 0);
  let offset = 0;
  const signedMax = Math.max(1, ...o.signedBy.map((s) => s.signed));
  const perMax = Math.max(0.01, ...o.perDollar.map((p) => p.perDollar));
  const ring = o.budget.cents ? Math.min(1, o.budget.spent / o.budget.cents) : 0;
  const onPace = !o.budget.cents || ring <= o.budget.elapsed + 0.05;
  const paceAngle = o.budget.elapsed * 2 * Math.PI - Math.PI / 2;

  // CPA trend chart scale.
  const cpaVals = o.cpaTrend.flatMap((p) => [p.pi, p.family]).filter((v): v is number => v !== null);
  const cpaMax = Math.max(100_000, ...cpaVals) * 1.1;
  const cx = (i: number) => 44 + i * (386 / Math.max(1, o.cpaTrend.length - 1));
  const cy = (v: number) => 160 - (v / cpaMax) * 146;
  const line = (k: "pi" | "family") => o.cpaTrend.map((p, i) => (p[k] === null ? null : `${cx(i)},${cy(p[k]!).toFixed(1)}`)).filter(Boolean).join(" ");
  const lastOf = (k: "pi" | "family") => { for (let i = o.cpaTrend.length - 1; i >= 0; i--) if (o.cpaTrend[i][k] !== null) return { i, v: o.cpaTrend[i][k]! }; return null; };

  return (
    <>
      <MetricTabs tabs={tabs} series={o.series} />

      <div className="flex border-t border-line pt-7">
        <section aria-label="Spend by channel" className="flex shrink grow basis-0 flex-col gap-5 pr-8">
          <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Spend by channel</h2>
          {total === 0 ? <p className="text-[13px] text-faint">No ad spend this month. Add it under Spend &amp; imports.</p> : (
            <div className="flex items-center gap-6">
              <div className="relative size-[160px] shrink-0">
                <svg width="160" height="160" viewBox="0 0 160 160" className="-rotate-90" aria-hidden>
                  {o.byChannel.map((c, i) => {
                    const len = (c.cents / total) * C;
                    const seg = <circle key={c.channel} cx="80" cy="80" r={R} fill="none" stroke={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} strokeWidth="18" strokeDasharray={`${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}`} strokeDashoffset={-offset} />;
                    offset += len;
                    return seg;
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2px]">
                  <span className="font-mono text-[24px] font-medium leading-[30px] tracking-[-0.04em] text-ink" data-donut-total>{compact(total)}</span>
                  <span className="text-[12px] leading-4 text-faint">{monthRange(month).start.toLocaleDateString("en-US", { month: "long" })}</span>
                </div>
              </div>
              <ul className="flex shrink grow basis-0 flex-col gap-3">
                {o.byChannel.map((c, i) => (
                  <li key={c.channel} className="flex flex-col gap-[2px]">
                    <span className="flex items-center gap-2">
                      <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }} />
                      <span className="shrink grow basis-0 text-[13px] leading-4 text-body">{c.channel}</span>
                      <span className="font-mono text-[12px] leading-4 text-faint">{Math.round((c.cents / total) * 100)}%</span>
                    </span>
                    <span className="pl-4 font-mono text-[15px] font-medium leading-[18px] text-ink">{money(c.cents)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section aria-label="Signed cases by channel" className="flex shrink grow basis-0 flex-col gap-5 border-l border-line px-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Signed cases by channel</h2>
            <span className="text-[12px] leading-4 text-faint">{o.cur.signed} total</span>
          </div>
          {o.signedBy.length === 0 ? <p className="text-[13px] text-faint">No cases signed this month.</p> : (
            <div className="flex h-[190px] items-end gap-3">
              {o.signedBy.slice(0, 5).map((s, i) => {
                const paid = o.byChannel.findIndex((c) => c.channel === s.channel);
                return (
                  <div key={s.channel} data-signed-bar={s.channel} className="flex min-w-0 shrink grow basis-0 flex-col items-center gap-2">
                    <span className="font-mono text-[24px] font-medium leading-[30px] tracking-[-0.04em] text-ink">{s.signed}</span>
                    <span className="w-full shrink-0 rounded-t-[4px]" style={{ height: `${Math.max(8, (s.signed / signedMax) * 120)}px`, backgroundColor: paid >= 0 ? CHANNEL_COLORS[paid % CHANNEL_COLORS.length] : "#D9D7D1" }} title={paid >= 0 ? "Paid channel" : "No ad spend"} />
                    <span className="w-full truncate text-center text-[12px] leading-4 text-muted" title={s.channel}>{s.channel}{i === 4 && o.signedBy.length > 5 ? " +" : ""}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section aria-label="Monthly budget" className="flex shrink grow basis-0 flex-col gap-5 border-l border-line pl-8">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Monthly budget</h2>
            <span className="text-[12px] leading-4 text-faint">{o.budget.cents ? money(o.budget.cents) : "Not set"}</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="relative size-[160px] shrink-0">
              <svg width="160" height="160" viewBox="0 0 160 160" aria-hidden>
                <circle cx="80" cy="80" r={R} fill="none" stroke="var(--color-line-soft)" strokeWidth="12" />
                {o.budget.cents ? <circle cx="80" cy="80" r={R} fill="none" stroke={ring >= 1 ? "var(--color-danger)" : "var(--color-ink)"} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${ring * C} ${C}`} transform="rotate(-90 80 80)" /> : null}
                {o.budget.cents && o.budget.elapsed > 0 && o.budget.elapsed < 1 ? (
                  <line x1={80 + 50 * Math.cos(paceAngle)} y1={80 + 50 * Math.sin(paceAngle)} x2={80 + 78 * Math.cos(paceAngle)} y2={80 + 78 * Math.sin(paceAngle)} stroke="var(--color-primary)" strokeWidth="2"><title>Where spend should be today</title></line>
                ) : null}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2px]">
                <span className="font-mono text-[32px] font-medium leading-[38px] tracking-[-0.04em] text-ink" data-budget-used>{budgetPct === null ? "—" : `${budgetPct}%`}</span>
                <span className="text-[12px] leading-4 text-faint">used</span>
              </div>
            </div>
            <div className="flex shrink grow basis-0 flex-col gap-[14px]">
              <div className="flex flex-col gap-[2px]"><span className="text-[12px] leading-4 text-muted">Spent</span><span className="font-mono text-[15px] font-medium leading-[18px] text-ink">{money(o.budget.spent)}</span></div>
              {o.budget.cents ? (
                <>
                  <div className="flex flex-col gap-[2px]"><span className="text-[12px] leading-4 text-muted">Left · {o.budget.daysLeft} {o.budget.daysLeft === 1 ? "day" : "days"}</span><span className="font-mono text-[15px] font-medium leading-[18px] text-ink">{money(Math.max(0, o.budget.cents - o.budget.spent))}</span></div>
                  <span className={`flex items-center gap-[6px] text-[12px] font-medium leading-4 ${onPace ? "text-primary" : "text-warn"}`}><span className={`h-[2px] w-[10px] ${onPace ? "bg-primary" : "bg-warn"}`} />{onPace ? "On pace" : "Ahead of pace"}</span>
                </>
              ) : null}
              {canEdit && <BudgetForm current={o.budget.cents} />}
            </div>
          </div>
        </section>
      </div>

      <div className="flex border-t border-line pt-7">
        <section aria-label="Cost per signed case by matter type" className="flex shrink grow basis-0 flex-col gap-5 pr-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Cost per signed case, by matter type</h2>
            <p className="text-[13px] leading-4 text-muted">Last 6 months · gaps where no ad spend could be tied to that type</p>
          </div>
          <svg viewBox="0 0 530 186" className="h-auto w-full max-w-[560px]" role="img" aria-label="Cost per signed case for Personal Injury and Family Law, last 6 months">
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1="44" x2="430" y1={cy(cpaMax * f / 1.1)} y2={cy(cpaMax * f / 1.1)} stroke="var(--color-line-soft)" />
                <text x="34" y={cy(cpaMax * f / 1.1) + 4} textAnchor="end" fontSize="11" fill="var(--color-faint)" fontFamily="var(--font-mono)">{compact(Math.round(cpaMax * f / 1.1))}</text>
              </g>
            ))}
            {o.cpaTrend.map((p, i) => <text key={p.label} x={cx(i)} y="180" textAnchor="middle" fontSize="11" fill={i === o.cpaTrend.length - 1 ? "var(--color-ink)" : "var(--color-faint)"} fontFamily="var(--font-mono)">{p.label}</text>)}
            {(["pi", "family"] as const).map((k) => {
              const color = k === "pi" ? "var(--color-ink)" : "var(--color-primary)";
              const last = lastOf(k);
              return (
                <g key={k}>
                  <polyline points={line(k)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
                  {o.cpaTrend.map((p, i) => (p[k] === null ? null : <circle key={i} cx={cx(i)} cy={cy(p[k]!)} r="3" fill={color}><title>{`${k === "pi" ? "PI" : "Family"} ${p.label}: ${money(p[k])}`}</title></circle>))}
                  {last && <text x={cx(last.i) + 10} y={cy(last.v) + 4 + (k === "family" ? 12 : 0)} fontSize="12" fontWeight="600" fill={color} fontFamily="var(--font-mono)">{k === "pi" ? "PI" : "Family"} {money(last.v)}</text>}
                </g>
              );
            })}
          </svg>
        </section>

        <section aria-label="Fees signed per dollar" className="flex shrink grow basis-0 flex-col gap-5 border-l border-line pl-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-[15px] font-semibold leading-[18px] text-ink">Fees signed for every $1 spent</h2>
            <p className="text-[13px] leading-4 text-muted">Where the next dollar should go · est. fees of cases signed this month ÷ spend</p>
          </div>
          <div className="flex flex-col gap-4 pt-1">
            {o.perDollar.length === 0 && <p className="text-[13px] text-faint">No ad spend this month.</p>}
            {o.perDollar.map((p) => {
              const color = CHANNEL_COLORS[Math.max(0, o.byChannel.findIndex((c) => c.channel === p.channel)) % CHANNEL_COLORS.length];
              const worst = p.perDollar < 1; // earned less in fees than it cost
              return (
                <div key={p.channel} data-per-dollar={p.channel} className="flex items-center gap-3">
                  <span className="w-[96px] shrink-0 truncate text-[13px] leading-4 text-body" title={p.channel}>{p.channel}</span>
                  <span className="flex h-[22px] shrink grow basis-0 rounded-[4px] bg-ground">
                    {p.perDollar > 0 && <span className="h-[22px] rounded-[4px]" style={{ width: `${Math.max(2, (p.perDollar / perMax) * 100)}%`, backgroundColor: color }} />}
                  </span>
                  <span className={`w-[72px] shrink-0 text-right font-mono text-[18px] font-medium leading-6 tracking-[-0.03em] ${worst ? "text-danger" : "text-ink"}`}>${p.perDollar.toFixed(1)}</span>
                </div>
              );
            })}
            {o.free.slice(0, 2).map((f, i) => (
              <div key={f.channel} className={`flex items-center gap-3 ${i === 0 ? "border-t border-dashed border-line pt-3" : ""}`}>
                <span className="w-[96px] shrink-0 truncate text-[13px] leading-4 text-body" title={f.channel}>{f.channel}</span>
                <span className="shrink grow basis-0 text-[13px] leading-4 text-muted">{compact(f.fees)} in fees, no ad spend.</span>
                <span className="w-[72px] shrink-0 text-right font-mono text-[18px] font-medium leading-6 tracking-[-0.03em] text-primary">free</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

// ---------- Spend & imports (F089–F091) ----------
function SpendAndImports({ cur, canEdit }: { cur: string; canEdit: boolean }) {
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
    <>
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
          <span className="w-[150px] shrink-0 pl-6">Share of month</span>
          <span className="w-[72px] shrink-0 text-right">Source</span>
        </div>
        {channels.length === 0 && <p className="py-3 text-[13px] text-faint">No ad spend yet. Use + Add spend.</p>}
        {channels.map((ch) => {
          const now = cell(ch, cur);
          const share = total(cur) ? Math.round(((now?.amountCents ?? 0) / total(cur)) * 100) : 0;
          return (
            <div key={ch} data-spend-row={ch} className="flex min-h-12 shrink-0 items-center border-b border-line-soft py-1">
              <span className="grow text-[14px] leading-[18px] text-ink">{ch}</span>
              <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(cell(ch, months[0])?.amountCents ?? null)}</span>
              <span className="w-[84px] shrink-0 text-right font-mono text-[13px] text-muted">{money(cell(ch, months[1])?.amountCents ?? null)}</span>
              <span className="flex w-[120px] shrink-0 justify-end"><SpendCell month={cur} channel={ch} cents={now?.amountCents ?? null} canEdit={canEdit} /></span>
              <span className="flex w-[150px] shrink-0 items-center gap-2 pl-6">
                <span className="flex h-[6px] grow rounded-full bg-line-soft"><span className="h-[6px] rounded-full bg-ink" style={{ width: `${share}%` }} /></span>
                <span className="font-mono text-[11px] leading-[14px] text-muted">{share}%</span>
              </span>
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
    </>
  );
}
