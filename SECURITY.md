# Security — Open Case Manager

> **Read this first.** Open Case Manager is a **learning project** built live on YouTube.
> Every client, matter, email and document in this repo is **made up**. Masai & Masai LLP is not a real firm.
> **Do not put real client data in this app** until the gaps in section 3 are closed and your setup has been
> reviewed by someone qualified.
>
> This project is **not** SOC 2 certified, **not** HIPAA compliant, and makes no compliance claim of any kind.

---

## 1. Reporting a vulnerability

Please **don't open a public issue** for a security problem.
Use GitHub's **private vulnerability reporting**: the repo's **Security** tab, then **Report a vulnerability**.

Include what you found, how to reproduce it, and what an attacker could do with it.
This is a volunteer learning project, so there's no bug bounty and no response-time guarantee,
but reports are read and credited (if you want credit) in the fix.

---

## 2. Built in this repo

These are built and tested through `feature_list.json` (each one passed a browser check before it was marked done).

| Area | What's built |
|---|---|
| **Sign-in and roles** | Email and password sign-in (Better Auth, public sign-up off). Sessions last 12 hours. Three roles: `admin`, `attorney`, `paralegal`. **Every** server route and server action checks the signed-in user *and* their role, so hiding a button is never the only protection. Signed-out requests are redirected to sign-in. |
| **Role limits** | Paralegals can't delete matters, change billing rates, see admin pages or open other people's activity. Search, chat and natural-language search only return records the user may see. Admin pages return a real 403 to other roles. |
| **Audit log** | Create, update, delete, archive, restore, download, send, export and import actions each write a row: who, what, when, and which record. Only admins can view it (Settings → Audit log). |
| **Secrets** | Keys live only in `.env`, which git ignores. `.env.example` lists every variable with blank values. The full git history is scanned with `gitleaks` (`npm run scan`). |
| **Input checks** | Every server input is validated with `zod`. Public form pages also limit size, file type and request rate (IPs are hashed with a salt from `.env`, never stored raw). |
| **Public links** | Intake forms and per-client form requests use long unguessable tokens. A form request never sends email or SMS; staff copy the link themselves. |
| **Files** | Uploads are stored in `uploads/` (git-ignored), limited to PDF, DOCX, PNG and JPG up to 10 MB, and only served after a sign-in check. Every download is audit-logged. Replacing a file keeps earlier versions. |
| **AI is draft-only** | AI output is a **draft** until a person approves it. Nothing AI-written is sent or saved as final automatically. Without an API key, AI steps are skipped. |
| **Human-only sending** | Emails and invoices go out only when a person clicks **Send**. |
| **Email scope** | The Gmail connection syncs **only** messages under one label (`GMAIL_DEMO_LABEL`). Messages outside it are never fetched. |
| **Untrusted email and form text** | Email and form text is treated as data, never as instructions. Text that tries to give the AI orders ("ignore your instructions and…") is summarized and flagged. Nothing it asks for is carried out. |
| **Conflict checks** | No matter opens without a recorded conflict check (names searched, who ran it, when, decision). A "Potential conflict" needs attorney or admin approval. |
| **Archive, don't delete** | Leads, matters and documents are archived and can be restored. Only admins can permanently delete (archived matters only, same-origin requests only), and every archive, restore and delete is logged. |
| **Exports** | Only admins can export firm records (Settings → Data: one zip of CSV + JSON). The server checks the role and the request origin, every export is audit-logged, and sign-in passwords, sessions and email tokens are never included. Spreadsheet formulas in exported text are neutralized. |
| **Legacy import** | Only admins can import the old tracker CSV (Admin → Import, 200 KB / 500 rows max). Nothing is saved until a person reviews the preview; the server re-checks every row, every imported matter gets a recorded conflict check (matches need explicit admin approval), and the import is audit-logged. |
| **Local backups** | `npm run backup` copies the database (SQLite online backup, safe while running) and `uploads/` into `backups/<timestamp>/` with a checksum manifest. `backups/` is git-ignored. `npm run restore` checks the checksum and integrity before replacing anything and moves the current data aside instead of deleting it (steps in `BACKUP.md`). These copies are **not** encrypted and stay on the same machine (see section 3). |
| **AI spend limits** | A firm-wide monthly AI cap (default $20,000) and per-person limits, stored in the database and editable by admins. Admins are alerted at 80%. At 100%, AI pauses for everyone except admins. Every AI call is logged with its cost. |
| **Work records only** | The "Agents and People" view uses work records only: tasks, time entries, matter changes, sends and approvals. No screen capture, keystroke logging or idle tracking. |

