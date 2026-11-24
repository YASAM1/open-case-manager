import Link from "next/link";
import MonthSelect from "@/components/MonthSelect";
import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { currentMonth, monthRange, recentMonths } from "@/lib/dashboard";
import { attorneyPerformance, collection, realization, utilization, type PerfRow } from "@/lib/performance";

export const dynamic = "force-dynamic";

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const hours = (tenths: number) => (Math.round(tenths) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
const show = (p: number | null) => (p === null ? "—" : `${p}%`);
const UNDER = 80; // utilization below this is flagged amber, as in Paper

// Admin panel (F092), Paper "Admin · Performance". Admins only: anyone else gets the 403 page.
// F093: firm summary + one row per attorney (partners and associates, never paralegals) for the selected month.
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; month?: string }> }) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const tab = sp.tab === "ai" ? "ai" : "performance";
  const months = recentMonths(12);
  const month = months.includes(String(sp.month)) ? String(sp.month) : currentMonth();
  const { rows, firm } = attorneyPerformance(month);
  const fu = utilization(firm);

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
            {tab === "performance" && <MonthSelect path="/admin" value={month} options={months.map((m) => ({ value: m, label: monthRange(m).label }))} />}
          </div>
          <nav aria-label="Admin sections" className="flex gap-6 border-b border-line">
            {(["performance", "ai"] as const).map((t) => (
              <Link key={t} href={t === "performance" ? "/admin" : "/admin?tab=ai"} aria-current={tab === t ? "page" : undefined}
                className={`-mb-px flex pb-[10px] text-[13px] leading-4 ${tab === t ? "border-b-2 border-ink font-semibold text-ink" : "text-muted hover:text-ink"}`}>
                {t === "performance" ? "Performance" : "AI spend"}
              </Link>
            ))}
          </nav>
        </div>

        {tab === "ai" ? (
          <p className="text-[13px] text-faint">AI spend is being built.</p>
        ) : (
          <>
            <section aria-label="Firm summary" className="flex border-b border-line">
              <Summary first label="Utilization" value={show(fu)} note={firm.targetHours ? `${hours(firm.tenths)} of ${firm.targetHours} attorney billable hours` : "No targets set"} />
              <Summary label="Realization" value={show(realization(firm))} note="billed ÷ value of time billed" />
              <Summary label="Collection rate" value={show(collection(firm))} note={`collected ÷ billed, ${money(firm.collected)} of ${money(firm.billed)}`} />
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
                <span className="w-[80px] shrink-0 text-right">Open</span>
              </div>
              {rows.map((r) => <Row key={r.id} r={r} />)}
              <div data-perf-row="firm" className="flex h-11 shrink-0 items-center font-mono text-[13px] font-semibold text-ink">
                <span className="grow font-sans">Firm total</span>
                <span className="w-[120px] shrink-0 text-right">{money(firm.collected)}</span>
                <span className="w-[210px] shrink-0 pl-7 text-[12px] font-normal text-muted">{hours(firm.tenths)}/{firm.targetHours ?? "—"}</span>
                <span className="w-[96px] shrink-0 text-right">{show(fu)}</span>
                <span className="w-[96px] shrink-0 text-right">{show(realization(firm))}</span>
                <span className="w-[96px] shrink-0 text-right">{show(collection(firm))}</span>
                <span className="w-[80px] shrink-0 text-right">{firm.open}</span>
              </div>
              <p className="pt-2 text-[12px] leading-4 text-faint">Paralegal time isn&apos;t counted here. Contingency matters bill no hourly time, so their hours count toward utilization but not realization.</p>
            </section>
          </>
        )}
      </div>
    </Panel>
  );
}

function Summary({ label, value, note, first }: { label: string; value: string; note: string; first?: boolean }) {
  return (
    <div className={`flex grow basis-0 flex-col gap-[6px] pb-5 ${first ? "pr-5" : "border-l border-line px-5"}`}>
      <span className="text-[12px] leading-4 text-muted">{label}</span>
      <span className="font-mono text-[28px] font-medium leading-[34px] tracking-[-0.03em] text-ink">{value}</span>
      <span className="text-[12px] leading-4 text-muted">{note}</span>
    </div>
  );
}

function Row({ r }: { r: PerfRow }) {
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
      <span className="w-[80px] shrink-0 text-right">{r.open}</span>
    </div>
  );
}
