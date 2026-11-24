import Link from "next/link";
import type { runSearch } from "@/lib/conflict-checks";
import { btnSecondary, inputCls } from "./ui";

// Step 1 of a conflict check: search names (GET, so results are shareable and nothing is saved yet).
export default function ConflictSearch({ path, names, results }: { path: string; names: string[]; results: ReturnType<typeof runSearch> | null }) {
  return (
    <div className="flex flex-col gap-3">
      <form action={path} className="flex flex-col gap-2" role="search" aria-label="Conflict search">
        <label htmlFor="names" className="text-[12px] font-medium leading-4 text-body">Names to search · one per line (client, other parties, companies)</label>
        <textarea id="names" name="names" rows={3} defaultValue={names.join("\n")} className={`${inputCls} h-auto py-2`} />
        <div><button type="submit" className={btnSecondary}>Search</button></div>
      </form>
      {results && (
        <section aria-label="Search results" className="flex flex-col gap-2">
          {results.map((r) => (
            <div key={r.name} className="rounded-[8px] border border-line bg-panel px-3 py-2">
              <p className="text-[13px] leading-[19px] text-ink">
                <strong className="font-semibold">{r.name}</strong>{" "}
                <span className={r.hits.length ? "text-warn" : "text-muted"}>· {r.hits.length === 0 ? "no matches" : `${r.hits.length} ${r.hits.length === 1 ? "match" : "matches"}`}</span>
              </p>
              {r.hits.length > 0 && (
                <ul className="mt-1 flex flex-col gap-[2px] text-[12px] leading-[17px] text-body">
                  {r.hits.map((h, i) => (
                    <li key={i}>
                      {h.name} · {h.role} ·{" "}
                      <Link href={h.kind === "matter" ? `/matters/${h.recordId}` : `/leads/${h.recordId}/edit`} className="underline-offset-2 hover:underline">
                        {h.recordNumber ? `${h.recordNumber} ` : ""}{h.recordLabel}
                      </Link>
                      {h.archived ? " (archived)" : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
