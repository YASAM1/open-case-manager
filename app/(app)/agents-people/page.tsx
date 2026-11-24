import Link from "next/link";
import OrgCanvas, { type CanvasNode } from "@/components/OrgCanvas";
import { CARD_H, CARD_W } from "@/lib/org-layout";
import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";
import { firmView, type AgentCard, type PersonCard } from "@/lib/agents-people";

export const dynamic = "force-dynamic";

const ago = (ms: number | null) => {
  if (ms === null) return "nothing waiting";
  const m = Math.floor(ms / 60_000);
  return m < 60 ? `oldest ${m}m` : m < 1440 ? `oldest ${Math.floor(m / 60)}h ${m % 60}m` : `oldest ${Math.floor(m / 1440)}d`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Agents and People · Firm view (F113), Paper "Agents and People · Firm view". Everyone can see the firm tree.
export default async function AgentsPeoplePage() {
  const me = await requireUser();
  const v = firmView(new Date(), { id: me.id, seesDetails: me.role !== "paralegal" });
  const now = new Date();

  // Layout (Paper coordinates): attorneys + the Case Manager on row 2, paralegals and sub-agents on row 3,
  // the managing partner centred above row 2.
  const ROW1 = 28, ROW2 = 212, ROW3 = 396, GAP = 270;
  const cx = (x: number) => x + CARD_W / 2;
  const admin = v.people.find((p) => p.role === "admin");
  const attorneys = v.people.filter((p) => p.role === "attorney");
  const paralegals = v.people.filter((p) => p.role === "paralegal");
  const pos = new Map<string, { x: number; y: number }>();
  attorneys.forEach((a, i) => pos.set(a.id, { x: 16 + i * GAP, y: ROW2 }));
  const cmX = 16 + attorneys.length * GAP;
  if (admin) pos.set(admin.id, { x: Math.round((cx(16) + cx(cmX)) / 2 - CARD_W / 2), y: ROW1 });
  const usedUnder = new Map<string, number>();
  for (const p of paralegals) {
    const m = pos.get(p.managerId ?? "") ?? pos.get(admin?.id ?? "") ?? { x: 16, y: ROW2 };
    const k = usedUnder.get(p.managerId ?? "") ?? 0;
    usedUnder.set(p.managerId ?? "", k + 1);
    pos.set(p.id, { x: m.x + k * 216, y: ROW3 });
  }
  const subX = (j: number) => Math.round(cx(cmX) - (v.sub.length * 216 - 20) / 2 + j * 216);

  const personNode = (p: PersonCard): CanvasNode => ({
    key: p.id, kind: "person", ...pos.get(p.id)!, name: p.name,
    // F115: person drill-in — paralegals can open only their own.
    href: me.role !== "paralegal" || p.id === me.id ? `/agents-people/people/${p.id}` : undefined, subtitle: p.title, status: p.status, activity: p.activity,
    initials: p.initials, color: p.color,
    counts: [{ text: plural(p.tasksDone, "task") }, { text: `${p.hours.toFixed(1)}h` }, ...(p.reports ? [{ text: plural(p.reports, "report") }] : [])],
  });
  const agentNode = (a: AgentCard, x: number, y: number, lead = false): CanvasNode => ({
    key: a.id, kind: "agent", x, y, lead, href: "/agents-people/case-manager", name: a.name, subtitle: a.subtitle, status: a.status, activity: a.activity,
    icon: a.id === "case-manager" ? "lead" : a.id === "conflict" ? "conflict" : (a.id as CanvasNode["icon"]),
    counts: [{ text: plural(a.runs, "run") }, { text: `${a.toReview} to review`, warn: a.toReview > 0 }],
  });
  const nodes: CanvasNode[] = [
    ...v.people.filter((p) => pos.has(p.id)).map(personNode),
    agentNode(v.caseManager, cmX, ROW2, true),
    ...v.sub.map((a, j) => agentNode(a, subX(j), ROW3)),
  ];

  // Connector lines: solid = people, dashed = agents (Paper "Org canvas").
  const BUS1 = ROW1 + CARD_H + 33, BUS2 = ROW2 + CARD_H + 33;
  const adminC = admin ? cx(pos.get(admin.id)!.x) : cx(16);
  const attC = attorneys.map((a) => cx(pos.get(a.id)!.x));
  let solid = "";
  if (admin && attC.length) solid += `M${adminC} ${ROW1 + CARD_H}V${BUS1}M${Math.min(...attC)} ${BUS1}H${Math.max(adminC, ...attC)}` + attC.map((c) => `M${c} ${BUS1}V${ROW2}`).join("");
  for (const p of paralegals) {
    const m = pos.get(p.managerId ?? ""); const me = pos.get(p.id)!;
    if (m) solid += `M${cx(m.x)} ${m.y + CARD_H}V${(m.y + CARD_H + ROW3) / 2}H${cx(me.x)}V${ROW3}`;
  }
  const subC = v.sub.map((_, j) => cx(subX(j)));
  const dashed = `M${adminC} ${BUS1}H${cx(cmX)}V${ROW2}M${cx(cmX)} ${ROW2 + CARD_H}V${BUS2}M${Math.min(...subC)} ${BUS2}H${Math.max(...subC)}` + subC.map((c) => `M${c} ${BUS2}V${ROW3}`).join("");

  const s = v.strip;
  const stats: [string, string, string, string?][] = [
    ["Agent runs today", String(s.runs), `${s.runningNow} running now`],
    ["Waiting on a human", String(s.waiting), ago(s.oldestMs), "text-warn"],
    ["Tasks done by people", String(s.tasksDone), `of ${s.dueToday} due today`],
    ["Hours logged", s.hours.toFixed(1), plural(s.hoursPeople, "person", "people")],
    ["Drafts approved", String(s.approved), `${s.sentBack} sent back`, "text-primary"],
  ];

  return (
    <Panel title="Agents and People">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex items-end gap-3">
          <div className="flex grow flex-col gap-[6px]">
            <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Agents and People</h1>
            <p className="text-[14px] leading-[18px] text-muted">Who&apos;s doing what across the firm today · {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · from work records only</p>
          </div>
          <div className="flex shrink-0 items-center gap-[10px]">
            <span className="flex h-[34px] items-center rounded-[9px] border border-line bg-panel p-[3px]"><span aria-current="page" className="flex h-7 items-center rounded-[6px] bg-ground px-3 text-[13px] font-medium text-ink">Firm view</span></span>
            <Link href="/review" className="flex h-9 items-center gap-2 rounded-[9px] bg-ink px-[14px] text-[13px] font-medium text-panel">
              <span className="size-[7px] rounded-full bg-[#D9A54A]" aria-hidden />Needs review <span className="font-mono text-[12px] font-semibold text-[#D9A54A]">{s.waiting}</span>
            </Link>
          </div>
        </div>

        <section aria-label="Today" className="flex border-y border-line">
          {stats.map(([label, value, note, tone], i) => (
            <div key={label} className={`flex shrink grow basis-0 flex-col gap-[6px] py-4 ${i ? "border-l border-line px-5" : "pr-5"}`}>
              <span className="text-[13px] leading-4 text-muted">{label}</span>
              <span className="flex items-baseline gap-2">
                <span className={`font-mono text-[24px] font-medium leading-9 tracking-[-0.04em] ${tone && Number(value) > 0 ? tone : "text-ink"}`}>{value}</span>
                <span className="text-[12px] leading-4 text-muted">{note}</span>
              </span>
            </div>
          ))}
        </section>

        <OrgCanvas nodes={nodes} solid={solid} dashed={dashed} />
      </div>
    </Panel>
  );
}
