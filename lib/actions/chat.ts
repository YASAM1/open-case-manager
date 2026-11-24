"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { answer } from "@/lib/chat/ask";
import { checkAiBudget } from "@/lib/ai/usage";
import { requireUser } from "@/lib/current-user";
import { runSuggestion } from "@/lib/chat/run";
import { candidateSuggestions, getSuggestions } from "@/lib/suggestions";

// F081: run one of Home's suggested actions in a new chat, then open it.
export async function runSuggestedAction(suggestionId: string): Promise<{ error: string } | void> {
  const me = await requireUser();
  const set = await getSuggestions(me);
  const s = set.items.find((x) => x.id === suggestionId) ?? candidateSuggestions().find((x) => x.id === suggestionId);
  if (!s) return { error: "That suggestion is out of date. Refresh to see current ones." };
  const budget = checkAiBudget(me); // F112
  if (!budget.ok) return { error: budget.message };
  const chatId = await runSuggestion(me, s);
  redirect(`/chat/${chatId}`);
}

const askSchema = (s: unknown) => (typeof s === "string" ? s.trim().slice(0, 2000) : "");

// F083: ask a question — from Home (new chat) or as a reply in an existing chat.
export async function askQuestion(chatId: string | null, _prev: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const me = await requireUser();
  const text = askSchema(fd.get("text"));
  if (!text) return { error: "Type a question first." };
  const budget = checkAiBudget(me); // F112: no chat, no run when AI is paused
  if (!budget.ok) return { error: budget.message };
  let id = chatId;
  if (id) {
    const c = db.select().from(schema.chat).where(eq(schema.chat.id, id)).get();
    if (!c || c.userId !== me.id) return { error: "This chat isn't available." };
  } else {
    id = crypto.randomUUID();
    db.insert(schema.chat).values({ id, userId: me.id, title: text.length > 60 ? `${text.slice(0, 57)}…` : text }).run();
  }
  db.insert(schema.chatMessage).values({ id: crypto.randomUUID(), chatId: id, role: "user", text }).run();
  const history = db.select({ role: schema.chatMessage.role, text: schema.chatMessage.text }).from(schema.chatMessage)
    .where(eq(schema.chatMessage.chatId, id)).orderBy(asc(schema.chatMessage.createdAt)).all().slice(-12);
  await answer(me, id, history);
  revalidatePath(`/chat/${id}`);
  if (!chatId) redirect(`/chat/${id}`);
  return {};
}
