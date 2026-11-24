import type { ActivityKind } from "@/lib/activity";

// One small icon per timeline item type (F051). Line icons in the v2 style (1.5px stroke), tinted by type.
const TINT: Record<ActivityKind, { fg: string; bg: string; label: string }> = {
  note: { fg: "#9A5B00", bg: "#FBF3DF", label: "Note" },
  document: { fg: "#3F5B78", bg: "#E8EEF4", label: "Document" },
  email: { fg: "#3F5B78", bg: "#E8EEF4", label: "Email" },
  form: { fg: "#9A5B00", bg: "#FBF3DF", label: "Form answers" },
  stage: { fg: "#1E5B47", bg: "#E6EFEB", label: "Stage change" },
  automation: { fg: "#1E5B47", bg: "#E6EFEB", label: "Automation" },
  ai: { fg: "#5B4A8A", bg: "#EEEBF5", label: "AI step" },
  audit: { fg: "#6F6E69", bg: "#F3F3F1", label: "Change" },
};

const PATHS: Record<ActivityKind, string> = {
  note: "M4 3.5h8M4 6.5h8M4 9.5h5M3 1.5h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z",
  document: "M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5L9.5 1.5ZM9.5 1.5V5H13",
  email: "M2 3.5h12v9H2v-9ZM2 4l6 4.5L14 4",
  form: "M4 1.5h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1ZM5.5 5h1M8 5h3M5.5 8h1M8 8h3M5.5 11h1M8 11h3",
  stage: "M2 8h10M9 4.5 12.5 8 9 11.5",
  automation: "M9 1.5 3.5 9H8l-1 5.5L12.5 7H8l1-5.5Z",
  ai: "M8 1.5l1.3 3.7 3.7 1.3-3.7 1.3L8 11.5 6.7 7.8 3 6.5l3.7-1.3L8 1.5ZM12.5 10.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z",
  audit: "M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z",
};

export default function ActivityIcon({ kind }: { kind: ActivityKind }) {
  const t = TINT[kind];
  return (
    <span role="img" aria-label={t.label} title={t.label} data-icon={kind} className="flex size-[22px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: t.bg }}>
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke={t.fg} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[kind]} /></svg>
    </span>
  );
}
