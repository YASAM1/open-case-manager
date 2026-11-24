"use client";

import { useState } from "react";
import type { MonthPoint } from "@/lib/marketing";

// F109: Paper "Metric tabs" + "Main chart". Five big numbers with 12-month sparklines; the selected one drives the
// main chart. Ad spend (the default) shows spend bars with the signed-cases line, as in Paper.
export type MetricTab = { key: "spend" | "leads" | "signed" | "cpa" | "fees"; label: string; value: string; sub: React.ReactNode };

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const compact = (c: number) => (c >= 100_000_00 ? `$${Math.round(c / 100_000)}k` : c >= 1_000_00 ? `$${(c / 100_000).toFixed(1)}k` : money(c));
const pick = (p: MonthPoint, k: MetricTab["key"]) => (k === "cpa" ? p.cpa : p[k]);
const fmt = (k: MetricTab["key"], v: number) => (k === "leads" || k === "signed" ? String(v) : compact(v));

function Spark({ values, active }: { values: (number | null)[]; active: boolean }) {
  const nums = values.map((v) => v ?? 0);
  const max = Math.max(...nums, 1), min = Math.min(...nums);
  const y = (v: number) => 24 - ((v - min) / (max - min || 1)) * 20;
  const pts = nums.map((v, i) => `${(i * 70) / Math.max(1, nums.length - 1)},${y(v).toFixed(1)}`);
  const color = active ? "var(--color-ink)" : "var(--color-faint)";
  const last = pts[pts.length - 1]?.split(",") ?? ["70", "14"];
  return (
    <svg width="72" height="28" viewBox="0 0 72 28" aria-hidden className="shrink-0">
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} />
    </svg>
  );
}

export default function MetricTabs({ tabs, series }: { tabs: MetricTab[]; series: MonthPoint[] }) {
  const [sel, setSel] = useState<MetricTab["key"]>(tabs[0]?.key ?? "spend");
  const tab = tabs.find((t) => t.key === sel) ?? tabs[0];
  const vals = series.map((p) => pick(p, sel) ?? 0);
  const max = Math.max(...vals, 1);
  const signedMax = Math.max(...series.map((p) => p.signed), 1);
  const W = 1000, H = 200, L = 52, R = 84, T = 14, B = 26;
  const plotW = W - L - R, plotH = H - T - B;
  const slot = plotW / series.length;
  const yv = (v: number, m: number) => T + plotH - (v / m) * plotH;
  const lastSigned = series[series.length - 1]?.signed ?? 0;

  return (
    <>
      <div role="tablist" aria-label="Marketing metrics" className="flex border-y border-line">
        {tabs.map((t, i) => {
          const on = t.key === sel;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={on} data-metric-tab={t.key} onClick={() => setSel(t.key)}
              className={`-mt-px flex min-w-0 grow basis-0 flex-col gap-[10px] px-5 pb-4 pt-[18px] text-left ${i ? "border-l border-line" : ""} ${on ? "border-t-2 border-t-ink bg-card" : "border-t-2 border-t-transparent hover:bg-card-soft"}`}>
              <span className={`text-[13px] leading-4 ${on ? "font-medium text-body" : "text-muted"}`}>{t.label}</span>
              <span className="font-mono text-[36px] font-medium leading-[44px] tracking-[-0.04em] text-ink">{t.value}</span>
              <span className="flex items-end justify-between gap-2">
                <span className="text-[12px] leading-4 text-muted">{t.sub}</span>
                <Spark values={series.map((p) => pick(p, t.key))} active={on} />
              </span>
            </button>
          );
        })}
      </div>

      <section aria-label="Main chart" role="tabpanel" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-[10px]">
            <h2 className="text-[15px] font-semibold leading-[18px] text-ink" data-main-chart-title>{sel === "spend" ? "Ad spend and signed cases" : tab.label}</h2>
            <span className="text-[13px] leading-4 text-faint">last 12 months</span>
          </div>
          <div className="flex items-center gap-[18px] text-[12px] leading-4 text-muted">
            <span className="flex items-center gap-[6px]"><span className="size-[10px] rounded-[2px] bg-input" />{tab.label}</span>
            {sel === "spend" && <span className="flex items-center gap-[6px]"><span className="h-[2px] w-[14px] bg-ink" />Signed cases</span>}
          </div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${tab.label} by month, last 12 months`}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={L} x2={W - R} y1={yv(max * f, max)} y2={yv(max * f, max)} stroke="var(--color-line-soft)" />
              <text x={L - 8} y={yv(max * f, max) + 4} textAnchor="end" fontSize="11" fill="var(--color-faint)" fontFamily="var(--font-mono)">{fmt(sel, Math.round(max * f))}</text>
            </g>
          ))}
          {series.map((p, i) => {
            const v = pick(p, sel);
            const x = L + i * slot + slot * 0.2, w = slot * 0.6;
            const isLast = i === series.length - 1;
            return (
              <g key={p.month}>
                {v !== null && v > 0 && <rect x={x} y={yv(v, max)} width={w} height={T + plotH - yv(v, max)} rx="3" fill={isLast ? "var(--color-faint)" : "var(--color-input)"}><title>{`${p.label}: ${fmt(sel, v)}`}</title></rect>}
                <text x={x + w / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={isLast ? "var(--color-ink)" : "var(--color-faint)"} fontFamily="var(--font-mono)">{p.label}</text>
              </g>
            );
          })}
          {sel === "spend" && (
            <>
              <polyline fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round"
                points={series.map((p, i) => `${L + i * slot + slot / 2},${yv(p.signed, signedMax).toFixed(1)}`).join(" ")} />
              {series.map((p, i) => <circle key={p.month} cx={L + i * slot + slot / 2} cy={yv(p.signed, signedMax)} r="3.5" fill="var(--color-panel)" stroke="var(--color-ink)" strokeWidth="2"><title>{`${p.label}: ${p.signed} signed`}</title></circle>)}
              <text x={L + (series.length - 0.5) * slot + 10} y={Math.max(T + 10, yv(lastSigned, signedMax) + 4)} fontSize="12" fontWeight="600" fill="var(--color-ink)" fontFamily="var(--font-mono)">{lastSigned} signed</text>
            </>
          )}
        </svg>
      </section>
    </>
  );
}