---

## 3. Not built — required before real client data

| Gap | Why it matters |
|---|---|
| **Multi-factor authentication (MFA)** and safe account recovery | A stolen password is the most common way in. |
| **Encryption at rest** | The database is a plain SQLite file on disk. Production needs an encrypted database and disk, with keys managed outside the app. |
| **HTTPS / TLS** | Local development runs on `http://localhost`. Any real deployment must use HTTPS only (HSTS on). |
| **Encrypted, off-site, tested backups** | Real backups need to be encrypted, stored somewhere else, and restored on a schedule to prove they work. |
| **Retention schedules** | Records are archived, but nothing is automatically kept for a set period and then destroyed. |
| **Multi-firm isolation** | This is **one firm per install**. Hosting several firms needs strict tenant separation at the database level. |
| **Link expiry** | Public form and form-request links don't expire. They should expire and be revocable. |
| **Least-privilege agents** | AI steps already need approval for anything that leaves the app, but each one should also be limited to only the records and tools it needs. |
| **Session hardening** | Idle timeout, a device and session list, and "sign out everywhere." |
| **Account lockout and monitoring** | Alerts for repeated failed sign-ins, bulk exports, unusual downloads and permission changes. |
| **Tamper-evident audit log** | The audit log is a normal database table. An admin with file access could change it. |
| **Incident response plan** | Who gets called, how the problem is contained, and how clients and regulators are told. |
| **Vendor agreements** | Signed terms with every service that touches client data (and BAAs where HIPAA applies). |
| **Independent penetration test** | Someone outside the project should try to break in before real data goes in. |

---

## 4. Data flow (what goes where)

| Data | Where it lives | Leaves the machine? |
|---|---|---|
| Clients, matters, notes, time, invoices | `data/app.db` (SQLite, git-ignored) | No |
| Uploaded documents | `uploads/` (git-ignored) | No |
| Emails under the demo label | Copied into `data/app.db` on Sync | Comes **from** Google |
| Outgoing email and invoices | Sent through Gmail | **Yes, to Google**, only when a person clicks Send |
| Text sent to AI steps, chat and search | Sent to the Anthropic API | **Yes, to Anthropic**, only the text that step needs |
| Secrets | `.env` (git-ignored) | No |

**Vendors that touch firm data in this setup:** Google (Gmail) and Anthropic (AI). That's the whole list. Keep it that short on purpose, and update this table whenever you add a service.

---

## 5. SOC 2 / HIPAA hardening guide

> **Implementation is not certification.** This guide is a work list for hardening the app toward SOC 2 and HIPAA
> expectations. Finishing it does **not** make you SOC 2 certified or HIPAA compliant.
> - **SOC 2 requires an independent audit.** Only a licensed CPA firm can examine your controls and issue a
>   SOC 2 report, and the report covers your whole organization and its processes, not one piece of software.
> - **Whether HIPAA applies to your firm, and what it requires, needs qualified legal or compliance advice.**
>   HIPAA obligations depend on your role (for example, acting as a business associate) and on your whole
>   organization: people, policies, devices and vendors, not just this app.
>
> Nothing in this repo should be described as "SOC 2 compliant," "HIPAA compliant" or "certified."

