# Backup and restore

Open Case Manager keeps everything in two places, both git-ignored:

| What | Where |
|---|---|
| All records (matters, leads, people, tasks, time, invoices, audit log, settings, sign-in sessions) | `data/app.db` (one SQLite file) |
| Uploaded documents and intake-form files | `uploads/` |

A backup is a copy of both. `npm run backup` makes one; `npm run restore` puts one back.

> [!IMPORTANT]
> These backups are **plain, unencrypted copies on the same computer**. That protects you from a bad change or a
> mistaken delete, not from a lost laptop or a dead disk. Before real client data, backups must be encrypted,
> stored somewhere else, and restored on a schedule to prove they work (see [SECURITY.md](SECURITY.md), section 3).

---

## Make a backup

```bash
npm run backup
```

1. The script copies `data/app.db` with SQLite's online backup, so it's safe to run while the app is running.
   The copy is saved as one self-contained file.
2. It copies the whole `uploads/` folder next to it.
3. It writes `manifest.json` with the time, a SHA-256 checksum of the database and the record counts.

You get a folder named after the local date and time:

```
backups/2026-11-25_14-05-09/
├── app.db
├── manifest.json
└── uploads/
```

Copy that folder somewhere safe if you want to keep it. Never commit it: `backups/` is in `.gitignore`.

---

## Restore a backup

1. **Stop the app** (press `Ctrl+C` in the terminal running `./init.sh` or `npm run dev`).
2. **Run the restore** with the folder name. Run it with no name to list the backups it can see:

   ```bash
   npm run restore                        # lists backups
   npm run restore 2026-11-25_14-05-09    # restores that one
   ```

   The script:
   - only accepts a folder name inside `backups/`;
   - checks the database against the checksum in `manifest.json` and runs SQLite's integrity check, and stops
     without changing anything if either fails;
   - **moves** your current `data/app.db` (and its `-wal` / `-shm` files) and `uploads/` into
     `backups/pre-restore-<time>/`, so nothing is ever deleted and you can undo the restore by restoring that folder;
   - copies the backup's `app.db` to `data/app.db` and its `uploads/` to `uploads/`;
   - writes `data/.seeded`, so `./init.sh` knows the database already has data and **won't** load sample data over it.
3. **Start the app again:**

   ```bash
   ./init.sh
   ```

   `init.sh` applies any database migrations that are newer than the backup, then starts the app at
   http://localhost:3000. Sign in with the same accounts and passwords that existed when the backup was made.

### Restore onto another computer (or a fresh folder)

1. Clone the repo (or copy the project folder) and copy your `.env` into it. Use the same `BETTER_AUTH_SECRET`
   as the old install, or everyone will simply have to sign in again.
2. Copy the backup folder into `backups/` in the new folder, e.g. `backups/2026-11-25_14-05-09/`.
3. Run `npm install` if `node_modules/` isn't there yet, then `npm run restore 2026-11-25_14-05-09`.
4. Run `./init.sh`. The app starts with the same matters, leads, documents and users as the backup.

### Undo a restore

Stop the app and restore the folder the script set aside:

```bash
npm run restore pre-restore-2026-11-25_14-20-00
```
