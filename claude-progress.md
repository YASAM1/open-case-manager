# Claude progress log

Newest first. 1–3 lines per feature: what was built and how it was verified.

- **F016** (2026-11-23): Role list comes from PERSON_ROLES (6 roles), enforced by a zod enum. Verified in Chrome: dialog dropdown lists exactly the six roles.
- **F015** (2026-11-23): People section on the matter page + "Add person" on-page dialog (name, role, org, email, phone) -> contact + matter_person link + audit. Verified in Chrome: Jordan Pike / Opposing counsel on Okonkwo after reload.
- **F014** (2026-11-23): /archive lists archived matters and leads with who/when and Restore (audit-logged; stage untouched). Reached from Archive buttons on Matters/Leads. Verified in Chrome: Lindqvist restored to the list in Retained.
- **F013** (2026-11-23): Archive (not delete) for matters and leads via an on-page <dialog> (ConfirmDialog); sets archived_at/by + audit row; archived matter page shows a banner. Verified in Chrome: Lindqvist and Kowalski left their lists; rows remain in SQLite.
- **F012** (2026-11-23): Edit matter (/matters/[id]/edit; number + case type locked) and edit lead (/leads/[id]/edit, adds status + notes); audit rows list changed fields. Verified in Chrome: Bennett renamed + attorney changed, Mai Pham -> Contacted, both persist after reload.
- **F011** (2026-11-23): /leads/new (name, email, phone, case type, source) with zod + audit; "+ New lead" button. Verified in Chrome: Hana Yoshida saved and still listed after reload. Note: after appending exports to a module, Turbopack served a stale copy until `next dev` was restarted.
- **F010** (2026-11-23): /leads table (name, source, case type, status pill, contact) from the lead table only; seed gained an Engaged lead so all 5 statuses appear. Verified in Chrome: 6 leads, all statuses, no matters listed.
- **F009** (2026-11-23): Matter page sections Case, Key dates, Client card, Team card (v2 card + row styles). Verified in Chrome: opened Okonkwo from the list; every section value equals the seed.
- **F008** (2026-11-23): Chat's pick = Referral source (+ optional Referred by), from the shared list in lib/domain.ts; zod enum on the server. Verified in Chrome: created "Shaw custody" with Attorney referral; shown on detail and as a list column.
- **F007** (2026-11-23): Matter page header now shows the client(s). Verified in Chrome: "Zoë Ñúñez-Østergaard Abernathy-Whitfield" exact on list and detail; 48px row at 1440, wraps without overflow at 1100.
- **F006** (2026-11-23): zod errors shown inline (role=alert, aria-invalid); form remounts with submitted values so selects are not cleared by React 19's post-action reset. Verified in Chrome: blank client -> "Client name is required.", other fields kept, 0 matters created.
- **F005** (2026-11-23): Minimum win — matters live in SQLite. Verified in Chrome: created "Test Matter" (PI-26-042), reloaded /matters, still listed.
- **F004** (2026-11-23): /matters/new form (client, matter name, case type, opposing party, attorney) with zod-validated server action, transactional insert, audit row, auto matter number; lands on a minimal matter page. Verified in Chrome: created FL-26-118 and checked rows in SQLite.
- **F003** (2026-11-23): Matters list columns Client, Matter, Case type, Stage, Attorney (built with F002). Verified in Chrome: headers exact and all 10 rows equal a direct database query.
- **F002** (2026-11-23): M1 schema (users, contacts, matters + clients/people/key dates, leads, audit log, number counter) and `npm run seed` with 4 staff, 10 matters, 5 leads from the Paper v2 cast. First /matters table. Verified in Chrome: 10 rows, Leads count 5, no "fictional" text.
- **F001** (2026-11-23): Next.js 16 + TypeScript + Tailwind v4 + Drizzle/better-sqlite3 scaffold; `./init.sh` migrates and starts the app. Home chat screen and sidebar shell built from Paper "Screens v2 · AI-native" (values from get_jsx). Verified in Chrome: computed sizes/colors match Paper. Until M2, the app acts as the admin user (`lib/current-user.ts`).
