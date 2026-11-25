// Database schema (Drizzle ORM, SQLite at data/app.db).
import { sql } from "drizzle-orm";
import { index, integer, real, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const now = sql`(unixepoch() * 1000)`;
const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
};

// Staff. Column names follow Better Auth's `user` table so M2 sign-in can reuse it.
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  role: text("role", { enum: ["admin", "attorney", "paralegal"] }).notNull(),
  title: text("title").notNull(), // e.g. "Managing partner", "Associate · PI"
  initials: text("initials").notNull(),
  avatarColor: text("avatar_color").notNull().default("#6F6E69"), // colors from Paper v2
  billableTargetHours: integer("billable_target_hours"), // monthly target for attorneys (F093); admin-editable
  theme: text("theme", { enum: ["light", "dark"] }), // F096: remembered per user; null = light
  aiLimitCents: integer("ai_limit_cents"), // F111: personal monthly AI limit (admin-editable); limits add up to the firm cap
  ...timestamps,
});

// People: clients and related people. One person can be on many matters (F017).
export const contact = sqliteTable("contact", {
  id: text("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull().default(""),
  organization: text("organization"), // for companies, insurers, opposing firms
  email: text("email"),
  phone: text("phone"), // stored normalized: (555) 010-1234
  contactPreference: text("contact_preference", { enum: ["phone", "text", "email"] }), // best way to reach (F128)
  ...timestamps,
});

export const matter = sqliteTable(
  "matter",
  {
    id: text("id").primaryKey(),
    number: text("number").notNull().unique(), // PI-26-035; never edited or reused (F117)
    name: text("name").notNull(),
    caseType: text("case_type", { enum: ["pi", "family"] }).notNull(),
    stage: text("stage").notNull(),
    attorneyId: text("attorney_id").notNull().references(() => user.id),
    paralegalId: text("paralegal_id").references(() => user.id),
    originatedById: text("originated_by_id").references(() => user.id), // origination credit (F094); defaults to the attorney
    referralSource: text("referral_source"),
    referredBy: text("referred_by"),
    description: text("description"),
    openedOn: text("opened_on").notNull(), // YYYY-MM-DD
    incidentDate: text("incident_date"), // YYYY-MM-DD
    // Statute of limitations (F125): suggested from the incident date, then confirmed by an attorney.
    governmentDefendant: integer("government_defendant", { mode: "boolean" }).notNull().default(false),
    solDate: text("sol_date"), // YYYY-MM-DD
    solStatus: text("sol_status", { enum: ["suggested", "confirmed"] }),
    solConfirmedById: text("sol_confirmed_by_id"),
    solConfirmedAt: integer("sol_confirmed_at", { mode: "timestamp_ms" }),
    hourlyRateCents: integer("hourly_rate_cents"), // billing rate; admins + attorneys only (F021)
    // Fee arrangement (F127). Percentages are whole or decimal percents (33 = 33%); money in cents.
    feeType: text("fee_type", { enum: ["contingency", "hourly", "flat", "flat_hourly"] }),
    contingencyPct: real("contingency_pct"),
    contingencySuitPct: real("contingency_suit_pct"), // optional higher % once suit is filed (Litigation)
    flatFeeCents: integer("flat_fee_cents"),
    // Recorded when the matter moves to Closed (F123).
    outcome: text("outcome", { enum: ["settled", "verdict", "judgment", "dismissed", "withdrawn"] }),
    outcomeAmountCents: integer("outcome_amount_cents"),
    closedOn: text("closed_on"), // YYYY-MM-DD
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    archivedById: text("archived_by_id").references(() => user.id),
    legacyFileNo: text("legacy_file_no"), // "File #" from the old tracker when imported (F130); catches a second import
    ...timestamps,
  },
  (t) => [index("matter_archived_idx").on(t.archivedAt)],
);

// Clients on a matter: one primary, optionally an additional client (F119).
export const matterClient = sqliteTable(
  "matter_client",
  {
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    contactId: text("contact_id").notNull().references(() => contact.id),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.matterId, t.contactId] })],
);

// Related people with a role (F015–F017).
export const matterPerson = sqliteTable(
  "matter_person",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    contactId: text("contact_id").notNull().references(() => contact.id),
    role: text("role", {
      enum: ["opposing_party", "opposing_counsel", "witness", "referring_attorney", "insurance_adjuster", "other"],
    }).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("matter_person_unique").on(t.matterId, t.contactId, t.role)],
);

