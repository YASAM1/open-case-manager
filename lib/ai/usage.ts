import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { aiCapCents, automationLimitCents } from "@/lib/settings";

// AI usage log (F095). Every model call records one row with its cost, priced from the model the API actually
// used (a server-side fallback can answer with a different model than the one requested).
// Prices in dollars per million tokens [input, output], from Anthropic's published pricing.
const PRICES: { prefix: string; price: (inputTokens: number) => [number, number] }[] = [
  { prefix: "claude-opus-5-5", price: () => [4, 20] },
  { prefix: "claude-haiku-5-5", price: (inp) => (inp > 100_000 ? [0.5, 2.5] : [0.1, 0.5]) },
];
const FALLBACK_PRICE: [number, number] = [4, 20]; // unknown model: price like Opus rather than undercount

// $ per million tokens = micro-dollars per token, so cost in micro-dollars is just tokens × price.
export function costMicros(model: string, inputTokens: number, outputTokens: number): number {
  const [pin, pout] = PRICES.find((p) => model.startsWith(p.prefix))?.price(inputTokens) ?? FALLBACK_PRICE;
  return Math.round(inputTokens * pin + outputTokens * pout);
}

export type AiRunInput = {
  kind: string; action: string; model: string; inputTokens: number; outputTokens: number;
  matterId?: string | null; userId?: string | null; draftId?: string | null; outcome?: string | null;
};

// Never throws: a logging problem must not break the AI feature that called it.
export function logAiRun(r: AiRunInput): void {
  try {
    db.insert(schema.aiRun).values({
      id: crypto.randomUUID(), kind: r.kind, action: r.action, model: r.model,
      inputTokens: r.inputTokens, outputTokens: r.outputTokens, costMicros: costMicros(r.model, r.inputTokens, r.outputTokens),
      matterId: r.matterId ?? null, userId: r.userId ?? null, draftId: r.draftId ?? null, outcome: r.outcome ?? null,
    }).run();
  } catch (e) {
    console.error("[ai-usage] could not log run", e);
  }
}

// Sum token usage across several responses (the Q&A tool loop makes more than one call).
export const addUsage = (a: { input_tokens: number; output_tokens: number }, b: { input_tokens: number; output_tokens: number }) =>
  ({ input_tokens: a.input_tokens + b.input_tokens, output_tokens: a.output_tokens + b.output_tokens });

// F097: the sidebar meter — firm AI spend this month vs the firm cap, percent used and days left in the month.
export type AiMeter = { monthName: string; spentMicros: number; capCents: number; pct: number; daysLeft: number };
export function aiMeter(now = new Date()): AiMeter {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const row = db.select({ spent: sql<number>`coalesce(sum(${schema.aiRun.costMicros}), 0)` }).from(schema.aiRun)
    .where(and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end))).get();
  const spentMicros = Number(row?.spent ?? 0);
  const capCents = aiCapCents();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return {
    monthName: now.toLocaleDateString("en-US", { month: "long" }),
    spentMicros, capCents,
    pct: capCents ? (spentMicros / 1e4 / capCents) * 100 : 0, // micros -> cents is / 10,000
    daysLeft: lastDay - now.getDate(),
  };
}

// F112: spend limits. Admins are never paused. Everyone else (and automations) pause when the firm reaches 100% of
// its cap, or when their own monthly limit is reached. Call before every AI request.
export const AI_PAUSED = "AI paused: monthly limit reached";
export type AiBudget = { ok: true } | { ok: false; message: string };
export function checkAiBudget(who: { id: string; role: string } | null, now = new Date()): AiBudget {
  if (who?.role === "admin") return { ok: true };
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const inMonth = and(gte(schema.aiRun.createdAt, start), lt(schema.aiRun.createdAt, end));
  const sum = (where: ReturnType<typeof and>) =>
    Number(db.select({ s: sql<number>`coalesce(sum(${schema.aiRun.costMicros}), 0)` }).from(schema.aiRun).where(where).get()?.s ?? 0) / 10_000; // cents
  const cap = aiCapCents();
  if (sum(inMonth) >= cap) return { ok: false, message: `${AI_PAUSED}. The firm has used its monthly AI cap; an admin can raise it in Admin → AI spend.` };
  const limit = who ? db.select({ l: schema.user.aiLimitCents }).from(schema.user).where(eq(schema.user.id, who.id)).get()?.l ?? null : automationLimitCents();
  const mine = who ? and(inMonth, eq(schema.aiRun.userId, who.id)) : and(inMonth, sql`${schema.aiRun.userId} is null`);
  if (limit !== null && sum(mine) >= limit) {
    return { ok: false, message: `${AI_PAUSED}. ${who ? "You've reached your personal monthly AI limit" : "Automations have reached their monthly AI limit"}; an admin can raise it in Admin → AI spend.` };
  }
  return { ok: true };
}
