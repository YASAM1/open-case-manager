// npm run backup — copies the database and uploaded files into backups/<timestamp>/ (git-ignored).
// Uses SQLite's online backup, so it is safe to run while the app is running.
// The copy is NOT encrypted and stays on this machine: see SECURITY.md and BACKUP.md before relying on it.
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dbPath = path.join(root, "data", "app.db");
const uploads = path.join(root, "uploads");

if (!existsSync(dbPath)) {
  console.error("No database at data/app.db. Run ./init.sh first.");
  process.exit(1);
}

// Local time, safe for folder names: 2026-11-25_14-05-09
const d = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
const dest = path.join(root, "backups", stamp);
if (existsSync(dest)) {
  console.error(`backups/${stamp} already exists. Wait a second and run it again.`);
  process.exit(1);
}
mkdirSync(dest, { recursive: true });

function listFiles(dir: string, base = dir): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? listFiles(p, base) : [path.relative(base, p)];
  });
}

async function main() {
  const src = new Database(dbPath, { readonly: true, fileMustExist: true });
  await src.backup(path.join(dest, "app.db"));
  const count = (t: string) => (src.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
  const counts = Object.fromEntries(["matter", "lead", "contact", "task", "time_entry", "invoice", "document"].map((t) => [t, count(t)]));
  src.close();
  // One self-contained file (no -wal / -shm side files), so the backup can be copied anywhere.
  const copy = new Database(path.join(dest, "app.db"));
  copy.pragma("journal_mode = DELETE");
  copy.close();

  if (existsSync(uploads)) cpSync(uploads, path.join(dest, "uploads"), { recursive: true });
  else mkdirSync(path.join(dest, "uploads"));
  const files = listFiles(path.join(dest, "uploads"));

  const sha256 = createHash("sha256").update(readFileSync(path.join(dest, "app.db"))).digest("hex");
  const manifest = { createdAt: d.toISOString(), app: "open-case-manager", database: { file: "app.db", sha256, bytes: statSync(path.join(dest, "app.db")).size }, counts, uploads: files.length };
  writeFileSync(path.join(dest, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  console.log(`Backup written to backups/${stamp}/`);
  console.log(`  app.db       ${counts.matter} matters, ${counts.lead} leads, ${counts.invoice} invoices`);
  console.log(`  uploads/     ${files.length} files`);
  console.log(`  manifest.json`);
  console.log(`Restore it with: npm run restore ${stamp}`);
}

main().catch((e) => {
  console.error("Backup failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
