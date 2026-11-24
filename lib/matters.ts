import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";
import { CLOSED_STAGE, isStatuteDate } from "@/lib/domain";
import type { CaseType } from "@/lib/domain";
import { solBadge, type SolBadge } from "@/lib/sol";

const { matter, matterClient, contact, user } = schema;

export function personName(c: { firstName: string; lastName: string | null }) {
  return [c.firstName, c.lastName].filter(Boolean).join(" ");
}

export type MatterRow = {
  id: string;
  number: string;
  name: string;
  caseType: CaseType;
  stage: string;
  openedOn: string;
  referralSource: string | null;
  client: string;
  clientPhone: string | null;
  extraClients: number;
  attorney: { name: string; initials: string; color: string };
  sol: SolBadge | null; // F125
  nextDeadline: { date: string; label: string } | null;
  overdueTasks: number; // open tasks past their due date (F027)
};

export const SORT_KEYS = ["matter", "stage", "attorney", "opened", "deadline"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

// Open (not archived) matters for the Matters list, sorted (F121). Default: opened, newest first.
export function listOpenMatters(sort: SortKey = "opened", dir: SortDir = "desc"): MatterRow[] {
  const rows = db
    .select({
      id: matter.id, number: matter.number, name: matter.name, caseType: matter.caseType, stage: matter.stage,
      openedOn: matter.openedOn, referralSource: matter.referralSource,
      incidentDate: matter.incidentDate, solDate: matter.solDate, solStatus: matter.solStatus,
      attorneyName: user.name, attorneyInitials: user.initials, attorneyColor: user.avatarColor,
    })
    .from(matter)
    .innerJoin(user, eq(user.id, matter.attorneyId))
    .where(isNull(matter.archivedAt))
    .all();

  const ids = rows.map((r) => r.id);
  const clients = ids.length
    ? db
        .select({ matterId: matterClient.matterId, isPrimary: matterClient.isPrimary, firstName: contact.firstName, lastName: contact.lastName, phone: contact.phone })
        .from(matterClient)
        .innerJoin(contact, eq(contact.id, matterClient.contactId))
        .where(and(inArray(matterClient.matterId, ids)))
        .all()
    : [];

  const today = new Date().toLocaleDateString("en-CA");
  const dates = ids.length
    ? db.select({ matterId: schema.keyDate.matterId, date: schema.keyDate.date, label: schema.keyDate.label })
        .from(schema.keyDate).where(inArray(schema.keyDate.matterId, ids)).all()
    : [];

  const openTasks = ids.length
    ? db.select({ matterId: schema.task.matterId, dueDate: schema.task.dueDate, completedAt: schema.task.completedAt, title: schema.task.title })
        .from(schema.task).where(inArray(schema.task.matterId, ids)).all()
        .filter((t) => !t.completedAt && t.dueDate !== null)
    : [];
  const overdue = openTasks.filter((t) => t.dueDate! < today);

  const mapped = rows.map((r) => {
    // A closed matter no longer tracks its statute of limitations (F123).
    // F126: soonest open task (overdue included) or upcoming key date, with its label.
    const next = [
      ...dates.filter((d) => d.matterId === r.id && d.date >= today && !(r.stage === CLOSED_STAGE && isStatuteDate(d.label))).map((d) => ({ date: d.date, label: d.label })),
      ...openTasks.filter((t) => t.matterId === r.id).map((t) => ({ date: t.dueDate!, label: t.title })),
    ].sort((a, b) => a.date.localeCompare(b.date))[0];
    const mine = clients.filter((c) => c.matterId === r.id).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
    return {
      id: r.id, number: r.number, name: r.name, caseType: r.caseType, stage: r.stage, openedOn: r.openedOn,
      referralSource: r.referralSource,
      client: mine[0] ? personName(mine[0]) : "—",
      clientPhone: mine[0]?.phone ?? null,
      extraClients: Math.max(0, mine.length - 1),
      attorney: { name: r.attorneyName, initials: r.attorneyInitials, color: r.attorneyColor },
      sol: solBadge(r, today),
      nextDeadline: next ? { date: next.date, label: next.label } : null,
      overdueTasks: overdue.filter((t) => t.matterId === r.id).length,
    };
  });

  const text = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });
  const value: Record<SortKey, (r: MatterRow) => string | null> = {
    matter: (r) => r.name,
    stage: (r) => r.stage,
    attorney: (r) => r.attorney.name,
    opened: (r) => r.openedOn,
    deadline: (r) => r.nextDeadline?.date ?? null,
  };
  const get = value[sort];
  return mapped.sort((a, b) => {
    const x = get(a), y = get(b);
    if (x === null && y === null) return text(a.name, b.name);
    if (x === null) return 1; // rows without a value always go last
    if (y === null) return -1;
    const c = text(x, y) || text(a.name, b.name);
    return dir === "asc" ? c : -c;
  });
}