export const keyDate = sqliteTable("key_date", {
  id: text("id").primaryKey(),
  matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  date: text("date").notNull(), // YYYY-MM-DD
  ...timestamps,
});

export const lead = sqliteTable(
  "lead",
  {
    id: text("id").primaryKey(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull().default(""),
    additionalClientName: text("additional_client_name"), // a second client, e.g. a spouse (F072)
    contactPreference: text("contact_preference", { enum: ["phone", "text", "email"] }), // best way to reach (F128)
    email: text("email"),
    phone: text("phone"),
    caseType: text("case_type", { enum: ["pi", "family"] }).notNull(),
    referralSource: text("referral_source"),
    referredBy: text("referred_by"),
    status: text("status", { enum: ["New", "Contacted", "Qualified", "Engaged", "Declined"] }).notNull().default("New"),
    channel: text("channel", { enum: ["manual", "web_form"] }).notNull().default("manual"), // how the lead reached us (F066)
    notes: text("notes"),
    convertedMatterId: text("converted_matter_id"), // set when the lead becomes a matter (F037)
    legacyFileNo: text("legacy_file_no"), // "File #" from the old tracker when imported (F130)
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    archivedById: text("archived_by_id").references(() => user.id),
    ...timestamps,
  },
  (t) => [index("lead_archived_idx").on(t.archivedAt)],
);

// Tasks on a matter (F027 overdue counts, F028 automation checklists; full task UI in M4).
export const task = sqliteTable(
  "task",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    ownerId: text("owner_id").references(() => user.id),
    dueDate: text("due_date"), // YYYY-MM-DD
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    completedById: text("completed_by_id").references(() => user.id), // who ticked it (F040)
    source: text("source", { enum: ["manual", "automation", "template"] }).notNull().default("manual"), // template = matter template (F073)
    automationRunId: text("automation_run_id"),
    ...timestamps,
  },
  (t) => [index("task_matter_idx").on(t.matterId), index("task_due_idx").on(t.dueDate)],
);

// One row each time a stage automation runs (F028; shown in Activity by F029).
export const automationRun = sqliteTable(
  "automation_run",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    stage: text("stage").notNull(),
    name: text("name").notNull(), // e.g. "Demand checklist"
    trigger: text("trigger").notNull(), // e.g. "Moved to Demand on the board by Masai B."
    tasksCreated: integer("tasks_created").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [index("automation_run_matter_idx").on(t.matterId)],
);

// Intake forms built in /forms (F062). Fields are JSON (see lib/forms.ts).
export const intakeForm = sqliteTable("intake_form", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  intro: text("intro"),
  fields: text("fields").notNull(), // JSON FormField[]
  publicToken: text("public_token").unique(), // unguessable token for /f/<token> (F064)
  caseType: text("case_type", { enum: ["pi", "family"] }).notNull().default("pi"), // leads it creates (F066)
  createdById: text("created_by_id").notNull().references(() => user.id),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  ...timestamps,
});

