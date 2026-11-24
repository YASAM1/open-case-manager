// One-off (F125): fill statute-of-limitations fields on existing PI matters.
// A "Statute of limitations" key date counts as confirmed; otherwise suggest from the incident date.
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "../db";
import { SOL_LABEL, suggestSol } from "../lib/sol";

const gov = new Set(["Washington v. Metro Transit"]); // seeded government defendant
const matters = db.select().from(schema.matter).where(and(eq(schema.matter.caseType, "pi"), isNull(schema.matter.solStatus))).all();
for (const m of matters) {
  const g = m.governmentDefendant || gov.has(m.name);
  const key = db.select().from(schema.keyDate).where(and(eq(schema.keyDate.matterId, m.id), eq(schema.keyDate.label, SOL_LABEL))).get();
  const suggested = suggestSol(m.incidentDate, g);
  const set = key
    ? { governmentDefendant: g, solDate: key.date, solStatus: "confirmed" as const, solConfirmedById: m.attorneyId, solConfirmedAt: new Date() }
    : suggested ? { governmentDefendant: g, solDate: suggested, solStatus: "suggested" as const } : { governmentDefendant: g };
  db.update(schema.matter).set(set).where(eq(schema.matter.id, m.id)).run();
  console.log(m.number, m.name, "→", "solStatus" in set ? `${set.solStatus} ${set.solDate}` : "no incident date");
}
