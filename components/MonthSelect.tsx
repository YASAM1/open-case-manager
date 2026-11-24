"use client";

import { useRouter } from "next/navigation";

// Paper v2 top-bar month control (28px, 7px radius, #E7E6E3 border).
export default function MonthSelect({ value, options, path = "/dashboard" }: { value: string; options: { value: string; label: string }[]; path?: string }) {
  const router = useRouter();
  return (
    <label className="relative flex h-7 items-center rounded-[7px] border border-line pl-[10px] pr-6">
      <span className="sr-only">Month</span>
      <select
        value={value}
        onChange={(e) => router.push(`${path}${path.includes("?") ? "&" : "?"}month=${e.target.value}`)}
        className="appearance-none bg-transparent text-[12px] leading-4 text-body outline-none"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden className="pointer-events-none absolute right-[10px]">
        <path d="M3 4.5l3 3 3-3" fill="none" stroke="#6F6E69" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </label>
  );
}