// Answers from a public intake form (F066). Files are stored in uploads/ and never served without auth.
export const formSubmission = sqliteTable(
  "form_submission",
  {
    id: text("id").primaryKey(),
    formId: text("form_id").notNull().references(() => intakeForm.id),
    leadId: text("lead_id").references(() => lead.id, { onDelete: "set null" }),
    matterId: text("matter_id").references(() => matter.id, { onDelete: "set null" }), // F067: submitted for a matter
    requestId: text("request_id"), // F067+: which form request it answered
    answers: text("answers").notNull(), // JSON [{fieldId, label, type, value}]
    files: text("files").notNull().default("[]"), // JSON [{fieldId, name, stored, size, type}]
    ipHash: text("ip_hash"), // salted hash for rate limiting (F071); never the raw IP
    // F116: AI read-out of untrusted text (summary + whether it tries to instruct an AI). Display only; never acted on.
    aiSummary: text("ai_summary"),
    aiFlagged: integer("ai_flagged", { mode: "boolean" }),
    aiFlagNote: text("ai_flag_note"),
    aiAnalyzedAt: integer("ai_analyzed_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (t) => [index("form_submission_lead_idx").on(t.leadId), index("form_submission_ip_idx").on(t.ipHash, t.createdAt)],
);

// Form requests (F067-F070): one form sent to one lead or matter through its own unguessable link (/r/<token>).
// Staff copy the link themselves: no email or SMS is ever sent. Status: sent → opened → started → completed.
export const formRequest = sqliteTable(
  "form_request",
  {
    id: text("id").primaryKey(),
    formId: text("form_id").notNull().references(() => intakeForm.id),
    token: text("token").notNull().unique(),
    leadId: text("lead_id").references(() => lead.id, { onDelete: "cascade" }),
    matterId: text("matter_id").references(() => matter.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["sent", "opened", "started", "completed"] }).notNull().default("sent"),
    createdById: text("created_by_id").notNull().references(() => user.id),
    openedAt: integer("opened_at", { mode: "timestamp_ms" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    draft: text("draft"), // JSON {fieldId: value} autosaved while the client types (F069)
    submissionId: text("submission_id"),
    ...timestamps,
  },
  (t) => [index("form_request_lead_idx").on(t.leadId), index("form_request_matter_idx").on(t.matterId), index("form_request_status_idx").on(t.status)],
);

// Personal Injury demand and offer history (F124).
export const negotiationEntry = sqliteTable(
  "negotiation_entry",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["demand", "offer"] }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    party: text("party"), // who it went to (demand) or came from (offer)
    note: text("note"),
    createdById: text("created_by_id").notNull().references(() => user.id),
    ...timestamps,
  },
  (t) => [index("negotiation_matter_idx").on(t.matterId)],
);

// One shared, admin-editable list of referral sources (F122). Archived, never deleted.
export const referralSource = sqliteTable("referral_source", {
  id: text("id").primaryKey(),
  label: text("label").notNull().unique(),
  position: integer("position").notNull(),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  ...timestamps,
});

// Recorded conflict checks (F034–F036). No matter opens without one.
export const conflictCheck = sqliteTable(
  "conflict_check",
  {
    id: text("id").primaryKey(),
    leadId: text("lead_id").references(() => lead.id, { onDelete: "set null" }), // when run to convert a lead
    matterId: text("matter_id").references(() => matter.id, { onDelete: "set null" }), // the matter it opened
    names: text("names").notNull(), // JSON string[] — names searched
    hitCount: integer("hit_count").notNull(),
    hits: text("hits").notNull(), // JSON [{name, role, record}] — what was found at the time
    decision: text("decision", { enum: ["cleared", "potential"] }).notNull(),
    note: text("note"),
    runById: text("run_by_id").notNull().references(() => user.id),
    approvedById: text("approved_by_id").references(() => user.id),
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    approvalNote: text("approval_note"),
    ...timestamps,
  },
  (t) => [index("conflict_check_lead_idx").on(t.leadId), index("conflict_check_matter_idx").on(t.matterId)],
);

// AI drafts from stage AI steps (F030). Always a draft until a human approves it (F031).
export const aiDraft = sqliteTable(
  "ai_draft",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // e.g. "demand_outline"
    title: text("title").notNull(), // e.g. "Draft demand letter outline"
    status: text("status", { enum: ["drafting", "needs_review", "approved", "rejected", "skipped", "failed"] }).notNull(),
    inputs: text("inputs").notNull(), // JSON string[] — what the step read
    content: text("content"), // JSON {sections:[{heading,detail}], checks:[string]}
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    error: text("error"),
    reviewedById: text("reviewed_by_id").references(() => user.id),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    reviewNote: text("review_note"),
    // Demand letter edited in the app's word-processor editor (TipTap JSON, sanitized on save). When set, the
    // letter page and every download (PDF, Word, Markdown) use it instead of the generated letter.
    letterDoc: text("letter_doc"),
    letterEditedById: text("letter_edited_by_id").references(() => user.id),
    letterEditedAt: integer("letter_edited_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (t) => [index("ai_draft_status_idx").on(t.status), index("ai_draft_matter_idx").on(t.matterId)],
);

// Notes on a matter (F046). Shown on the matter's Activity timeline.
export const note = sqliteTable(
  "note",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    authorId: text("author_id").notNull().references(() => user.id),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("note_matter_idx").on(t.matterId)],
);

// Documents on a matter (F047). The file bytes live in uploads/documents/ (git-ignored, never served without
// sign-in); each upload is a version row so later versions can be added without losing earlier ones.
export const document = sqliteTable(
  "document",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    createdById: text("created_by_id").notNull().references(() => user.id),
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }), // set with its matter (F050): read-only, still downloadable
    ...timestamps,
  },
  (t) => [index("document_matter_idx").on(t.matterId)],
);

