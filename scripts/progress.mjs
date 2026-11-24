#!/usr/bin/env node
// Prints a feature-list scoreboard: `npm run progress`
// Reads feature_list.json (the source of truth for "done").
import { readFileSync } from "node:fs";

const features = JSON.parse(readFileSync(new URL("../feature_list.json", import.meta.url), "utf8"));
const bar = (done, total, width = 20) => {
  const filled = total ? Math.round((done / total) * width) : 0;
  return "▓".repeat(filled) + "░".repeat(width - filled);
};

const byMilestone = new Map();
for (const f of features) {
  const m = byMilestone.get(f.milestone) ?? { done: 0, total: 0, next: null };
  m.total += 1;
  if (f.passes) m.done += 1;
  else if (!m.next) m.next = f;
  byMilestone.set(f.milestone, m);
}

const done = features.filter((f) => f.passes).length;
console.log(`\n  OPEN CASE MANAGER — Masai & Masai LLP`);
console.log(`  Passing ${done} / ${features.length}  ${bar(done, features.length, 30)}\n`);
for (const [name, m] of byMilestone) {
  const mark = m.done === m.total ? "✔" : " ";
  console.log(`  ${mark} ${bar(m.done, m.total, 12)} ${String(m.done).padStart(2)}/${String(m.total).padEnd(2)}  ${name}`);
}
const next = features.find((f) => !f.passes);
console.log(next ? `\n  Next up: ${next.id} — ${next.description}\n` : `\n  All features passing.\n`);