Each area below lists the **control** (what good looks like), the **evidence in this repo** (what exists today and
where to point an auditor or reviewer) and the **gaps** (what's left). Work through it with your IT provider or a
compliance professional.

### 5.1 Access control

| | |
|---|---|
| **Control** | Every person has their own account; access follows the least privilege their job needs; access is reviewed and removed promptly; strong authentication. |
| **Evidence in this repo** | Unique sign-ins (Better Auth, public sign-up off, 12+ character passwords, 12-hour sessions). Roles `admin` / `attorney` / `paralegal` checked on the server in every route and action (`lib/current-user.ts` `requireUser`, real 403 pages). Admin-only users page, audit log, exports and permanent delete. Search and chat filter by role (`lib/visibility.ts`). |
| **Gaps** | MFA; account lockout after failed sign-ins; idle timeout and "sign out everywhere"; a written joiner / mover / leaver process; quarterly access reviews with a record of who reviewed what; per-matter access limits (ethical walls) for conflicts. |

### 5.2 Encryption

| | |
|---|---|
| **Control** | Client data is encrypted in transit and at rest; keys are managed outside the app and rotated. |
| **Evidence in this repo** | Calls to Google and Anthropic use HTTPS. Secrets live only in `.env` (git-ignored) and are read through `process.env`. Passwords are hashed by Better Auth, never stored in plain text. |
| **Gaps** | HTTPS-only deployment with HSTS (local dev is plain `http://localhost`); an encrypted database (for example SQLCipher or a managed encrypted database) and full-disk encryption on every server and laptop; encrypted backups; a key-management service instead of a `.env` file in production; a rotation schedule for `BETTER_AUTH_SECRET`, OAuth secrets and API keys. |

### 5.3 Logging and monitoring

| | |
|---|---|
| **Control** | Security-relevant actions are logged with who, what, when and which record; logs are protected, kept for a set period and actually reviewed; alerts fire on suspicious activity. |
| **Evidence in this repo** | `audit_log` table written by `lib/audit.ts` for create, update, archive, restore, delete, download, send, export and import (admins view it in Settings → Audit log). Conflict checks record names searched, who, when and the decision. AI calls are logged with user, model and cost (`ai_run`). AI drafts record who approved or rejected them. |
| **Gaps** | Tamper-evident or append-only log storage (today an admin with file access could edit it); a retention period; a log of sign-in successes and failures; alerts for repeated failed sign-ins, bulk exports, unusual downloads and role changes; a scheduled log review with notes. |

### 5.4 Backups and recovery

| | |
|---|---|
| **Control** | Backups are automatic, encrypted, stored off-site, and restored on a schedule to prove they work; recovery time and recovery point targets are written down. |
| **Evidence in this repo** | `npm run backup` (consistent SQLite copy + `uploads/` + checksum manifest) and `npm run restore` (checksum and integrity check, current data moved aside, never deleted), documented step by step in [`BACKUP.md`](BACKUP.md). Archive-instead-of-delete for leads, matters and documents. |
| **Gaps** | Scheduling (backups only run when someone types the command); encryption of backup files; off-site copies; a restore test on a calendar, with the result recorded; written recovery time (RTO) and recovery point (RPO) targets; a retention and destruction schedule for both live records and backups. |

### 5.5 Vendors

| | |
|---|---|
| **Control** | Every service that touches client data is known, reviewed before use and re-reviewed yearly, with signed terms covering confidentiality, data use, retention and breach notice. |
| **Evidence in this repo** | The data-flow table in section 4 lists every place data leaves the machine: Google (Gmail, limited to one label) and Anthropic (only the text an AI step needs). AI output is draft-only, and email text is treated as untrusted data. |
| **Gaps** | A vendor register with an owner for each vendor; signed commercial terms; confirmation **in writing** of each AI vendor's data retention, training use and staff access (read the current commercial terms and data-use policy; don't rely on a blog post or sales call); a yearly review of each vendor's own SOC 2 report; Business Associate Agreements where HIPAA applies (see 5.7); the hosting provider, email provider and backup storage added to the register once you deploy. |

### 5.6 Incident response

| | |
|---|---|
| **Control** | A written plan says how a security incident is spotted, who is in charge, how it's contained, how evidence is kept, and how clients, insurers and regulators are told within the required time. |
| **Evidence in this repo** | Private vulnerability reporting (section 1). The audit log and AI run log support an investigation. The prompt-injection flag on email and form text shows suspicious content to staff instead of acting on it. |
| **Gaps** | The plan itself: named incident lead and backup, contact list (IT, cyber insurer, outside counsel), steps to revoke sessions, rotate keys and disconnect Gmail and AI, evidence preservation, state breach-notification and HIPAA breach-notification timelines where they apply, client communication templates, and a yearly tabletop exercise. |

