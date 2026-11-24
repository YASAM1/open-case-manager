"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/current-user";
import { runSuggestion } from "@/lib/chat/run";
import { candidateSuggestions, getSuggestions } from "@/lib/suggestions";

// F081: run one of Home's suggested actions in a new chat, then open it.
export async function runSuggestedAction(suggestionId: string): Promise<{ error: string } | void> {
  const me = await requireUser();
  const set = await getSuggestions(me);
  const s = set.items.find((x) => x.id === suggestionId) ?? candidateSuggestions().find((x) => x.id === suggestionId);
  if (!s) return { error: "That suggestion is out of date. Refresh to see current ones." };
  const chatId = await runSuggestion(me, s);
  redirect(`/chat/${chatId}`);
}
