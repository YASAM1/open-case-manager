import Link from "next/link";
import { Panel } from "@/components/Panel";
import { requireUser } from "@/lib/current-user";

export const dynamic = "force-dynamic";

// Admin panel (F092), from Paper "Admin · Performance". Admins only: anyone else gets the 403 page.
// Performance figures arrive in F093–F095; the AI spend tab in F111.
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireUser(["admin"]);
  const tab = (await searchParams).tab === "ai" ? "ai" : "performance";
  return (
    <Panel title="Admin">
      <div className="flex flex-col gap-8 px-14 pb-12 pt-10">
        <div className="flex flex-col gap-[6px]">
          <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-ink">Admin</h1>
          <p className="text-[14px] leading-[18px] text-muted">Firm performance and AI spend · visible to admins only</p>
          <nav aria-label="Admin sections" className="mt-[10px] flex self-start gap-[2px] rounded-[9px] border border-line bg-panel p-[3px]">
            {(["performance", "ai"] as const).map((t) => (
              <Link key={t} href={t === "performance" ? "/admin" : "/admin?tab=ai"} aria-current={tab === t ? "page" : undefined}
                className={`flex h-7 items-center rounded-[6px] px-3 text-[13px] leading-4 ${tab === t ? "bg-ground font-medium text-ink" : "text-muted hover:text-ink"}`}>
                {t === "performance" ? "Performance" : "AI spend"}
              </Link>
            ))}
          </nav>
        </div>
        <p className="text-[13px] text-faint">{tab === "performance" ? "Performance figures are being built." : "AI spend is being built."}</p>
      </div>
    </Panel>
  );
}
