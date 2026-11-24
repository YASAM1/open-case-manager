import { count, isNull } from "drizzle-orm";
import type { SidebarCounts } from "@/components/Sidebar";
import { db, schema } from "@/db";

// Counts shown next to sidebar items. Each one is added when its data exists.
export async function getSidebarCounts(): Promise<SidebarCounts> {
  try {
    const leads = db.select({ n: count() }).from(schema.lead).where(isNull(schema.lead.archivedAt)).get();
    return { leads: leads?.n ?? 0 };
  } catch {
    return {}; // database not migrated yet
  }
}
