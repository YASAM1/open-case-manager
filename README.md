# Open Case Manager

An open-source case management system (CRM + CMS) for a small law firm, built as a learning project
on the *Masai Brown Andrews* YouTube channel. The sample firm, **Masai & Masai LLP**, has two practice
areas: **Family Law** and **Personal Injury**.

> [!WARNING]
> **Not for real client data.** This is a teaching project. Masai & Masai LLP is not a real firm, and every
> client, matter, person, email and document in the sample data is made up.
> The app has **not** been security-audited and is **not** SOC 2 certified or HIPAA compliant.
> Don't put real client information in it until you've worked through [SECURITY.md](SECURITY.md)
> (what's built, what's missing, and a hardening guide) and had your setup reviewed by someone qualified.

---

## What it does

| Area | Highlights |
|---|---|
| **Leads and matters** | Leads list and matters list (sortable), add / edit / archive / restore, auto matter numbers (`PI-26-042`), duplicate warning, two clients per matter, related people with roles (opposing counsel, adjuster, witness …), one standard phone format |
| **Sign-in, roles and audit** | Email + password sign-in, three roles (admin, attorney, paralegal) checked on every server route and action, audit log of create / update / delete / download / send / export |
| **Kanban and workflows** | Board per case type, drag a card to change stage, stage automations that create checklist tasks, AI drafts that wait in a review queue, conflict check required before any matter opens, lead → matter conversion, closing outcomes, PI demand and offer history |
| **Tasks and calendar** | Tasks with owners and due dates, overdue and due-soon badges, My Tasks, key dates (hearings, statute of limitations suggested from the incident date), month calendar |
| **Notes, documents and email** | Notes, document uploads with versions and audit-logged downloads, one activity timeline, Gmail sync limited to one label, send from a matter, manual email logging, untrusted email text flagged instead of obeyed |
| **Time and billing** | Running timer, manual time, fee arrangements (contingency, hourly, flat), invoice PDF drafts, send through Gmail only when a person clicks Send, Draft / Sent / Paid |
| **Client intake forms** | Form builder with fields mapped to case fields, unguessable public links, submissions create leads or land on a matter, per-client form requests tracked Sent → Opened → Started → Completed (staff copy the link; the app never emails or texts it), size / type / rate limits |
| **Templates** | Matter templates (default tasks and dates), editable stage checklists, document templates (engagement letter, demand letter with a Word-style editor) |
| **Search** | Global search across matters, leads, people, notes, phones and emails; natural-language queries ("PI matters in Demand with overdue tasks") that only return what the user may see |
| **Data** | Admin-only export of all records (CSV + JSON zip), `npm run backup` / `npm run restore` ([BACKUP.md](BACKUP.md)), and an admin import for the old intake tracker's CSV with a preview that cleans up dates, phones, names and statuses and flags unreadable rows, duplicate file numbers and conflict-search matches (try it with [`docs/legacy-tracker.csv`](docs/legacy-tracker.csv)) |
| **AI home, dashboard and admin** | Chat home with suggested actions and a visible work log, draft cards with Approve / Edit / Reject, saved chats, marketing dashboard (ad spend, cost per signed case, LTV:CAC, lead funnel, CSV spend import), admin performance (utilization, realization, A/R aging, origination), AI usage log with a firm cap and per-person limits, dark mode, and an "Agents and People" view built only from work records |

AI output is always a **draft** until a person approves it. Emails and invoices are sent only when a person
clicks **Send**. Without an Anthropic API key, AI steps are skipped and the rest of the app still works.

---

## Run it locally

**You need:** Node.js 22 or later (tested on Node 26), npm, and git. macOS or Linux shell (`./init.sh` is a bash script).

```bash
git clone https://github.com/YASAM1/open-case-manager.git
cd open-case-manager
cp .env.example .env
```

Open `.env` and fill it in. Only the first two values are required:

| Variable | What to put |
|---|---|
| `BETTER_AUTH_SECRET` | A long random string, e.g. the output of `openssl rand -base64 32` |
| `SEED_USER_PASSWORD` | Any local test password, 12+ characters. Every sample staff account uses it. |
| `INTAKE_IP_SALT` | Optional. Any long random string (used to hash IPs for public-form rate limits). |
| `ANTHROPIC_API_KEY` | Optional. Turns on AI drafts, chat and natural-language search. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional. Gmail sync and sending (see below). |

Then start it:

```bash
./init.sh
```

`init.sh` installs dependencies, creates `data/` and `uploads/`, runs the database migrations, loads the
sample data the first time, and starts the app at **http://localhost:3000**.

### Sign in

All sample accounts use the `SEED_USER_PASSWORD` you chose:

| Email | Role |
|---|---|
| `admin@masaiandmasai.example` | Admin (managing partner) |
| `jordan.mensah@masaiandmasai.example` | Attorney (Personal Injury) |
| `renee.castillo@masaiandmasai.example` | Attorney (Family Law) |
| `dev.patel@masaiandmasai.example` | Paralegal |

### Optional: Gmail

Create an OAuth client (type *Web application*) in Google Cloud, add
`http://localhost:3000/api/integrations/gmail/callback` as a redirect URI, and put the client ID and secret
in `.env`. Set `GMAIL_DEMO_LABEL` to a Gmail label; the app only ever reads and syncs messages under that label.
Connect it from **Settings → Integrations** as an admin.

---

## Useful commands

| Command | What it does |
|---|---|
| `./init.sh` | Install, migrate, seed on first run, start the dev server |
| `npm run dev` | Start the dev server only |
| `npm run seed` | Reset the database to the sample data (**erases** everything in `data/app.db`) |
| `npm run backup` | Copy the database and `uploads/` into `backups/<timestamp>/` (git-ignored, **not** encrypted) |
| `npm run restore <timestamp>` | Put a backup back (stop the app first; your current data is moved aside, never deleted). Steps in [BACKUP.md](BACKUP.md) |
| `npm run db:generate` / `npm run db:migrate` | Create / apply database migrations (Drizzle) |
| `npm run typecheck` | TypeScript check |
| `npm run progress` | Scoreboard of `feature_list.json`: features passing, by milestone |
| `npm run scan` | Secrets scan of the full git history with [gitleaks](https://github.com/gitleaks/gitleaks) |

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS · SQLite (`data/app.db`) via Drizzle ORM and
better-sqlite3 · Better Auth · dnd-kit · Anthropic SDK · Gmail API.

Files that hold data or secrets are git-ignored and must never be committed: `.env`, `data/`, `uploads/`,
`backups/`, `exports/` and any `*.db` file.

---

## How it was built

The app was built by Claude Code, one feature at a time, following the method in Anthropic's engineering
article **[Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)**:

- [`feature_list.json`](feature_list.json) is the single source of truth for what "done" means. Every feature
  has a description, the steps a person would follow to check it, and a `passes` flag.
- The agent picks the lowest-numbered failing feature, builds only that, checks it in a real browser by
  following its steps, and only then sets `passes` to `true` and commits (`feat(F0xx): …`).
- [`claude-progress.md`](claude-progress.md) is the running log of what was built and how it was checked, so
  each new session can pick up where the last one stopped. [`CLAUDE.md`](CLAUDE.md) holds the project rules.
- `./init.sh` gets the app running from any commit.

Screens were designed in [Paper](https://paper.design) first and built from the exact design values.
The design brief for replacing the firm's old intake tracker is in [`docs/spec.md`](docs/spec.md).

---

## Security

See [SECURITY.md](SECURITY.md) for how to report a vulnerability, what the app already does, what is
**not** built yet, and the hardening work needed before real client data.

## License

[MIT](LICENSE)