export const documentVersion = sqliteTable(
  "document_version",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").notNull().references(() => document.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storedPath: text("stored_path").notNull(), // relative to uploads/
    uploadedById: text("uploaded_by_id").notNull().references(() => user.id),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [index("document_version_doc_idx").on(t.documentId)],
);

// Emails on a matter's timeline (F051). Filled by Gmail sync (F053), sending from a matter (F054) and
// logging by hand when Gmail isn't connected (F055). Email text is data, never instructions (F116).
export const emailMessage = sqliteTable(
  "email_message",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").references(() => matter.id, { onDelete: "cascade" }),
    direction: text("direction", { enum: ["inbound", "outbound"] }).notNull(),
    fromAddress: text("from_address").notNull(),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
    source: text("source", { enum: ["gmail", "manual"] }).notNull(),
    gmailMessageId: text("gmail_message_id").unique(),
    createdById: text("created_by_id").references(() => user.id), // who sent or logged it (null for synced mail)
    // F116: AI read-out of untrusted text (summary + whether it tries to instruct an AI). Display only; never acted on.
    aiSummary: text("ai_summary"),
    aiFlagged: integer("ai_flagged", { mode: "boolean" }),
    aiFlagNote: text("ai_flag_note"),
    aiAnalyzedAt: integer("ai_analyzed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [index("email_message_matter_idx").on(t.matterId)],
);

// Invoices (F059-F061): a draft is prepared from unbilled time, sent by a person (F060), marked paid by hand (F061).
export const invoice = sqliteTable(
  "invoice",
  {
    id: text("id").primaryKey(),
    number: text("number").notNull().unique(), // INV-2026-0001
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["draft", "sent", "paid"] }).notNull(),
    issuedOn: text("issued_on").notNull(), // YYYY-MM-DD
    dueOn: text("due_on").notNull(),
    totalCents: integer("total_cents").notNull(),
    createdById: text("created_by_id").notNull().references(() => user.id),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }),
    sentTo: text("sent_to"),
    sentById: text("sent_by_id").references(() => user.id),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
    paidById: text("paid_by_id").references(() => user.id),
    ...timestamps,
  },
  (t) => [index("invoice_matter_idx").on(t.matterId), index("invoice_status_idx").on(t.status)],
);

// Line items, copied from time entries when the invoice is prepared (later edits to time don't change the invoice).
export const invoiceLine = sqliteTable(
  "invoice_line",
  {
    id: text("id").primaryKey(),
    invoiceId: text("invoice_id").notNull().references(() => invoice.id, { onDelete: "cascade" }),
    timeEntryId: text("time_entry_id"),
    date: text("date").notNull(),
    timekeeper: text("timekeeper").notNull(),
    description: text("description").notNull(),
    tenths: integer("tenths").notNull(),
    rateCents: integer("rate_cents").notNull(),
    amountCents: integer("amount_cents").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [index("invoice_line_invoice_idx").on(t.invoiceId)],
);

// Time on a matter (F056 timer, F057 manual). Hours are stored in tenths (1 = 0.1 h). A running timer is a row
// with source "timer", startedAt set and endedAt null (one per person).
export const timeEntry = sqliteTable(
  "time_entry",
  {
    id: text("id").primaryKey(),
    matterId: text("matter_id").notNull().references(() => matter.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id),
    date: text("date").notNull(), // YYYY-MM-DD
    tenths: integer("tenths").notNull().default(0),
    description: text("description").notNull().default(""),
    billable: integer("billable", { mode: "boolean" }).notNull().default(true),
    source: text("source", { enum: ["timer", "manual"] }).notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    invoiceId: text("invoice_id").references(() => invoice.id, { onDelete: "set null" }), // on an invoice (F059)
    ...timestamps,
  },
  (t) => [index("time_entry_matter_idx").on(t.matterId), index("time_entry_user_idx").on(t.userId)],
);

// Matter templates (F073): default tasks and key dates for every new matter of a case type. Editable in Settings.
export const matterTemplate = sqliteTable("matter_template", {
  caseType: text("case_type", { enum: ["pi", "family"] }).primaryKey(),
  tasks: text("tasks").notNull(), // JSON [{title, dueInDays, owner: "attorney" | "paralegal"}]
  keyDates: text("key_dates").notNull(), // JSON [{label, daysAfterOpening}]
  updatedById: text("updated_by_id").references(() => user.id),
  ...timestamps,
});

// Stage checklists (F074): tasks created when a matter enters a stage. Editable in Settings → Workflows.
export const stageChecklist = sqliteTable(
  "stage_checklist",
  {
    caseType: text("case_type", { enum: ["pi", "family"] }).notNull(),
    stage: text("stage").notNull(),
    items: text("items").notNull(), // JSON [{title, dueInDays, owner}]
    updatedById: text("updated_by_id").references(() => user.id),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.caseType, t.stage] })],
);

