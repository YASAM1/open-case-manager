import Link from "next/link";
import type { SortDir, SortKey } from "@/lib/matters";

// Sortable column header (F121). Dates sort newest first on the first click; text sorts A→Z.
export function SortHeader({
  label, col, sort, dir, firstDir = "asc", className = "",
}: { label: string; col: SortKey; sort: SortKey | null; dir: SortDir; firstDir?: SortDir; className?: string }) {
  const active = sort === col;
  const nextDir: SortDir = active ? (dir === "asc" ? "desc" : "asc") : firstDir;
  return (
    <th
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`h-8 border-b border-line pr-4 text-left text-[12px] font-normal leading-4 ${className}`}
    >
      <Link href={`/matters?sort=${col}&dir=${nextDir}`} className={`inline-flex items-center gap-1 hover:text-ink ${active ? "font-medium text-ink" : "text-faint"}`}>
        {label}
        <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden className={active ? "" : "opacity-40"}>
          <path d="M4 1L7 4H1L4 1Z" fill={active && dir === "asc" ? "#1A1A19" : "#C9C8C3"} />
          <path d="M4 9L1 6H7L4 9Z" fill={active && dir === "desc" ? "#1A1A19" : "#C9C8C3"} />
        </svg>
      </Link>
    </th>
  );
}