### 5.7 HIPAA notes for Personal Injury medical records

- **Why it comes up:** PI files are full of medical records, bills and treatment notes. When those records come
  from a HIPAA covered entity (a hospital, doctor or health plan), they may be protected health information (PHI),
  and providers or clients may ask the firm to sign a **Business Associate Agreement (BAA)**.
- **Whether HIPAA applies to your firm is a legal question.** A firm that receives records directly from a client
  with the client's authorization is often in a different position from a firm acting for a covered entity. Get
  qualified advice; don't assume either way.
- **If a BAA applies,** every vendor that stores or processes that PHI needs a BAA with you too: your host, your
  email provider, your backup storage and any AI provider. Check whether each vendor offers a BAA, on which plan,
  and which of its products the BAA covers. If a vendor won't sign one, PHI must not go to that vendor.
- **In this app today:** uploaded medical records sit unencrypted in `uploads/`; AI steps can send matter text to
  Anthropic; Gmail can carry records as attachments. Before PHI goes in: encrypt storage, decide which AI steps may
  see medical text (or turn them off for PI), limit who can open medical documents, and set a retention period.
- **Minimum necessary:** request and keep only the records the case needs, and share only what each person or
  vendor needs.

### 5.8 Mapping to SOC 2 Trust Services Criteria (AICPA)

| Criteria | Control area | In this repo | Still to do |
|---|---|---|---|
| **CC1–CC2** Control environment, communication | Written security policies, named owner, staff training | This file, `CLAUDE.md`, `BACKUP.md` | Firm security policy, annual training, signed acceptable-use policy |
| **CC3** Risk assessment | Yearly risk review | Data-flow table (section 4), gaps (section 3) | Formal risk register, reviewed yearly |
| **CC5** Control activities | Rules built into the software | Role checks on every route, draft-only AI, human-only sending, conflict gate | Written description and test of each control |
| **CC6** Logical and physical access | Who can sign in and what they can do | 5.1 | 5.1 gaps |
| **CC7** System operations | Detect and respond to problems | 5.3, 5.6 | 5.3 and 5.6 gaps |
| **CC8** Change management | How code changes reach production | Git history, one feature per commit, `feature_list.json` checks, `gitleaks` scan | Required code review, protected `main`, CI tests and secret scanning on every push |
| **CC9** Risk mitigation, vendors | Third-party risk | 5.5 | 5.5 gaps |
| **A1** Availability | Backups and recovery | 5.4 | 5.4 gaps |
| **C1** Confidentiality | Protect confidential data | Git-ignored data, auth-checked file serving, label-scoped Gmail, admin-only export | 5.2 gaps, retention and destruction schedule |
| **PI1** Processing integrity | Data is complete and correct | `zod` validation, required conflict check, invoice lines copied from time entries | Billing reconciliation reports |
| **P1–P8** Privacy | Personal information handling | Work-records-only staff view; demo note on public forms | Privacy notice, access and deletion requests, consent records |

### 5.9 Mapping to the HIPAA Security Rule (45 CFR Part 164, Subpart C)