// Home chat (F081-F084). Each user's chats; assistant messages carry a work log, sources and an optional AI draft.
export const chat = sqliteTable(
  "chat",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    matterId: text("matter_id").references(() => matter.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("chat_user_idx").on(t.userId, t.updatedAt)],
);

export const chatMessage = sqliteTable(
  "chat_message",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id").notNull().references(() => chat.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    log: text("log"), // JSON {durationMs, steps: string[]} — the visible work log
    sources: text("sources"), // JSON [{label, href}]
    draftId: text("draft_id").references(() => aiDraft.id, { onDelete: "set null" }),
    nextActions: text("next_actions"), // JSON string[]
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [index("chat_message_chat_idx").on(t.chatId, t.createdAt)],
);

// Ad spend per channel per month (F085/F089/F090). Channel = a referral source label.
export const adSpend = sqliteTable(
  "ad_spend",
  {
    id: text("id").primaryKey(),
    month: text("month").notNull(), // YYYY-MM
    channel: text("channel").notNull(),
    amountCents: integer("amount_cents").notNull(),
    source: text("source", { enum: ["manual", "csv"] }).notNull().default("manual"),
    createdById: text("created_by_id").references(() => user.id),
    ...timestamps,
  },
  (t) => [uniqueIndex("ad_spend_month_channel_idx").on(t.month, t.channel)],
);

// Next matter number per prefix and year (F117). Numbers only ever go up.
// One row per AI model call (F095): what ran, for which matter, by whom (null = automation), tokens and cost.
// Cost is in micro-dollars (1 = $0.000001) so a $0.003 search isn't rounded away.
export const aiRun = sqliteTable(
  "ai_run",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // demand_outline, client_update, question, search, email_readout, form_readout, suggestions
    action: text("action").notNull(), // label shown in the log, e.g. "Demand outline"
    matterId: text("matter_id").references(() => matter.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id),
    draftId: text("draft_id").references(() => aiDraft.id, { onDelete: "set null" }),
    outcome: text("outcome"), // for runs without a draft: Answered, Shown, Read, Flagged, Failed
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costMicros: integer("cost_micros").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (t) => [index("ai_run_created_idx").on(t.createdAt)],
);

// Firm-wide settings an admin can change (F095: the monthly AI cap). Values are strings; see lib/settings.ts.
export const appSetting = sqliteTable("app_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedById: text("updated_by_id").references(() => user.id),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
});

export const matterNumberCounter = sqliteTable(
  "matter_number_counter",
  {
    prefix: text("prefix").notNull(),
    year: integer("year").notNull(),
    last: integer("last").notNull(),
  },
  (t) => [primaryKey({ columns: [t.prefix, t.year] })],
);

// Audit trail for create / update / delete / archive / restore / download / send.
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at", { mode: "timestamp_ms" }).notNull().default(now),
    userId: text("user_id").references(() => user.id),
    userName: text("user_name").notNull(),
    action: text("action").notNull(), // create | update | archive | restore | delete | ...
    entityType: text("entity_type").notNull(), // matter | lead | contact | matter_person
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
  },
  (t) => [index("audit_entity_idx").on(t.entityType, t.entityId)],
);

// ---- Better Auth (sign-in) tables — column keys follow Better Auth's defaults (F018/F019). ----
export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
  scope: text("scope"),
  password: text("password"), // hashed by Better Auth; never plain text
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
});
