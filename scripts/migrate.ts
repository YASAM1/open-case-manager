// npm run db:migrate — applies the SQL migrations in drizzle/ to data/app.db.
import { existsSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "../db";

const folder = path.join(process.cwd(), "drizzle");
if (!existsSync(path.join(folder, "meta", "_journal.json"))) {
  console.log("No migrations yet. Nothing to apply.");
} else {
  migrate(db, { migrationsFolder: folder });
  console.log("Database is up to date.");
}
