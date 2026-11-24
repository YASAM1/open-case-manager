# Open Case Manager: spec from the legacy intake tracker

Source system: "CASE TRACKER v2 (FINAL) (2)", the firm's old intake tracker, served at
`http://localhost:4000`. All people and matters in it are made up (sample data for Masai & Masai LLP).

This spec says what the old tracker does, what it gets wrong, and what Open Case Manager must
do instead. The target screens come from the Paper file "Masai & Masai LLP — CMS", page
"Rehearsal scratch".

## How this was investigated (evidence key)

| Tag | What it is |
|---|---|
| **REA-1** | REA `capture_browser_scenario`, passive page load. Evidence `ev_126e15883d8236d8fc5d661e01286dcf7e9761ab40b0e5bf5eb425610b8f9c95`. Result: 3 network transactions, all `200`: 1 document (`/`), 2 scripts (`data.js`, `app.js`). No API, no XHR/fetch, no storage. |
| **REA-2** | REA `capture_browser_scenario`, driven 14-step scenario (add a row, search, reload). Evidence `ev_126c9f56fbc65d6a9b82817babc4e9903fdb2c31e56bd9efe71b5c12e9191cfe`. All 14 steps `completed`. 6 network transactions in total (2 page loads × 3 files). **None were made by the Add click.** Step names are quoted below. |
| `index.html:N` | Line in `http://localhost:4000/index.html` |
| `app.js:N` | Line in `http://localhost:4000/app.js` (79 lines) |
| `data.js:N` | Line in `http://localhost:4000/data.js` (the 10 sample rows, lines 4–13) |

What the old system is: a single static HTML page. It renders an in-memory JavaScript array
(`window.TRACKER_ROWS`, `data.js:3`) as a table and lets you append rows in the browser
(REA-1). There is no server, database, login, edit, delete, archive or audit trail.

---

## 1. Fields it collects

One flat record per row (`app.js:73-75` shows the shape written by "Add").

