import { isNull } from "drizzle-orm";
import { schema } from "@/db";
import type { CurrentUser } from "@/lib/current-user";

// Who can see what (F078). One place for the rules the list pages and search share:
// - every signed-in role sees open (not archived) matters and leads, and the people on open matters;
// - archived records appear only on /archive;
// - billing (rates, amounts, invoices) is for attorneys and admins only (F021), so it is never searchable.
export const visibleMatters = (_me: CurrentUser) => isNull(schema.matter.archivedAt);
export const visibleLeads = (_me: CurrentUser) => isNull(schema.lead.archivedAt);
export const canSeeBilling = (me: CurrentUser) => me.role === "admin" || me.role === "attorney";
