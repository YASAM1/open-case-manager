// npm run seed — loads made-up sample data for Masai & Masai LLP.
// Every person, matter and detail below is invented. It wipes and reloads the data tables.
import { hashPassword } from "better-auth/crypto";
import { SOL_LABEL, suggestSol } from "../lib/sol";
import { db, schema } from "../db";
import { seedDemoActivity } from "./seed-activity";
import { seedDemoMarketing } from "./seed-marketing";
import { seedDemoPerformance } from "./seed-performance";
import type { CaseType, PersonRole, ReferralSource } from "../lib/domain";

const {
  task, account, auditLog, contact, keyDate, lead, matter, matterClient, matterNumberCounter, matterPerson, session, user, verification,
} = schema;

// Demo password comes from .env (never written in code or seed data — CLAUDE.md rule 2).
try { process.loadEnvFile(".env"); } catch { /* no .env file */ }
const SEED_PASSWORD = process.env.SEED_USER_PASSWORD ?? "";
if (SEED_PASSWORD.length < 12) {
  console.error("Set SEED_USER_PASSWORD in .env (at least 12 characters) before running npm run seed.");
  process.exit(1);
}

const id = () => crypto.randomUUID();

const staff = [
  { id: "u_masai", name: "Masai Brown", email: "admin@masaiandmasai.example", role: "admin", title: "Managing partner", initials: "MB", avatarColor: "#1E5B47", billableTargetHours: 120, aiLimitCents: 600_000 },
  { id: "u_renee", name: "Renée Castillo", email: "renee.castillo@masaiandmasai.example", role: "attorney", title: "Associate · Family", initials: "RC", avatarColor: "#8A4B2E", billableTargetHours: 140, aiLimitCents: 500_000 },
  { id: "u_jordan", name: "Jordan Mensah", email: "jordan.mensah@masaiandmasai.example", role: "attorney", title: "Associate · PI", initials: "JM", avatarColor: "#3E5F7A", billableTargetHours: 140, aiLimitCents: 500_000 },
  { id: "u_dev", name: "Dev Patel", email: "dev.patel@masaiandmasai.example", role: "paralegal", title: "Paralegal", initials: "DP", avatarColor: "#6F6E69", aiLimitCents: 200_000 },
] as const;

type Person = { first: string; last?: string; org?: string; email?: string; phone?: string };
type SeedMatter = {
  number: string;
  name: string;
  caseType: CaseType;
  stage: string;
  attorney: string;
  paralegal?: string;
  referral: ReferralSource;
  referredBy?: string;
  openedOn: string;
  incidentDate?: string;
  governmentDefendant?: boolean; // F125
  description: string;
  clients: Person[];
  people?: { person: string; role: PersonRole }[]; // keys into sharedPeople
  dates?: { label: string; date: string }[];
  tasks?: { title: string; owner: string; dueInDays: number }[]; // negative = overdue
  fee?: { contingencyPct: number; contingencySuitPct?: number }; // F127: PI contingency terms
  negotiations?: { kind: "demand" | "offer"; amountCents: number; date: string; party?: string; note?: string }[]; // F124
};

// People who appear on more than one matter (e.g. Jordan Pike, F017 / conflict checks).
const sharedPeople: Record<string, Person> = {
  pike: { first: "Jordan", last: "Pike", org: "Pike & Hale LLP", email: "jpike@pikehale.test", phone: "(555) 010-5530" },
  lakeside: { first: "Lakeside Logistics LLC", org: "Lakeside Logistics LLC" },
  ortiz: { first: "Dale", last: "Ortiz", org: "Harborline Insurance", email: "dortiz@harborline.test", phone: "(555) 010-7741" },
  metro: { first: "Metro Transit Authority", org: "Metro Transit Authority" },
  keystone: { first: "Keystone Freight Inc.", org: "Keystone Freight Inc." },
  coastline: { first: "Coastline Freight LLC", org: "Coastline Freight LLC" },
  summit: { first: "Summit Rideshare", org: "Summit Rideshare" },
  sunrise: { first: "Sunrise Foods Co.", org: "Sunrise Foods Co." },
  baoTran: { first: "Bao", last: "Tran", phone: "(555) 010-3390" },
  ngozi: { first: "Ngozi", last: "Okafor" },
  bennettEx: { first: "Carol", last: "Bennett" },
  whitfieldEx: { first: "Theodore", last: "Abernathy-Whitfield" },
  lindqvistEx: { first: "Erik", last: "Lindqvist" },
};