| Legacy key | Column label | Input | How it's used | Evidence | New-system field |
|---|---|---|---|---|---|
| `no` | File # | none, auto | `max(no) + 1`, starting from 1000 | `app.js:72-73`; REA-2 `new-row-gets-file-1010` | Matter number, auto-assigned (Paper shows `PI-26-035` format) |
| `opened` | Opened | free text, "any format" | Parsed for Days Open; unparsable values give a blank | `index.html:41`, `app.js:7-16`; REA-2 `fill-opened-free-text` ("yesterday" accepted) | Opened date (real date type) |
| `client_opp` | Client + Opp Party | one text box, "Client v. Opp" | Split on ` v. ` / ` v ` / ` / ` into two columns | `index.html:42`, `app.js:42-45` | Client (contact) **and** opposing party (related person) as separate records |
| `type` | Type | free text, "PI - auto / Family-..." | Regex picks PI vs FAMILY | `index.html:43`, `app.js:28` | Practice area (Family Law / Personal Injury) + matter type |
| `stage` | Status | free text | Keyword-bucketed for row color; defaults to `Intake` | `index.html:44`, `app.js:20-27, 74`; REA-2 `new-row-defaults-status-intake` | Stage (fixed list per practice area) |
| `atty` | Atty | free text, 4 chars (initials) | Blank shows `??` | `index.html:45`, `app.js:58`; REA-2 `new-row-atty-shows-qq` | Lead attorney (a user) |
| `phone` | Phone | free text | Display only | `index.html:46` | Client phone |
| `incident` | Incident Dt | free text | Drives the SOL warning | `index.html:47`, `app.js:34` | Incident date (key date) |
| (computed) | Days Open | none | today − opened | `app.js:59` | Matter age (derived) |
| (computed) | SOL ⚠ | none | PI only; see §3 | `app.js:32-41` | Statute of limitations key date + warning |
| `src` | Source | free text | Display only | `index.html:48` | **Referral source** (chat's extra field, see §6) |
| `fee` | Fee | free text | Display only | `index.html:49` | Fee arrangement (type, %, rate) |
| `notes` | Notes | free text | Display only, but searched | `index.html:50`, `app.js:52` | Notes, plus structured fields pulled out of them (§4) |

Values actually seen in the sample rows (`data.js:4-13`):

- **Type:** `PI - auto`, `PI slip+fall`, `PI - bus`, `PI - premises`, `Family-divorce`, `family - custody`, `family: divorce + support`
- **Atty:** `MMB`, `JMM`, blank
- **Source:** `Google`, `Instagram`, `Facebook`, `website form`, `walk-in`, `referral - Atty Pike`, `referral - former client`
- **Fee:** `33% contingency`, `33%`, `33%/40% if suit`, `hourly $325`, `flat $4,500 + hourly`, blank

## 2. Statuses

Status is free text (`index.html:44`). Ten distinct values appear in 10 rows (`data.js:4-13`):
`treating`, `Petition filed!!`, `investigation`, `consult`, `DEMAND SENT`, `disclosures`,
`Intake`, `negotiating`, `mediation`, `closed - settled`.

The only "logic" maps them to colors by keyword (`app.js:20-27`, CSS at `index.html:15-16`):

| Bucket | Matching keyword | Row style | Rows |
|---|---|---|---|
| new | `consult`, `intake` | light blue | 1004, 1007 |
| money | `demand`, `negotiat` | light green | 1005 (both copies) |
| court | `mediation`, `petition` | light orange | 1002, 1008 |
| closed | `closed` | grey, struck through | 1009 |
| active | anything else | plain | 1001, 1003, 1006 |

New stages come from feature **F024** (the source of truth). Every legacy status maps onto them:

| Practice | F024 stage | Legacy status |
|---|---|---|
| Personal Injury | Intake | `Intake` (1007) |
| | Investigation | `investigation` (1003) |
| | Treatment | `treating` (1001) |
| | Demand | `DEMAND SENT` (1005) |
| | Negotiation | `negotiating` (1005 duplicate) |
| | Litigation | (none in sample) |
| | Closed | `closed - settled` (1009) |
| Family Law | Consultation | `consult` (1004) |
| | Retained | (none in sample) |
| | Petition Filed | `Petition filed!!` (1002) |
| | Disclosures | `disclosures` (1006) |
| | Mediation | `mediation` (1008) |
| | Hearing, Judgment | (none in sample) |
| | Closed | (none in sample) |

Conflict check is a **gate before opening** (F034), not a stage. The legacy tool never recorded one (see M16).

> Design note: the Paper "Rehearsal scratch" Kanban, Matters list and Matter detail stage tracker
> use these F024 stage names (the Kanban was redrawn from earlier generic columns).

## 3. How a record moves through it (flows)

**3.1 Add a record** (`app.js:70-77`; REA-2 steps `fill-opened-free-text` → `click-add` → `new-row-appears`)
1. Staff type into 10 free-text boxes. Every field is optional. REA-2 added a row with only "Opened = yesterday" and "Client v. Opp" filled in.
2. Click **Add**. The file # becomes the highest existing number + 1 (`1010`), status defaults to `Intake`, and the row appears at the bottom.
3. Nothing is sent anywhere. REA-2 recorded **no network transaction** for the click.

**3.2 Change status / move forward.** There is no edit control in the page (`index.html:37-54` has only Search and "Add new row"). The data shows how staff work around it: file **1005 appears twice** (`data.js:8` `DEMAND SENT`, `data.js:11` `negotiating`, note "DUPLICATE? counter offer $40k"). To move a matter forward, staff re-add it as a new row. The history is just leftover rows.

**3.3 Search.** One box filters by matching any text in the whole record, including notes, phone and fee (`app.js:52`, `JSON.stringify(r)`). REA-2 `filter-pike` → `filter-shows-2`: "Pike" returns 1002 and 1008, matched on Source and Notes.

**3.4 SOL warning** (`app.js:30-41`). PI only:
- Deadline is incident date + 2 years, or + 6 months if the opposing party text matches `transit|auth|city|county|state` (treated as a government defendant).
- Shows `Nd LEFT` when 90 days or fewer remain, `PAST (Nd)` when overdue, and `NO INCIDENT DATE` when the date is missing or can't be parsed.
- The cell turns red (`index.html:17`, `app.js:61`).
- As of 2026-11-23 this flags 1003 (incident 11/20/2024 → past), 1005 (2024-06-15 → past) and 1007 (government, 2026-02-27 → past).
- This is the firm's rule of thumb from the code comment. It is not legal advice, and the new system should let an attorney set the date.

**3.5 Close.** Type a status containing "closed" (`app.js:22`). The row greys out but still gets an SOL calculation, and the outcome lives only in notes (1009: "settled $62,500").

**3.6 Persistence.** None. REA-2 `reload` → `after-reload-10-rows` → `after-reload-new-row-gone`: the added row disappears on refresh. The 10 rows come back from the hard-coded `data.js`.

## 4. What's messy (and what the new system must do)

| # | Problem | Evidence | Requirement for Open Case Manager |
|---|---|---|---|
| M1 | Nothing is saved; a refresh loses new rows | REA-2 `after-reload-new-row-gone`; no network on Add | Store records in SQLite; F005 |
| M2 | No validation; any field can be blank | REA-2 add with 2 fields; `app.js:73-75` | Server-side zod validation; F006 |
| M3 | Dates in 5+ formats (`03/14/2026`, `2026-01-09`, `2/2/26`, `04-01-2026`, `12/05/2025`); unparsable text like "yesterday" silently blanks Days Open | `data.js:4-12`, `app.js:7-16`; REA-2 | Real date pickers; normalize on import; MM/DD vs DD/MM is ambiguous and needs a rule |
| M4 | Client and opposing party crammed into one field; split only works on ` v. ` or ` / ` | `app.js:42-45`; 1004 has no opposing party | Separate client contact + related-person records with roles (F015–F016) |
| M5 | Several people in one field: `Morales, Diego & Morales, Elena`; Okafor/Okafor uses `/` | `data.js:5, 13` | Multiple clients per matter (F072) |
| M6 | Name order mixes `Last, First` and `First Last`; accented names (`Zoë Ñúñez-Østergaard`) | `data.js:4, 6` | First/last fields; full Unicode (F007) |
| M7 | Status is free text with 10 spellings; buckets come from keyword guessing | `data.js`, `app.js:20-27` | Fixed stage list per practice area (F024) |
| M8 | Practice area guessed by regex `/pi\|injur\|.../i`, which matches "pi" inside any word | `app.js:28` | Explicit practice-area field |
| M9 | Government-defendant rule matches words like `state` / `auth` anywhere in the party text (e.g. "Estate") | `app.js:35` | Explicit "government defendant" flag, or an attorney-set SOL date |
| M10 | Duplicate file numbers (1005 twice, with different statuses) | `data.js:8, 11` | Unique matter numbers; edit instead of re-add (F012); duplicate warning |
| M11 | No edit, archive, delete or restore | `index.html:37-54` | F012–F014 |
| M12 | Attorney is initials or blank (`??`) | `app.js:58`, `data.js:7` | Lead attorney picked from users |
| M13 | Phone in 6 formats (`(555) 010-2231`, `555.010.8890`, `5550104417`…) | `data.js:4-12` | Normalize phone on save |
| M14 | Fee is free text mixing contingency %, escalation (`33%/40% if suit`), hourly, flat + hourly | `data.js:4-13` | Structured fee type + % / rate / flat amount (F058) |
| M15 | Structured facts buried in notes: adjuster (`Dale Ortiz @ Harborline Ins`), mediation date, `FL-150 due 5/30`, demand `$85k`, counter `$40k`, settlement `$62,500`, opposing counsel | `data.js:4-13` notes | Related people (adjuster, opposing counsel), key dates, negotiation amounts, closing outcome |
| M16 | **Unrecorded conflict:** Atty Pike referred 1002 and may be opposing counsel on 1008 | `data.js:5, 12` | Conflict check over clients + related people, recorded before opening (F033–F036) |
| M17 | No sign-in, roles or audit trail; the header says "ask Mike before changing formulas. last updated by ???" | `index.html:33` | F018–F022 |
| M18 | Closed matters still get SOL math; outcome only in notes | `app.js:33` (no closed check), `data.js:13` | Closing a matter records outcome; SOL warnings stop |
| M19 | "do NOT sort column C!!!": no sorting | `index.html:33` | Sortable list columns |

## 5. The five Paper screens

From the Paper file "Masai & Masai LLP — CMS", page **Rehearsal scratch** (1440 wide). All five use made-up names and never show the word "fictional".

1. **Kanban board.** Filtered by case type (Personal Injury / Family Law toggle, F025), with one column per F024 stage: Intake, Investigation, Treatment, Demand, Negotiation, Litigation, and a collapsed Closed column with its count. Each card shows matter number, matter name, client, attorney avatar and a red overdue-task count when there is one (F027). Includes an attorney filter, "+ N more" per column, and a dashed drop target while dragging (F026).
2. **Matters list.** Table: Matter (name + number), Practice, Stage, Lead attorney, **Referral source**, Next deadline, Opened. Has Open/Mine/Archived tabs, filters (Practice, Attorney, **Referral**), Export, and "Showing 10 of 34".
3. **Matter detail.** Header with number, name, summary, and Log time / Archive / "Move to <next stage>". Then:
   - a stage tracker (the F024 PI stages) and tabs (Overview, Tasks, Documents, Time & billing, Emails, Audit log)
   - key numbers: SOL date + days left, next due item, estimated value
   - open tasks, including one tagged "AI draft · needs review"
   - recent activity
   - a details panel (client, opposing party + insurer, team, **Referral source** + referred by, fee arrangement)
   - the recorded conflict check (names searched, who approved, when)
4. **Add a matter.** Sections:
   - Client: first/last name, email, phone
   - Matter: practice area, name, type, lead attorney
   - **Referral source**: "How did the client find us?" + optional "Referred by"
   - Conflict check: names to search, Run check, result
   "Create matter" is disabled until the check is recorded.
5. **Public client intake form.** No app chrome, with the demo note "This is a demo form. Please don't enter real personal information." Asks:
   - What do you need help with? (family / injury / not sure)
   - full name, phone, email
   - what happened
   - **How did you hear about us?** (client-facing Referral source)
   - best way to reach you (phone / text / email)
   - a not-yet-a-client acknowledgement and "Send my request"

## 6. Chat's extra field: Referral source

Chat's pick for `<CHAT'S PICK>` is **Referral source**: how the client found the firm.

- **Legacy evidence:** the `Source` column (`index.html:30, 48`) with 7 values (§1). Referral rows also name the person (`referral - Atty Pike`), which ties into the conflict problem M16.
- **New field:**
  - `referral_source`: one of Google search, Google Ads, Meta ad, Instagram, Facebook, Local search, Website intake, Walk-in, Past client, Attorney referral, Referral partner, Other
  - optional `referred_by`: free text, or a link to a related person with role "referring attorney"
- **Where it shows:** Add-a-matter form, Matters list (column + filter), Matter detail (details panel), public intake form ("How did you hear about us?").
- **One field, not two (F122).** F008 (chat's field on matters) and F088 (lead source channel) are the **same** field. Rules:
  - There is one admin-editable list of referral sources.
  - A lead stores `referral_source` (+ `referred_by`). Converting it to a matter **carries the value over**; the matter does not get a second "source" field.
  - A matter created directly (no lead) sets it on the Add-a-matter form.
  - The public intake form's "How did you hear about us?" writes to the same field, using the same options.
  - Marketing and dashboard attribution read this one field, so a converted matter is counted once.

## 7. New features added from this spec

Added to `feature_list.json` (F117–F130). Existing features were not changed.

| ID | Milestone | Covers |
|---|---|---|
| F117 | M1 | Auto-assigned matter number (§1 `no`) |
| F118 | M1 | Duplicate-matter warning (M10) |
| F119 | M1 | Two clients from Add-a-matter (M5) |
| F120 | M1 | Phone normalization (M13) |
| F121 | M1 | Sortable list columns (M19) |
| F122 | M3 | One shared referral-source field (§6) |
| F123 | M3 | Closing outcome + amount; SOL warnings stop (M18) |
| F124 | M3 | Demand / offer history (M15) |
| F125 | M4 | Suggested SOL date with attorney confirmation + warnings (§3.4, M9) |
| F126 | M4 | Opened + Next deadline list columns (Paper list) |
| F127 | M6 | Contingency-with-escalation and flat + hourly fees (M14) |
| F128 | M7 | Preferred contact method (Paper intake form) |
| F129 | M9 | Search inside notes, phone, email (§3.3) |
| F130 | M11 | Legacy tracker CSV import with preview (M3–M6, M10, M13) |