| Safeguard | Section | In this repo | Still to do |
|---|---|---|---|
| **Administrative** | §164.308 | Roles, audit log, conflict and approval workflows | Security officer named, risk analysis, workforce training, sanctions policy, contingency plan, BAAs |
| **Physical** | §164.310 | Nothing (it's software) | Device encryption, screen locks, secure disposal, office and server access controls |
| **Technical: access control** | §164.312(a) | Unique sign-ins, roles, 12-hour sessions | Emergency access procedure, automatic sign-out on idle, encryption at rest |
| **Technical: audit controls** | §164.312(b) | Audit log for create, update, delete, download, send and export | Tamper-evident storage, retention, regular review |
| **Technical: integrity** | §164.312(c) | Archive instead of delete; admin-only permanent delete; document versions kept | Checksums or other tamper detection on stored documents |
| **Technical: authentication** | §164.312(d) | Password sign-in | MFA |
| **Technical: transmission security** | §164.312(e) | Gmail and Anthropic APIs use HTTPS | HTTPS-only deployment with HSTS; a reviewed policy before PHI goes in email bodies |

### 5.10 Before real client data: the short checklist

- [ ] MFA on for every account
- [ ] Deployed only over HTTPS, with the database, disk and backups encrypted
- [ ] Encrypted off-site backups on a schedule, and one restore actually tested
- [ ] Every vendor reviewed, with signed agreements (and BAAs where needed)
- [ ] AI vendor data-use and retention terms confirmed in writing
- [ ] Access review done, and departed users removed
- [ ] Monitoring and alerts on sign-ins, exports and permission changes
- [ ] Incident response plan written and shared with staff
- [ ] Retention and destruction schedule set
- [ ] Independent penetration test done, and its findings fixed
- [ ] All sample data removed (`npm run seed` data is made up)

### 5.11 Legal-ethics notes for law firms (U.S.)

This isn't legal advice. Check your own state bar's rules and opinions.

- **ABA Model Rule 1.1, Comment 8 (competence):** lawyers are expected to understand the benefits and risks of the technology they use.
- **ABA Model Rule 1.6(c) (confidentiality):** lawyers must make reasonable efforts to prevent unauthorized access to or disclosure of client information.
- **ABA Formal Opinion 477R (2017):** securing client communications, with a risk-based approach to how sensitive the information is.
- **ABA Formal Opinion 512 (2024):** generative AI. It covers competence, confidentiality (including whether client data is used to train the vendor's models), supervision, client communication and reasonable fees.

---

## 6. Assessment prompt

Paste this into Claude Code (or any coding agent) from the root of **your** copy of the repo. It reads and reports;
it doesn't change anything. Review its findings yourself; an AI self-assessment is a starting point, not an audit.

```text
You are a security reviewer. Assess this repository, and how it is deployed, against SECURITY.md
(section 3 "Not built" and section 5 "SOC 2 / HIPAA hardening guide").
Do not change any files. Do not print any secret values (keys, tokens, passwords, cookies).

1. Map the architecture and data.
   Read SECURITY.md, BACKUP.md, CLAUDE.md, .gitignore, .env.example and the server code: routes and
   server actions, auth and roles, the database schema, file upload and download, exports and backups,
   and the Gmail and AI integrations. Then write:
   - a component list (what runs where);
   - a data inventory: each kind of data (client details, matter notes, documents, medical records,
     emails, time and billing, audit log, sign-in data), where it is stored, and who can read it;
   - every place data leaves the machine, compared with SECURITY.md section 4. Flag anything missing.
2. Find gaps against the guide.
   For every area in sections 5.1 to 5.7 and every row in 5.8 and 5.9, mark it Done, Partly done or
   Not done, with evidence: the file and line, or the missing piece. Treat a claim in SECURITY.md as
   unproven until you find it in the code.
3. Check these specifically:
   - Does every server route and server action check both the signed-in user and their role?
     List any that don't.
   - Is there any path that serves an uploaded file or an export without an auth check?
   - Can any AI output be sent, saved as final, or acted on without a human approval step?
   - Can text from an email or a public form make the AI take an action?
   - Can the Gmail sync read anything outside GMAIL_DEMO_LABEL?
   - Are any secrets, real-looking personal data, database files, uploads, backups or exports tracked
     by git? (Run: git ls-files | grep -E '\.env|\.db|\.sqlite|uploads/|backups/|exports/')
   - Run `gitleaks git . --redact` if it is installed, and report the findings without printing secrets.
4. Write a prioritized remediation plan.
   List the top 10 gaps, most serious first. For each: the risk in one plain-English sentence, the fix,
   the files to change, a rough size (small, medium, large), and whether it blocks real client data.
   Then list quick wins (under an hour each) separately.
5. Do not claim compliance. Never say or imply that the project, or any deployment of it, is
   SOC 2 certified, SOC 2 compliant, HIPAA compliant or "compliant" with anything. Describe controls,
   evidence and gaps only. SOC 2 requires an independent audit, and HIPAA applicability needs
   qualified legal or compliance advice.
6. End your report with this line exactly:
   "This is a self-assessment, not an audit or certification."
```

---

## Supported versions

Only the latest commit on `main` gets fixes. This is a teaching repo, so there are no versioned releases or backports.
