import { count, eq, isNull } from "drizzle-orm";
import type { SidebarCounts } from "@/components/Sidebar";
import { db, schema } from "@/db";
import { todayIso } from "@/lib/format";
import { waitingOnHuman } from "@/lib/agents-people";
import { listMyOpenTasks } from "@/lib/tasks";

// Counts shown next to sidebar items. Each one is added when its data exists.
export async function getSidebarCounts(userId?: string): Promise<SidebarCounts> {
  try {
    const leads = db.select({ n: count() }).from(schema.lead).where(isNull(schema.lead.archivedAt)).get();
    const review = db.select({ n: count() }).from(schema.aiDraft).where(eq(schema.aiDraft.status, "needs_review")).get();
    // My overdue tasks (Paper v2 shows this in red next to "My tasks").
    const myOverdue = userId ? listMyOpenTasks(userId).filter((t) => t.dueDate !== null && t.dueDate < todayIso()).length : 0;
    return { leads: leads?.n ?? 0, review: review?.n ?? 0, myOverdue, waiting: waitingOnHuman() };
  } catch {
    return {}; // database not migrated yet
  }
}
