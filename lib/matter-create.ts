import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays } from "@/lib/checklists";
import { getTemplate } from "@/lib/templates";
import { runStageAutomation } from "@/lib/automations";
import type { CurrentUser } from "@/lib/current-user";
import { STAGES, type CaseType } from "@/lib/domain";
import { nextMatterNumber } from "@/lib/matter-number";
import { suggestSol } from "@/lib/sol";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const id = () => crypto.randomUUID();
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export type NewMatter = {
  name: string;
  caseType: CaseType;
  attorneyId: string;
  description?: string | null;
  referralSource?: string | null;
  referredBy?: string | null;
  client: { firstName: string; lastName: string; phone?: string | null; email?: string | null; contactPreference?: "phone" | "text" | "email" | null };
  additionalClient?: { firstName: string; lastName: string } | null;
  opposingParty?: string | null;
  incidentDate?: string | null;
  governmentDefendant?: boolean;
  conflictCheckId: string;
  trigger: string; // shown on the first-stage automation run
};

// One way to open a matter (new-matter form and lead conversion): first stage, number, client,
// links the conflict check that cleared it, runs the first-stage checklist.
export function insertMatter(tx: Tx, me: CurrentUser, m: NewMatter) {
  const matterId = id();
  const number = nextMatterNumber(tx, m.caseType);
  const stage = STAGES[m.caseType][0];
  tx.insert(schema.matter).values({
    id: matterId, number, name: m.name, caseType: m.caseType, stage, attorneyId: m.attorneyId, originatedById: m.attorneyId, openedOn: today(),
    description: m.description || null, referralSource: m.referralSource || null, referredBy: m.referredBy || null,
    incidentDate: m.incidentDate || null, governmentDefendant: !!m.governmentDefendant,
    feeType: m.caseType === "pi" ? "contingency" : null, // F127: PI starts as contingency (percentage set on Edit matter)
    // F125: PI matters get a suggested SOL date that an attorney must confirm.
    ...(m.caseType === "pi" && suggestSol(m.incidentDate, !!m.governmentDefendant)
      ? { solDate: suggestSol(m.incidentDate, !!m.governmentDefendant), solStatus: "suggested" as const } : {}),
  }).run();

  const clientId = id();
  tx.insert(schema.contact).values({ id: clientId, firstName: m.client.firstName, lastName: m.client.lastName, phone: m.client.phone || null, email: m.client.email || null, contactPreference: m.client.contactPreference ?? null }).run();
  tx.insert(schema.matterClient).values({ matterId, contactId: clientId, isPrimary: true }).run();
  if (m.additionalClient) {
    const secondId = id();
    tx.insert(schema.contact).values({ id: secondId, ...m.additionalClient }).run();
    tx.insert(schema.matterClient).values({ matterId, contactId: secondId, isPrimary: false }).run();
  }
  if (m.opposingParty) {
    const oppId = id();
    tx.insert(schema.contact).values({ id: oppId, firstName: m.opposingParty, lastName: "" }).run();
    tx.insert(schema.matterPerson).values({ id: id(), matterId, contactId: oppId, role: "opposing_party" }).run();
  }
  tx.update(schema.conflictCheck).set({ matterId, updatedAt: new Date() }).where(eq(schema.conflictCheck.id, m.conflictCheckId)).run();
  // F073: the case type's matter template adds its default tasks and key dates.
  const tpl = getTemplate(m.caseType);
  for (const t of tpl.tasks) {
    tx.insert(schema.task).values({ id: id(), matterId, title: t.title, ownerId: m.attorneyId, dueDate: addDays(t.dueInDays), source: "template" }).run();
  }
  for (const k of tpl.keyDates) tx.insert(schema.keyDate).values({ id: id(), matterId, label: k.label, date: addDays(k.daysAfterOpening) }).run();
  runStageAutomation(tx, { id: matterId, caseType: m.caseType, attorneyId: m.attorneyId, paralegalId: null }, stage, m.trigger);
  return { matterId, number, stage };
}