const matters: SeedMatter[] = [
  {
    number: "PI-26-035", name: "Okonkwo v. Lakeside Logistics", caseType: "pi", stage: "Demand",
    attorney: "u_jordan", paralegal: "u_dev", referral: "Past client", referredBy: "Amara Bello",
    openedOn: "2026-10-14", incidentDate: "2025-03-03",
    description: "Rear-end collision on I-5 northbound. Soft-tissue and shoulder injuries.",
    clients: [{ first: "Daniel", last: "Okonkwo", email: "daniel.okonkwo@example.com", phone: "(555) 014-2290" }],
    people: [{ person: "lakeside", role: "opposing_party" }, { person: "ortiz", role: "insurance_adjuster" }],
    dates: [{ label: "Statute of limitations", date: "2027-03-03" }, { label: "Demand response due", date: "2026-12-12" }],
    tasks: [
      { title: "Confirm medical bills total with client", owner: "u_dev", dueInDays: -2 },
      { title: "Send demand letter to adjuster", owner: "u_jordan", dueInDays: 3 },
    ],
  },
  {
    number: "PI-26-028", name: "Washington v. Metro Transit", caseType: "pi", stage: "Investigation",
    attorney: "u_jordan", paralegal: "u_dev", referral: "Google Ads",
    openedOn: "2026-09-30", incidentDate: "2026-05-27", governmentDefendant: true,
    description: "Bus braked hard; client fell and fractured her wrist.",
    clients: [{ first: "Keisha", last: "Washington", email: "keisha.w@example.com", phone: "(555) 010-6620" }],
    people: [{ person: "metro", role: "opposing_party" }],
    dates: [{ label: "Government claim notice", date: "2026-11-18" }, { label: "Records request due", date: "2026-12-02" }],
    tasks: [
      { title: "File government claim notice", owner: "u_jordan", dueInDays: -5 },
      { title: "Call client with status update", owner: "u_dev", dueInDays: -1 },
      { title: "Request bus camera footage", owner: "u_dev", dueInDays: 6 },
    ],
  },
  {
    number: "PI-26-019", name: "Morales v. Keystone Freight", caseType: "pi", stage: "Negotiation",
    attorney: "u_masai", referral: "Meta ad",
    openedOn: "2026-08-06", incidentDate: "2025-08-09",
    description: "Delivery truck ran a red light. Both spouses injured.",
    clients: [
      { first: "Diego", last: "Morales", email: "diego.morales@example.com", phone: "(555) 010-4402" },
      { first: "Elena", last: "Morales", email: "elena.morales@example.com", phone: "(555) 010-4403" },
    ],
    people: [{ person: "keystone", role: "opposing_party" }, { person: "pike", role: "opposing_counsel" }],
    dates: [{ label: "Mediation", date: "2026-12-04" }],
  },
  {
    number: "PI-26-033", name: "Rivera v. Coastline Freight", caseType: "pi", stage: "Treatment",
    attorney: "u_jordan", paralegal: "u_dev", referral: "Google search",
    openedOn: "2026-10-09", incidentDate: "2025-12-02",
    description: "Highway merge collision. Client in physical therapy.",
    clients: [{ first: "Ana", last: "Rivera", email: "ana.rivera@example.com", phone: "(555) 010-2231" }],
    people: [{ person: "coastline", role: "opposing_party" }],
    dates: [{ label: "Statute of limitations", date: "2027-12-02" }, { label: "MRI follow-up", date: "2026-12-09" }],
  },
  {
    number: "PI-26-049", name: "Delacroix v. Summit Rideshare", caseType: "pi", stage: "Negotiation",
    attorney: "u_jordan", paralegal: "u_dev", referral: "Instagram",
    openedOn: "2026-03-02", incidentDate: "2025-06-15",
    description: "Rideshare collision. Case costs to date: $1,850. Medical bills: $6,300.",
    clients: [{ first: "Marie", last: "Delacroix", email: "marie.delacroix@example.com", phone: "(555) 010-7712" }],
    people: [{ person: "summit", role: "opposing_party" }],
    fee: { contingencyPct: 33, contingencySuitPct: 40 },
    negotiations: [{ kind: "offer", amountCents: 4_000_000, date: "2026-11-23", party: "Summit Rideshare", note: "Reported in the client's email of Nov 23." }],
  },
  {
    number: "PI-26-041", name: "Abernathy v. Sunrise Foods", caseType: "pi", stage: "Intake",
    attorney: "u_jordan", referral: "Website intake",
    openedOn: "2026-11-20", incidentDate: "2026-10-30",
    description: "Slip and fall on a wet floor at a grocery store.",
    clients: [{ first: "Paul", last: "Abernathy", email: "paul.abernathy@example.com", phone: "(555) 010-8812" }],
    people: [{ person: "sunrise", role: "opposing_party" }],
    dates: [{ label: "Intake call", date: "2026-11-24" }],
  },
  {
    number: "FL-26-104", name: "In re Marriage of Tran", caseType: "family", stage: "Disclosures",
    attorney: "u_renee", paralegal: "u_dev", referral: "Attorney referral", referredBy: "Jordan Pike",
    openedOn: "2026-09-18",
    description: "Divorce with shared custody of one child. Flat fee plus hourly.",
    clients: [{ first: "Linh", last: "Tran", email: "linh.tran@example.com", phone: "(555) 010-3345" }],
    people: [{ person: "baoTran", role: "opposing_party" }, { person: "pike", role: "referring_attorney" }],
    dates: [{ label: "FL-150 due", date: "2026-11-30" }, { label: "Mediation", date: "2027-01-15" }],
    tasks: [
      { title: "Collect pay stubs for FL-150", owner: "u_dev", dueInDays: 2 },
      { title: "Draft parenting plan proposal", owner: "u_renee", dueInDays: 9 },
    ],
  },
  {
    number: "FL-26-110", name: "Bennett custody", caseType: "family", stage: "Consultation",
    attorney: "u_renee", referral: "Walk-in",
    openedOn: "2026-11-10",
    description: "Father seeking a custody schedule for two children.",
    clients: [{ first: "Harold", last: "Bennett", email: "harold.bennett@example.com", phone: "(555) 010-9172" }],
    people: [{ person: "bennettEx", role: "opposing_party" }],
    dates: [{ label: "Consultation", date: "2026-11-25" }],
  },
  {
    number: "FL-26-097", name: "Whitfield support hearing", caseType: "family", stage: "Hearing",
    attorney: "u_renee", referral: "Past client",
    openedOn: "2026-07-29",
    description: "Spousal and child support modification.",
    clients: [{ first: "Priya", last: "Abernathy-Whitfield", email: "priya.aw@example.com", phone: "(555) 010-9981" }],
    people: [{ person: "whitfieldEx", role: "opposing_party" }],
    dates: [{ label: "Hearing, Dept. 14", date: "2026-12-11" }],
  },
  {
    number: "FL-26-117", name: "In re Marriage of Okafor", caseType: "family", stage: "Petition Filed",
    attorney: "u_masai", referral: "Attorney referral", referredBy: "Dana Whitcomb",
    openedOn: "2026-11-02",
    description: "Divorce, two children. Petition filed Nov 12.",
    clients: [{ first: "Chidi", last: "Okafor", email: "chidi.okafor@example.com", phone: "(555) 010-8890" }],
    people: [{ person: "ngozi", role: "opposing_party" }],
    dates: [{ label: "Response due", date: "2026-12-03" }],
  },
  {
    number: "FL-26-112", name: "Lindqvist custody modification", caseType: "family", stage: "Retained",
    attorney: "u_renee", paralegal: "u_dev", referral: "Google search",
    openedOn: "2026-10-28",
    description: "Mother relocating; modifying the parenting plan.",
    clients: [{ first: "Astrid", last: "Lindqvist", email: "astrid.lindqvist@example.com", phone: "(555) 010-6604" }],
    people: [{ person: "lindqvistEx", role: "opposing_party" }],
    dates: [{ label: "Intake form due", date: "2026-11-27" }],
  },
];

