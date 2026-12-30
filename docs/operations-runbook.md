# BunotiQ Pharmacy POS — Operations Runbook

**For:** the person who looks after the shop computer. The owner, the
manager, or the technician.

**For the current online-only repository.** There are no Docker,
`backend/docker/` or `infra/` files in this tree. Run the backend and
frontend directly on the shop computer as described in
`docs/installation-guide.md`.

**Contents:** §1 daily shape · §2 backups · §3 restore drill · §4 upgrades ·
§5 rollback · §6 incidents · §7 routine checks · §8 commands and paths

---

## 1. The daily shape

| When | What |
|---|---|
| Nightly (configurable) | `python -m app.cli backup` creates an encrypted generation and prunes old ones. |
| Nightly after backup | `python -m app.cli verify-backup` opens the newest generation and checks its manifest. |
| Monthly (configurable) | `python -m app.cli restore-drill` restores into a scratch database and verifies it. |
| Next day | Read the drill output. **A drill whose output nobody read is not a drill.** |

Schedule the commands with the operating system scheduler (cron/systemd
timers, or Windows Task Scheduler). The repository has no crontab template.

Check the processes from the backend directory:

```bash
cd /path/to/bunotiq-pos-solution/backend
python -m app.cli check-schema
curl http://127.0.0.1:8000/api/v1/readiness
```

---

## 2. Backups

### 2.1 What one backup is

A **generation** is a sealed archive containing:

- the PostgreSQL dump in custom format,
- a manifest with schema version, row counts and checksums,
- the attachment bytes under `ATTACHMENT_ROOT`.

It is encrypted with `BACKUP_ENCRYPTION_KEY` before touching disk. The key is
deliberately **not** `SECRET`: `SECRET` guards sessions and can be rotated,
while the backup key must outlive the shop.

### 2.2 Taking one by hand

```bash
cd backend
python -m app.cli backup
```

Read the output. A warning that no off-site destination is configured means
every generation lives on this machine only. Fix `BACKUP_OFFSITE_ROOT`.

### 2.3 Retention

Configured in `backend/.env`:

```dotenv
BACKUP_ROOT=./backups
BACKUP_OFFSITE_ROOT=/mnt/usb-backups/bunotiq
BACKUP_RETENTION_COUNT=7
BACKUP_RETENTION_DAYS=30
```

A generation is removed when older than the newest 7 **or** older than 30
days, whichever limit is reached first. Unbounded backups fill the disk and
can stop the API and database.

### 2.4 The off-machine copy

A backup on the same disk as the database is not a backup against disk loss.
Point `BACKUP_OFFSITE_ROOT` at a mounted USB disk, network share or synced
folder and confirm the newest file appears there:

```bash
ls -lh /mnt/usb-backups/bunotiq/
```

### 2.5 Verifying

```bash
python -m app.cli verify-backup
```

This opens the newest generation and checks it against its manifest. It
proves the key works and the newest archive is intact.

---

## 3. The restore drill

### 3.1 Running it

```bash
python -m app.cli restore-drill
```

The drill:

1. picks the newest generation,
2. validates the scratch database name and refuses the live database's name,
3. restores the dump into a **scratch** database,
4. verifies row counts, schema version, the audit hash chain and the rows a
   login depends on,
5. leaves the live database untouched.

### 3.2 When it fails

Do not delete the generation or rerun blindly. Check the reported check:
wrong backup key, corrupted archive, schema mismatch, missing attachment
bytes or a row-count mismatch. Treat a failed drill as a serious incident.

---

## 4. Upgrades

### 4.1 The shape of an upgrade

An upgrade is a backup, a preflight, migrations, a verification and a restart
— not a single command. The CLI provides:

```bash
python -m app.cli upgrade
```

It can skip the backup or migrations with `--skip-backup` / `--skip-migrations`
only for a deliberate recovery case, and accepts a restart command with
`--restart`. A failed upgrade reports **which step failed**.

Preflight refuses when the database cannot be reached, is ahead of the code,
or the newest backup does not verify.

### 4.2 Before you start

1. Verify the backup and off-machine copy:
   ```bash
   python -m app.cli verify-backup
   ```
2. Check the schema agrees with the running code:
   ```bash
   python -m app.cli check-schema
   ```
3. Record the current application version and database revision.
4. Tell staff not to start new sales during the short maintenance window.

### 4.3 After the upgrade

```bash
python -m app.cli check-schema
curl http://127.0.0.1:8000/api/v1/readiness
```

Then sign in and ring up one test sale, print it and void it. The current
migration head is `0020_remove_offline`.

---

## 5. Rollback

### 5.1 When

Roll back when an upgrade fails verification, the new build cannot read the
schema, or a release introduces a defect that stops the shop trading.

### 5.2 How

```bash
python -m app.cli rollback --to-version <version> --confirm "roll back the application"
```

The confirmation phrase is required. A rollback restores the previous
application release; if the schema must move back, do it as a deliberate
step only when the migration supports downgrade.

### 5.3 Restoring the live database

A full restore is destructive and needs a deliberate confirmation phrase:

```bash
python -m app.cli restore --generation <file> --confirm "restore the live database"
```

Stop the API first so nothing writes while restoring. Restore only from a
generation that passed `verify-backup`. A legacy database revision can be
removed by `0020_remove_offline` on upgrade.