export function getMatter(matterId: string) {
  return db.select().from(matter).where(eq(matter.id, matterId)).get();
}

export function getMatterClients(matterId: string) {
  return db
    .select({ id: contact.id, firstName: contact.firstName, lastName: contact.lastName, email: contact.email, phone: contact.phone, contactPreference: contact.contactPreference, isPrimary: matterClient.isPrimary })
    .from(matterClient)
    .innerJoin(contact, eq(contact.id, matterClient.contactId))
    .where(eq(matterClient.matterId, matterId))
    .all()
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
}

export function getMatterDetail(matterId: string) {
  const m = getMatter(matterId);
  if (!m) return null;
  const staff = (uid: string | null) =>
    uid ? db.select({ id: user.id, name: user.name, title: user.title, initials: user.initials, color: user.avatarColor }).from(user).where(eq(user.id, uid)).get() ?? null : null;
  const keyDates = db.select().from(schema.keyDate).where(eq(schema.keyDate.matterId, matterId)).all().sort((a, b) => a.date.localeCompare(b.date));
  return { matter: m, clients: getMatterClients(matterId), attorney: staff(m.attorneyId), paralegal: staff(m.paralegalId), keyDates };
}

export function getMatterPeople(matterId: string) {
  return db
    .select({
      linkId: schema.matterPerson.id, role: schema.matterPerson.role,
      contactId: contact.id, firstName: contact.firstName, lastName: contact.lastName,
      organization: contact.organization, email: contact.email, phone: contact.phone,
    })
    .from(schema.matterPerson)
    .innerJoin(contact, eq(contact.id, schema.matterPerson.contactId))
    .where(eq(schema.matterPerson.matterId, matterId))
    .orderBy(asc(schema.matterPerson.createdAt))
    .all();
}

// Everyone on file who can be linked to a matter, for the "Someone already on file" picker.
export function listPeopleOnFile() {
  return db
    .select({ id: contact.id, firstName: contact.firstName, lastName: contact.lastName, organization: contact.organization })
    .from(contact)
    .orderBy(asc(contact.firstName), asc(contact.lastName))
    .all()
    .map((c) => {
      const n = personName(c);
      return { id: c.id, label: c.organization && c.organization !== n ? `${n} · ${c.organization}` : n };
    });
}

const norm = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase();

// An open matter with the same client (any client on it) and the same opposing party (F118).
export function findDuplicateMatter(clientName: string, opposingParty: string) {
  const client = norm(clientName);
  const opp = norm(opposingParty);
  if (!client || !opp) return null;
  const open = db.select({ id: matter.id, number: matter.number, name: matter.name }).from(matter).where(isNull(matter.archivedAt)).all();
  for (const m of open) {
    const clients = getMatterClients(m.id).map((c) => norm(personName(c)));
    if (!clients.includes(client)) continue;
    const opps = getMatterPeople(m.id)
      .filter((p) => p.role === "opposing_party")
      .flatMap((p) => [norm(personName(p)), norm(p.organization)]);
    if (opps.includes(opp)) return m;
  }
  return null;
}

// Board cards for one case type (F025): open matters with client, attorney and stage.
export function listBoardMatters(caseType: CaseType) {
  return listOpenMatters("matter", "asc").filter((m) => m.caseType === caseType);
}

// Open tasks on a matter, soonest due first (F028; completing tasks is M4).
export function getMatterTasks(matterId: string) {
  return db
    .select({
      id: schema.task.id, title: schema.task.title, dueDate: schema.task.dueDate, source: schema.task.source,
      completedAt: schema.task.completedAt, ownerName: user.name, ownerInitials: user.initials, ownerColor: user.avatarColor,
    })
    .from(schema.task)
    .leftJoin(user, eq(user.id, schema.task.ownerId))
    .where(and(eq(schema.task.matterId, matterId), isNull(schema.task.completedAt)))
    .all()
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}

// Completed tasks with who completed them, newest first (F040).
export function getCompletedTasks(matterId: string) {
  const owner = alias(schema.user, "owner");
  const doneBy = alias(schema.user, "done_by");
  return db
    .select({ id: schema.task.id, title: schema.task.title, completedAt: schema.task.completedAt, ownerName: owner.name, doneByName: doneBy.name })
    .from(schema.task)
    .leftJoin(owner, eq(owner.id, schema.task.ownerId))
    .leftJoin(doneBy, eq(doneBy.id, schema.task.completedById))
    .where(and(eq(schema.task.matterId, matterId), isNotNull(schema.task.completedAt)))
    .orderBy(desc(schema.task.completedAt))
    .all();
}