const leads = [
  { firstName: "Mai", lastName: "Pham", email: "mai.pham@example.com", phone: "(555) 010-1180", caseType: "family", referralSource: "Instagram", status: "New", notes: "Asked about divorce timelines." },
  { firstName: "Grace", lastName: "Haskins", email: "grace.haskins@example.com", phone: "(555) 010-2207", caseType: "pi", referralSource: "Google Ads", status: "Contacted", notes: "Fall at Northgate Market." },
  { firstName: "Luis", lastName: "Delgado", email: "luis.delgado@example.com", phone: "(555) 010-3318", caseType: "pi", referralSource: "Website intake", status: "Qualified", notes: "Rideshare collision, has police report." },
  { firstName: "Marisol", lastName: "Reyes", email: "marisol.reyes@example.com", phone: "(555) 010-4429", caseType: "pi", referralSource: "Facebook", status: "New", notes: "Dog bite at a neighbor's home." },
  { firstName: "Owen", lastName: "Achterberg", email: "owen.a@example.com", phone: "(555) 010-6652", caseType: "pi", referralSource: "Past client", status: "Engaged", notes: "Signed fee agreement; open the matter after the conflict check." },
  { firstName: "Tomasz", lastName: "Kowalski", email: "tomasz.k@example.com", phone: "(555) 010-5541", caseType: "family", referralSource: "Walk-in", status: "Declined", notes: "Out of state; referred elsewhere." },
] as const;

