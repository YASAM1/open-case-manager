import Sidebar from "@/components/Sidebar";
import { aiMeter } from "@/lib/ai/usage";
import { requireUser, sidebarLabel } from "@/lib/current-user";
import { getSidebarCounts } from "@/lib/sidebar-counts";

// Every page in the app needs a signed-in staff member (F018). The sidebar reads live data.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const counts = await getSidebarCounts(user.id);
  return (
    <div className="flex h-screen min-w-[1100px] py-2 pr-2">
      <Sidebar user={{ initials: user.initials, label: sidebarLabel(user), role: user.role }} counts={counts} ai={aiMeter()} />
      {children}
    </div>
  );
}
