"use client";

import { useState } from "react";

// F091: Paper "Ad platform connections". Placeholders only — they never connect to anything.
const PLATFORMS = [
  { key: "google", letter: "G", name: "Google Ads", sub: "Would pull daily spend automatically" },
  { key: "meta", letter: "M", name: "Meta Ads Manager", sub: "Facebook + Instagram campaigns" },
];

export default function AdConnections() {
  const [note, setNote] = useState<string | null>(null);
  return (
    <section aria-label="Ad platform connections" className="flex flex-col gap-[10px]">
      <h2 className="text-[14px] font-semibold leading-[18px] text-ink">Ad platform connections</h2>
      <div className="flex gap-3">
        {PLATFORMS.map((p) => (
          <div key={p.key} className="flex grow basis-0 items-center gap-[14px] rounded-[12px] border border-dashed border-input px-4 py-[14px]">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-ground text-[13px] font-bold text-muted">{p.letter}</span>
            <span className="flex grow flex-col gap-[2px]">
              <span className="text-[14px] font-medium leading-[18px] text-ink">{p.name}</span>
              <span className="text-[12px] leading-4 text-muted">{p.sub}</span>
            </span>
            <button
              type="button"
              aria-disabled="true"
              data-coming-soon={p.key}
              onClick={() => setNote(`${p.name} isn't connected: this integration isn't built yet. Enter spend by hand with + Add spend, or upload a CSV.`)}
              className="flex h-[30px] items-center rounded-[8px] border border-line bg-card-soft px-3 text-[12px] font-medium leading-4 text-faint"
            >
              Connect · Coming soon
            </button>
          </div>
        ))}
      </div>
      <p role={note ? "status" : undefined} className={`text-[12px] leading-4 ${note ? "font-medium text-[#5C4310]" : "text-faint"}`}>
        {note ?? "Not built yet. Enter spend by hand or upload a CSV for now."}
      </p>
    </section>
  );
}