async function seed() {
  const passwordHash = await hashPassword(SEED_PASSWORD); // same hashing Better Auth uses at sign-in

  db.transaction((tx) => {
    // Children first: foreign keys are enforced (db/index.ts).
    const { aiRun, appSetting, chatMessage, chat, invoiceLine, timeEntry, invoice, formRequest, stageChecklist, matterTemplate,
      adSpend, emailMessage, note, documentVersion, document, aiDraft, automationRun, negotiationEntry, conflictCheck, formSubmission, intakeForm } = schema;
    for (const t of [
      aiRun, appSetting, chatMessage, chat, invoiceLine, timeEntry, invoice,
      adSpend, emailMessage, note, documentVersion, document, aiDraft, automationRun, negotiationEntry, conflictCheck, formSubmission, formRequest, intakeForm,
      stageChecklist, matterTemplate,
      task, session, account, verification, auditLog, keyDate, matterPerson, matterClient, matter, lead, contact, matterNumberCounter, user,
    ]) {
      tx.delete(t).run();
    }

    tx.insert(user).values(staff.map((s) => ({ ...s, emailVerified: true }))).run();
    // Email + password sign-in accounts (Better Auth "credential" provider).
    tx.insert(account).values(staff.map((s) => ({ id: id(), accountId: s.id, providerId: "credential", userId: s.id, password: passwordHash }))).run();

    const sharedIds: Record<string, string> = {};
    for (const [key, p] of Object.entries(sharedPeople)) {
      sharedIds[key] = id();
      tx.insert(contact).values({ id: sharedIds[key], firstName: p.first, lastName: p.last ?? "", organization: p.org, email: p.email, phone: p.phone }).run();
    }

    // F094: origination credit. Masai brought in a few matters that associates now handle.
    const ORIGINATED_BY: Record<string, string> = { "PI-26-035": "u_masai", "PI-26-041": "u_masai", "FL-26-110": "u_masai" };
    const counters = new Map<string, number>();
    for (const m of matters) {
      const matterId = id();
      tx.insert(matter).values({
        id: matterId, number: m.number, name: m.name, caseType: m.caseType, stage: m.stage,
        attorneyId: m.attorney, paralegalId: m.paralegal, originatedById: ORIGINATED_BY[m.number] ?? m.attorney,
        referralSource: m.referral, referredBy: m.referredBy,
        description: m.description, openedOn: m.openedOn, incidentDate: m.incidentDate,
        // F125: a seeded "Statute of limitations" key date counts as attorney-confirmed; otherwise suggest one.
        governmentDefendant: !!m.governmentDefendant,
        ...(m.caseType !== "pi" ? {} : (() => {
          const confirmed = m.dates?.find((d) => d.label === SOL_LABEL)?.date;
          const suggested = suggestSol(m.incidentDate, !!m.governmentDefendant);
          return confirmed ? { solDate: confirmed, solStatus: "confirmed" as const, solConfirmedById: m.attorney, solConfirmedAt: new Date() }
            : suggested ? { solDate: suggested, solStatus: "suggested" as const } : {};
        })()),
        hourlyRateCents: m.caseType === "family" ? 32500 : null, // family = hourly $325; PI = contingency
        feeType: m.caseType === "family" ? ("hourly" as const) : ("contingency" as const), // F127
        contingencyPct: m.fee?.contingencyPct ?? null, contingencySuitPct: m.fee?.contingencySuitPct ?? null,
      }).run();
      for (const n of m.negotiations ?? []) {
        tx.insert(schema.negotiationEntry).values({ id: id(), matterId, kind: n.kind, amountCents: n.amountCents, date: n.date, party: n.party ?? null, note: n.note ?? null, createdById: m.attorney }).run();
      }

      m.clients.forEach((c, i) => {
        const contactId = id();
        tx.insert(contact).values({ id: contactId, firstName: c.first, lastName: c.last ?? "", email: c.email, phone: c.phone }).run();
        tx.insert(matterClient).values({ matterId, contactId, isPrimary: i === 0 }).run();
      });
      for (const p of m.people ?? []) {
        tx.insert(matterPerson).values({ id: id(), matterId, contactId: sharedIds[p.person], role: p.role }).run();
      }
      for (const t of m.tasks ?? []) {
        const due = new Date(); due.setDate(due.getDate() + t.dueInDays);
        tx.insert(task).values({ id: id(), matterId, title: t.title, ownerId: t.owner, dueDate: due.toLocaleDateString("en-CA") }).run();
      }
      for (const d of m.dates ?? []) {
        tx.insert(keyDate).values({ id: id(), matterId, label: d.label, date: d.date }).run();
      }

      const [prefix, yy, n] = m.number.split("-");
      const k = `${prefix}-${yy}`;
      counters.set(k, Math.max(counters.get(k) ?? 0, Number(n)));
    }
    for (const [k, last] of counters) {
      const [prefix, yy] = k.split("-");
      tx.insert(matterNumberCounter).values({ prefix, year: 2000 + Number(yy), last }).run();
    }

    tx.insert(lead).values(leads.map((l) => ({ id: id(), ...l }))).run();
  });

  console.log(await seedDemoActivity()); // F051: a mixed Activity timeline on PI-26-019
  console.log(seedDemoMarketing()); // F085/F109: 12 months of demo ad spend
  console.log(seedDemoPerformance()); // F093/F094: demo attorney time and invoices
  console.log(`Seeded ${staff.length} staff (sign-in password = SEED_USER_PASSWORD from .env), ${matters.length} matters and ${leads.length} leads.`);
}

seed();
