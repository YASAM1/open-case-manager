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
| **Audit log** | Create, update, delete, archive, restore, download, send and export actions each write a row: who, what, when, and which record. Only admins can view it (Settings → Audit log). |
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

## Supported versions

Only the latest commit on `main` gets fixes. This is a teaching repo, so there are no versioned releases or backports.
