# CLAUDE.md — Open Case Manager (Masai & Masai LLP — FICTIONAL)

You are building **Open Case Manager**, an open-source case management system (CRM + CMS)
for a **fictional** small law firm, **Masai & Masai LLP**, with two practice areas: **Family Law**
and **Personal Injury**. This is a learning project that will be published as a public GitHub repo.
It is **not** ready for real client data.

## Non-negotiable rules
1. **Fictional data only.** Every client, matter, person, email and document is made up.
   Never add real names, real cases or real client data.
2. **Secrets only in `.env`.** Never write a key, token or password in code, tests, seed data,
   logs or commit messages. Use `process.env.*`, and add every new variable to `.env.example` with a blank value.
3. **Explain before editing.** Before you change files, say in 2–4 plain-English sentences
   what you will change and why. After you change them, summarize what changed.
4. **Small steps.** Work on **one feature at a time** (see below). Do not build ahead.
5. **Never show the word "fictional" on any screen.** No banner, no flag, no `(FICTIONAL)` suffix on
   names. Masai says it on camera. The README and SECURITY.md carry the disclaimer. The public intake
   form keeps a short "demo form, don't enter real personal information" note, without the word "fictional".
6. **No browser pop-up dialogs** (`alert`, `confirm`, `prompt`). Use on-page dialogs instead.
   Browser automation can't see native pop-ups.
7. **Ask, don't guess,** when a decision is about scope, design or anything public.

## The feature-list routine (from Anthropic's "Effective harnesses for long-running agents")
`feature_list.json` is the single source of truth for what "done" means.
Every feature has `id`, `milestone`, `category`, `description`, `steps`, `passes`.

**Start of every session (getting your bearings):**
1. Run `pwd`, read `claude-progress.md` and `git log --oneline -15`.
2. Read `feature_list.json` and run `npm run progress`.
3. Start the app with `./init.sh` and check that the last passing feature still works.
   If it's broken, fix that first.

**Working on a feature:**
1. Pick the **lowest-numbered feature with `"passes": false`** in the current milestone, unless Masai names one.
2. Build only that feature.
3. **Verify it like a human:** open the app in the browser and follow the feature's `steps` exactly.
   Unit tests and curl are not enough on their own.
4. Only then set `"passes": true`.
5. Commit: `feat(<id>): <description>`, then add 1–3 lines to `claude-progress.md`.

**Rules for `feature_list.json`:**
- You may change only the `passes` field.
- It is unacceptable to remove or edit features or their steps, because this could lead to missing
  or buggy functionality. If a feature seems wrong, stop and ask Masai.

## Stack (do not swap without asking)
- Next.js (App Router) + TypeScript + Tailwind CSS
- SQLite file at `data/app.db` (git-ignored), accessed through Drizzle ORM + better-sqlite3
- Better Auth (email + password) for sign-in. Roles: `admin`, `attorney`, `paralegal`
- dnd-kit for Kanban drag-and-drop
- Anthropic SDK for AI workflow steps and natural-language search (key in `ANTHROPIC_API_KEY`)
- Gmail API (OAuth) **restricted to the label in `GMAIL_DEMO_LABEL`**. Never read or list
  messages outside that label.

## Design
- Screens come from the Paper file **"Masai & Masai LLP — CMS"**. Read exact values with the
  Paper tools (`get_jsx`, `get_computed_styles`). Never guess from screenshots.
- **Build from the page "Screens v2 · AI-native"** (the approved designs). Ignore every other page, including
  any screens drawn earlier in this session (for example a "Rehearsal scratch" page); those are demos only.
  For screens v2 doesn't have yet (Matters, Leads, Matter detail, forms, board), extend the v2 shell: same sidebar,
  page header, tokens, table and button styles, read with `get_jsx`. Don't stop to ask about this.
- Clean, calm, professional. No gradients for decoration, no emoji icons. Use one accent color (evergreen)
  for UI. Charts may also use the channel colors from the Paper file (slate blue, amber, stone).
- Billable-hours and utilization views count attorneys only (partners and associates), never paralegals.
- "Agents and People" shows people's work from work records only (tasks, time entries, matter changes,
  sends, approvals). Never add screen capture, keystroke logging or idle tracking.
- The firm AI cap (default $20,000/month) and per-person AI limits live in the database and are admin-editable.

## Security habits (more in SECURITY.md)
- Every server route and server action checks the signed-in user **and** their role.
- Validate every input on the server (zod). Public form pages: limit size, type and rate.
- Uploaded files go in `uploads/` (git-ignored). Never serve them without an auth check.
- Write an audit-log row for create/update/delete/download/send actions.
- AI output is a **draft** until a human approves it. Never auto-send AI-written content.
- Emails and invoices are sent only when a human clicks Send.
- **Archive, don't delete.** Leads, matters and documents are archived and can be restored. Only admins can
  permanently delete, and every archive, restore and delete is audit-logged.
- **No matter opens without a conflict check.** Lead conversion and new matters require a recorded conflict check
  (names searched, who, when, decision). A "Potential conflict" needs attorney or admin approval.
- **Form requests never send email or SMS.** Staff copy the link themselves. Status is tracked as Sent → Opened → Started → Completed.
- **Exports are admin-only** and audit-logged. Backups go to `backups/` (git-ignored).
- **SECURITY.md never claims compliance.** It describes hardening work toward SOC 2 / HIPAA and states that
  implementation is not certification.

## Files that must never be committed
`.env`, `.env.*` (except `.env.example`), `data/`, `uploads/`, `backups/`, `exports/`, `*.db`, `*.sqlite`, `.gmail-token*`
