// npm run restore <timestamp> — puts backups/<timestamp>/ back as the live database and uploads. See BACKUP.md.
// Stop the app first. Nothing is deleted: the current database and uploads are moved to backups/pre-restore-<time>/.
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const backups = path.join(root, "backups");
const stamp = process.argv[2];

// Leftovers from an interrupted restore (our own staging paths only).
function rmStale(p: string) {
  if (existsSync(p)) rmSync(p, { recursive: true, force: true });
}

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!stamp) {
  const list = existsSync(backups) ? readdirSync(backups).filter((n) => existsSync(path.join(backups, n, "app.db"))).sort() : [];
  fail(`Usage: npm run restore <timestamp>\n${list.length ? `Backups found:\n${list.map((n) => `  ${n}`).join("\n")}` : "No backups found in backups/. Run npm run backup first."}`);
}
// Only a plain folder name inside backups/ (no paths, no "..").
if (!/^[A-Za-z0-9_-]+$/.test(stamp)) fail("That isn't a backup name. Use the folder name from backups/, e.g. 2026-11-25_14-05-09.");
const src = path.join(backups, stamp);
const srcDb = path.join(src, "app.db");
if (!existsSync(srcDb)) fail(`backups/${stamp}/app.db not found.`);

// 1. Check the backup before touching anything.
const manifestPath = path.join(src, "manifest.json");
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { database?: { sha256?: string } };
  const sha = createHash("sha256").update(readFileSync(srcDb)).digest("hex");
  if (manifest.database?.sha256 && manifest.database.sha256 !== sha) fail("The backup's app.db doesn't match its manifest checksum. It may be damaged; not restoring.");
}
{
  const check = new Database(srcDb, { readonly: true, fileMustExist: true });
  const ok = (check.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check;
  check.close();
  if (ok !== "ok") fail(`The backup database failed its integrity check (${ok}). Not restoring.`);
}

// 2. Stage the backup inside data/ and uploads.restoring/ first, so a failure below never leaves you with nothing.
const dataDir = path.join(root, "data");
const uploads = path.join(root, "uploads");
const stagedDb = path.join(dataDir, "app.db.restoring");
const stagedUploads = path.join(root, "uploads.restoring");
mkdirSync(dataDir, { recursive: true });
rmStale(stagedDb);
rmStale(stagedUploads);
cpSync(srcDb, stagedDb);
if (existsSync(path.join(src, "uploads"))) cpSync(path.join(src, "uploads"), stagedUploads, { recursive: true });
else mkdirSync(stagedUploads);

// 3. Move the current database and uploads aside (never deleted), into a folder name that is always new.
const d = new Date();
const pad = (n: number) => String(n).padStart(2, "0");
const now = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
let asideName = `pre-restore-${now}`;
for (let i = 2; existsSync(path.join(backups, asideName)); i++) asideName = `pre-restore-${now}-${i}`;
const aside = path.join(backups, asideName);
// Fold any pending write-ahead-log changes into app.db first, so the set-aside copy is complete on its own.
if (existsSync(path.join(dataDir, "app.db"))) {
  const live = new Database(path.join(dataDir, "app.db"));
  live.pragma("wal_checkpoint(TRUNCATE)");
  live.close();
}
const current = ["app.db", "app.db-wal", "app.db-shm"].map((f) => path.join(dataDir, f)).filter(existsSync);
if (current.length || existsSync(uploads)) {
  mkdirSync(aside, { recursive: true });
  for (const f of current) renameSync(f, path.join(aside, path.basename(f)));
  if (existsSync(uploads)) renameSync(uploads, path.join(aside, "uploads"));
  console.log(`Current data moved to backups/${asideName}/ (kept, not deleted).`);
}

// Put the staged copy in place.
renameSync(stagedDb, path.join(dataDir, "app.db"));
renameSync(stagedUploads, uploads);

// 4. Tell init.sh the database already has data, so it never re-seeds over the restore.
writeFileSync(path.join(dataDir, ".seeded"), "");

const db = new Database(path.join(dataDir, "app.db"), { readonly: true });
const n = (t: string) => (db.prepare(`SELECT count(*) AS n FROM "${t}"`).get() as { n: number }).n;
console.log(`Restored backups/${stamp}: ${n("matter")} matters, ${n("lead")} leads, ${n("invoice")} invoices.`);
db.close();
console.log("Next: run ./init.sh (it applies any newer migrations, then starts the app).");
