"use server";

import { requireUser } from "@/lib/current-user";
import { searchRecords, type SearchGroups } from "@/lib/search";

// F076: live results for the search dialog. Signed-in staff only.
export async function quickSearch(q: string): Promise<SearchGroups> {
  const me = await requireUser();
  return searchRecords(typeof q === "string" ? q : "", me, 5);
}
