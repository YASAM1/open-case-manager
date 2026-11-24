# Claude progress log

Newest first. 1–3 lines per feature: what was built and how it was verified.

- **F001** (2026-11-23): Next.js 16 + TypeScript + Tailwind v4 + Drizzle/better-sqlite3 scaffold; `./init.sh` migrates and starts the app. Home chat screen and sidebar shell built from Paper "Screens v2 · AI-native" (values from get_jsx). Verified in Chrome: computed sizes/colors match Paper. Until M2, the app acts as the admin user (`lib/current-user.ts`).