---

## 6. Incidents

### 6.1 The API or site is down

- Check the API process (`uvicorn app.main:app`) and the frontend process
  (`npm run start`).
- Check `/api/v1/readiness` and `python -m app.cli check-schema`.
- Check the local reverse proxy and `/api` routing if used.
- Check the database is running and credentials match `backend/.env`.

### 6.2 The database is down

Check the local PostgreSQL service and its log. Common causes:

| Message | Meaning |
|---|---|
| `password authentication failed` | Credentials do not match `backend/.env` |
| `could not bind` / `address already in use` | Another PostgreSQL is running |
| `no space left on device` | Disk is full — see §6.5 |
| `database system is starting up` | Wait a few seconds |

There is **no offline mode**: while the database/API is down the till cannot
take sales. Switch to paper and reconcile later.

### 6.3 A terminal cannot reach the API

1. Is the API healthy? `curl http://127.0.0.1:8000/api/v1/readiness`
2. Is the frontend routing `/api` to the API?
3. Is the terminal on the same LAN and can it resolve the shop hostname?
4. Is the terminal clock correct? A wrong clock breaks CSRF checks and can
   look like a permissions problem.

### 6.4 The audit trail does not verify

Use **Audit Logs → Verify** or call
`GET /api/v1/audit-logs/verify` with an authorised session.

> A failed verification is serious. Do not rebuild the chain to make the
> message disappear. Rebuilding is recorded as `audit.chain_rebuilt`, but
> rebuilding over an unexplained failure destroys the evidence. Read the
> trail first, identify what changed, then decide.

### 6.5 The disk is full

- Check free space on the database, backup and attachment volumes.
- Backups are bounded by `BACKUP_RETENTION_COUNT` and
  `BACKUP_RETENTION_DAYS`; confirm those values were not changed.
- Remove only old logs or unused build caches — never delete the database
  WAL files or active backups.

### 6.6 The network is down and the shop needs to trade

The application is **online-only**. The till cannot complete a sale without
the API. Switch to paper, and record sales in the system when the network
returns. Do not tell staff to clear browser data; browser storage only holds
the theme and locale, not sales.

### 6.7 Somebody has been locked out

The lockout is 15 minutes, keyed on the identifier.

```bash
cd backend
python -m app.cli issue-reset-token <email-or-username>
```

There is no email server: the token is printed once, expires in 30 minutes,
and is entered by the staff member on the Forgot password screen.

### 6.8 The owner cannot sign in

```bash
python -m app.cli create-owner --email owner@your-pharmacy.test
```

`create-owner` is idempotent and refuses a second owner. Check the account is
active and the password policy matches `backend/.env` before assuming a
database problem.

---

## 7. Routine checks

### Every day

- [ ] `/api/v1/health` and `/api/v1/readiness` are healthy.
- [ ] The nightly backup completed and the newest generation is off-machine.
- [ ] `verify-backup` passed.
- [ ] The register drawer closes and variances were reviewed.

### Every week

- [ ] Review low-stock and expiry alerts.
- [ ] Check disk free space and the backup directory count.
- [ ] Check that no secrets were committed or placed in logs.

### Every month

- [ ] Run the restore drill and read the output.
- [ ] Review staff accounts, roles and active sessions.
- [ ] Review any audit-chain verification result.

### Every quarter

- [ ] Confirm the backup encryption key is stored safely off-machine.
- [ ] Review dependencies and update `backend/requirements.txt` and
  `frontend/package.json` in a controlled change.
- [ ] Rehearse a rollback and restore on a scratch copy.

---

## 8. What is where

| Path | What it is |
|---|---|
| `backend/.env` | Local database credentials, session secret and backup key |
| `backend/app/cli.py` | Administrative commands |
| `backend/app/config.py` | All settings |
| `backend/alembic/versions/` | Migrations, head `0020_remove_offline` |
| `backend/media/attachments` | Prescription attachments (gitignored) |
| `backend/backups/` | Local backup generations (gitignored) |
| `frontend/src/app/` | Next.js routes |
| `docs/installation-guide.md` | Installing from scratch |
| `docs/staff-guide.md` | For shop staff |
| `docs/security-review.md` | Security review |
| `docs/pilot-deployment.md` | Pilot plan |

### The commands, in one place

```bash
cd backend

# Create the owner (idempotent).
python -m app.cli create-owner --email <email>

# Fill a development database with demo data.
# Development only; refuses when APP_ENV=production.
python -m app.cli seed-demo

# Mint a password-reset token.
python -m app.cli issue-reset-token <identifier>

# Take a backup.
python -m app.cli backup

# Check the newest generation against its manifest.
python -m app.cli verify-backup

# Restore the newest generation into a scratch database and check it.
python -m app.cli restore-drill

# Restore a generation over the LIVE database (destructive; confirmed phrase).
python -m app.cli restore --generation <file> --confirm "restore the live database"

# Check application/database schema agreement.
python -m app.cli check-schema

# Upgrade: backup, preflight, migrations, verify, optional restart.
python -m app.cli upgrade

# Roll back the application with a required confirmation phrase.
python -m app.cli rollback --to-version <version> --confirm "roll back the application"

# Background jobs.
python -m app.cli expire-prescriptions
python -m app.cli generate-notifications
```
