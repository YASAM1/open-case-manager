import Link from "next/link";
import type { MatterRow } from "@/lib/matters";
import { Avatar } from "./Avatar";

// Columns + cards (F025). Card style = Paper v2 Home suggestion card
// (white, #E7E6E3 border, 12px radius, 14px padding, 11px uppercase label, 14/500 title, 12px muted line).
export default function BoardColumns({ stages, matters }: { stages: string[]; matters: MatterRow[] }) {
  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
      {stages.map((stage) => {
        const cards = matters.filter((m) => m.stage === stage);
        return (
          <section
            key={stage}
            aria-label={`${stage} column`}
            data-stage={stage}
            className="flex w-[232px] min-w-[200px] shrink-0 grow basis-0 flex-col gap-2 rounded-[12px] border border-line bg-card p-2"
          >
            <header className="flex h-7 items-center gap-2 px-[6px]">
              <h2 className="grow text-[13px] font-semibold leading-4 text-ink">{stage}</h2>
              <span className="font-mono text-[11px] leading-[14px] text-muted">{cards.length}</span>
            </header>
            {cards.map((m) => (
              <article key={m.id} data-matter={m.id} className="flex flex-col gap-2 rounded-[12px] border border-line bg-panel p-[14px]">
                <span className="font-mono text-[11px] leading-[14px] tracking-[0.04em] text-faint">{m.number}</span>
                <Link href={`/matters/${m.id}`} className="text-[14px] font-medium leading-5 text-ink hover:underline">{m.name}</Link>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 grow truncate text-[12px] leading-[17px] text-muted">
                    {m.client}{m.extraClients > 0 ? ` +${m.extraClients}` : ""}
                  </span>
                  <span title={m.attorney.name}><Avatar initials={m.attorney.initials} color={m.attorney.color} /></span>
                </div>
              </article>
            ))}
            {cards.length === 0 && <p className="px-[6px] py-2 text-[12px] leading-4 text-faint">No matters</p>}
          </section>
        );
      })}
    </div>
  );
}
