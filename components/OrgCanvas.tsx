"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BOARD_H, BOARD_W, CARD_H, CARD_W } from "@/lib/org-layout";

// F113: Paper "Org canvas" — the firm as one tree on a 1091×580 board with zoom (−, %, +, fit).
// Nodes arrive positioned (x, y = top-left of a 196×118 card); lines arrive as SVG path data.

export type CanvasNode = {
  key: string; kind: "person" | "agent"; x: number; y: number; lead?: boolean;
  name: string; subtitle: string; status: "running" | "working" | "waiting" | "away"; activity: string;
  counts: { text: string; warn?: boolean }[];
  initials?: string; color?: string; icon?: "lead" | "intake" | "conflict" | "drafting" | "billing";
  href?: string; // F114/F115: card opens a drill-in
};

const DOT: Record<CanvasNode["status"], string> = {
  running: "bg-[#5DBB95] shadow-[0_0_0_3px_#5DBB9540]", working: "bg-primary", waiting: "bg-[#D9A54A]", away: "bg-[#B9B7B0]",
};

function AgentIcon({ icon }: { icon: NonNullable<CanvasNode["icon"]> }) {
  const c = icon === "lead" ? "#FFFFFF" : "var(--color-primary)";
  const p = { fill: "none", stroke: c, strokeWidth: 1.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
      {icon === "lead" && <><rect x="3" y="5" width="10" height="8" rx="2" {...p} /><path d="M8 5V2.5" {...p} /><circle cx="6" cy="9" r="1" fill={c} /><circle cx="10" cy="9" r="1" fill={c} /></>}
      {icon === "intake" && <><path d="M4 2.5h6l2.5 2.5v8.5H4z" {...p} /><path d="M6 8h4.5M6 10.5h3" {...p} /></>}
      {icon === "conflict" && <path d="M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z" {...p} />}
      {icon === "drafting" && <path d="M3 13l1-3.5L10.5 3 13 5.5 6.5 12z" {...p} />}
      {icon === "billing" && <><rect x="3" y="2.5" width="10" height="11" rx="1.5" {...p} /><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" {...p} /></>}
    </svg>
  );
}

export default function OrgCanvas({ nodes, solid, dashed }: { nodes: CanvasNode[]; solid: string; dashed: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const fit = () => { const w = wrap.current?.clientWidth ?? BOARD_W; setZoom(Math.max(0.5, Math.min(1, Math.floor((w / BOARD_W) * 100) / 100))); }; // fit never enlarges past 100%
  useEffect(() => { const w = wrap.current?.clientWidth ?? BOARD_W; if (w < BOARD_W) fit(); }, []);
  const step = (d: number) => setZoom((z) => Math.max(0.5, Math.min(1.5, Math.round((z + d) * 10) / 10)));

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <div ref={wrap} className="w-full min-w-0 overflow-auto rounded-[12px] border border-line bg-card-soft">
        <div style={{ width: BOARD_W * zoom, height: (BOARD_H - 56) * zoom }}>
          <div className="relative origin-top-left" style={{ width: BOARD_W, height: BOARD_H - 56, transform: `scale(${zoom})` }} role="tree" aria-label="Firm tree: people and agents">
            <svg width={BOARD_W} height={BOARD_H - 56} className="absolute left-0 top-0" aria-hidden>
              <path d={solid} fill="none" stroke="#CFCDC8" strokeWidth="1.5" />
              <path d={dashed} fill="none" stroke="#1E5B478C" strokeWidth="1.5" strokeDasharray="5 4" />
            </svg>
            {nodes.map((n) => {
              const Card = n.href ? Link : "div";
              return (
              <Card key={n.key} {...(n.href ? { href: n.href } : {}) as { href: string }} role="treeitem" aria-label={`${n.name}, ${n.status}`} data-org-card={n.key} data-org-kind={n.kind}
                className={`absolute flex flex-col justify-between rounded-[10px] bg-panel ${n.href ? "cursor-pointer hover:shadow-[0_6px_18px_#1A1A1914]" : ""} ${n.lead ? "border-2 border-ink p-[11px] shadow-[0_6px_18px_#1A1A1914]" : "border border-line p-3"}`}
                style={{ left: n.x, top: n.y, width: CARD_W, height: CARD_H }}>
                {/* the whole card is the link when href is set */}
                <div className="flex items-center gap-[10px]">
                  {n.kind === "person"
                    ? <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-panel" style={{ backgroundColor: n.color }}>{n.initials}</span>
                    : <span className={`flex size-[30px] shrink-0 items-center justify-center rounded-[8px] ${n.lead ? "bg-primary" : "bg-primary-soft"}`}><AgentIcon icon={n.icon ?? "lead"} /></span>}
                  <span className="flex min-w-0 flex-col gap-px">
                    <span className="truncate text-[14px] font-semibold leading-[18px] text-ink">{n.name}</span>
                    <span className="truncate text-[12px] leading-4 text-muted">{n.subtitle}</span>
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-[6px]">
                  <span className={`size-[7px] shrink-0 rounded-full ${DOT[n.status]}`} aria-hidden />
                  <span className="truncate text-[12px] leading-4 text-body" title={n.activity}>{n.activity}</span>
                </div>
                <div className="flex gap-3">
                  {n.counts.map((c) => <span key={c.text} className={`font-mono text-[11px] leading-[14px] ${c.warn ? "font-semibold text-warn" : "text-faint"}`}>{c.text}</span>)}
                </div>
              </Card>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-[18px] text-[12px] leading-4 text-muted" aria-label="Legend">
          <span className="flex items-center gap-[6px]"><span className="w-4 border-t-[1.5px] border-[#CFCDC8]" />Person</span>
          <span className="flex items-center gap-[6px]"><span className="w-4 border-t-[1.5px] border-dashed border-primary" />Agent</span>
          {(["running", "working", "waiting", "away"] as const).map((s) => (
            <span key={s} className="flex items-center gap-[6px]"><span className={`size-[7px] rounded-full ${DOT[s]}`} />{{ running: "Running", working: "Working", waiting: "Waiting on a human", away: "Away (no work record today)" }[s]}</span>
          ))}
        </div>
        <div className="flex items-center gap-[2px] rounded-[8px] border border-line bg-panel p-[3px]">
          <button type="button" aria-label="Zoom out" onClick={() => step(-0.1)} className="h-6 w-[26px] text-[14px] leading-[18px] text-body">−</button>
          <span className="flex h-6 items-center px-[6px] font-mono text-[11px] leading-[14px] text-body" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => step(0.1)} className="h-6 w-[26px] text-[14px] leading-[18px] text-body">+</button>
          <button type="button" aria-label="Fit to width" onClick={fit} className="flex h-6 w-[26px] items-center justify-center border-l border-line-soft">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M1.5 4.5v-3h3M7.5 1.5h3v3M10.5 7.5v3h-3M4.5 10.5h-3v-3" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
