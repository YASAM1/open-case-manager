import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

// SQLite file at data/app.db (git-ignored). One connection per server process.
export const DB_PATH = path.join(process.cwd(), "data", "app.db");

type DB = BetterSQLite3Database<typeof schema>;
const globalForDb = globalThis as unknown as { __ocmDb?: DB; __ocmSqlite?: Database.Database };

function open(): DB {
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  globalForDb.__ocmSqlite = sqlite;
  return drizzle(sqlite, { schema });
}

export const db: DB = globalForDb.__ocmDb ?? (globalForDb.__ocmDb = open());
export { schema };
