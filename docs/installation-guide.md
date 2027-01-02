# BunotiQ Pharmacy POS — Installation Guide

**For:** the technician installing the shop computer, and the owner of the
pharmacy.

**Version:** 2.2 · **Updated:** 31 December 2026

This guide takes a shop from an empty machine to a working till using the
current repository structure. The application is **online-only**.

---

## 1. What you are building

Three parts run on one local machine:

| Part | Runtime | Role |
|---|---|---|
| **Database** | PostgreSQL 16+ | Authoritative data store. Not exposed to the LAN. |
| **Backend** | FastAPI + Uvicorn | API under `/api/v1`, sessions, RBAC, business rules. |
| **Frontend** | Next.js 16 | The browser UI, served on the same origin or behind a local proxy. |

The API is started with `uvicorn app.main:app`; the frontend with
`npm run dev` for local development or `npm run build` / `npm run start` for
a built install.

### What you need before you start

- A shop computer running Linux, macOS or Windows.
- Python 3.14-compatible environment and a virtual environment tool.
- Node.js 20+ and npm.
- PostgreSQL 16+ installed locally.
- A browser on each terminal that can reach the shop computer over the LAN.
- A receipt printer that supports 58 mm or 80 mm thermal paper, or A4/Letter
  sheet printing.

---

## 2. Getting the code

```bash
cd /path/to/bunotiq-pos-solution
```

The useful top-level entries are:

```text
frontend/   Next.js application
backend/    FastAPI application, Alembic migrations, requirements.txt
docs/       specifications, guides and decision records
Todo/       project status and checklist
```

---

## 3. Configuration

### 3.1 Backend `.env`

Create `backend/.env` — it is gitignored and must never be committed. The
settings are declared in `backend/app/config.py`:

```dotenv
APP_ENV=production
DEBUG=false
ENABLE_API_DOCS=false

DATABASE_USER=bunotiq
DATABASE_PASSWORD=replace-with-a-strong-password
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
DATABASE_NAME=bunotiq_pos

# Required. Signs the session token pair and guards the server-side
# refresh store. At least 32 characters. Changing it signs everybody out.
# Never commit this.
SECRET=replace-with-a-long-random-secret

# Required for backups. Deliberately different from SECRET.
BACKUP_ENCRYPTION_KEY=replace-with-a-different-long-random-key

# Same-origin LAN URL(s) of the frontend, comma-separated.
# For Vercel/cross-origin hosting this is the deployed frontend origin,
# e.g. https://bunotiq.vercel.app (no trailing slash).
CORS_ORIGINS=http://127.0.0.1:3000

# Cross-origin deployments (frontend and API on different sites, such as
# Vercel calling an API on another domain) also set:
# SESSION_COOKIE_SAMESITE=none
# CSRF_COOKIE_SAMESITE=none
# `Secure` is forced automatically when either is `none`.

# Where prescription attachments are stored, outside the web root.
ATTACHMENT_ROOT=./media/attachments

# Optional backup settings.
BACKUP_ROOT=./backups
BACKUP_OFFSITE_ROOT=/mnt/usb-backups/bunotiq
BACKUP_RETENTION_COUNT=7
BACKUP_RETENTION_DAYS=30
```

Notes:

- `SECRET` has no default; a missing secret is a startup error.
- In `APP_ENV=production`, the session cookie is forced `Secure`; serve the
  app over HTTPS or through a TLS-terminating local proxy.
- `CORS_ORIGINS` is an explicit allowlist — never use `*`.
- PostgreSQL must listen on loopback only; only the API connects to it.

### 3.2 Frontend API routing

There are two supported layouts:

**Same origin (default).** In development, `frontend/next.config.ts` rewrites
`/api/v1/*` to `http://127.0.0.1:8000/api/v1/*`, so the browser sees one
origin. For a built install, route `/api/*` to the FastAPI process through the
same local reverse proxy or same-origin server. Cookies stay first-party with
`SameSite=Lax`.

**Separate API origin (for example frontend on Vercel).**

1. Deploy the API on HTTPS and remember its origin, for example
   `https://api.your-pharmacy.com`.
2. Backend environment:
   - `APP_ENV=production`
   - `CORS_ORIGINS=https://your-frontend.vercel.app` (comma-separate any
     preview/custom domains; exact origins, no trailing slash)
   - serve the API over HTTPS so the forced `Secure` cookies are accepted.
3. Frontend environment (Vercel → Project → Settings → Environment Variables),
   for Production and Preview:
   - `NEXT_PUBLIC_API_BASE=https://api.your-pharmacy.com/api/v1`
   - redeploy after changing it — Next.js reads it at build time.
4. Next.js proxies the browser's same-origin `/api/v1/*` requests to that API
   server-side. The browser never calls the API origin directly, so the
   session cookie is first-party and works in private/incognito windows and
   browsers that block third-party cookies. The CSP stays `'self'` only.

The explicit `SESSION_COOKIE_SAMESITE=none` and `CSRF_COOKIE_SAMESITE=none`
settings remain available for deployments that deliberately call the API
directly cross-origin instead of using the proxy. Either way, the session
cookie stays `HttpOnly`; the frontend receives the CSRF token in the
login/session response body and keeps it in memory.

---

## 4. Installing

### 4.1 PostgreSQL

Create the database and role, then keep PostgreSQL local:

```sql
CREATE ROLE bunotiq LOGIN PASSWORD 'replace-with-a-strong-password';
CREATE DATABASE bunotiq_pos OWNER bunotiq;
```

Do not publish port 5432 to the LAN.

### 4.2 Backend dependencies and migrations

```bash
cd backend
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows:
# .venv\Scripts\activate

pip install -r requirements.txt
alembic upgrade head
```

The migration head is `0020_remove_offline`. It is safe on a clean database
and upgrades an older database to the current schema.

### 4.3 Create the owner account

```bash
python -m app.cli create-owner --email owner@your-pharmacy.test
```

The command prompts for a password (or reads `BUNOTIQ_OWNER_PASSWORD`) and
validates the password policy. It is idempotent and refuses a second owner.

For a staff password reset where there is no email server:

```bash
python -m app.cli issue-reset-token <email-or-username>
```

The token is printed once and expires in 30 minutes.

### 4.4 Start the API

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Check it:

```bash
curl http://127.0.0.1:8000/api/v1/health
curl http://127.0.0.1:8000/api/v1/readiness
```

`/health` confirms the process is up; `/readiness` confirms the database and
schema are reachable and aligned.

### 4.5 Build and start the frontend

```bash
cd ../frontend
npm install
npm run build
npm run start
```

For local development use `npm run dev` instead. Open the frontend URL,
sign in as the owner, and confirm the dashboard loads.

### 4.6 Backups and the restore drill

The backup commands are built into the API CLI:

```bash
cd backend
python -m app.cli backup
python -m app.cli verify-backup
python -m app.cli restore-drill
```

Schedule them with the operating system's scheduler (Task Scheduler on
Windows, cron/systemd timers on Linux/macOS). The schedule is local
configuration; the repository has no crontab template.

Keep a copy of `BACKUP_ENCRYPTION_KEY` off the shop computer. Point
`BACKUP_OFFSITE_ROOT` at a mounted USB disk, network share or synced folder.
The retention policy keeps the newest 7 generations and discards generations
older than 30 days.

> A backup that has never been restored is not a verified backup. Run the
> restore drill before the shop opens and read its output.

### 4.7 Browser and printer setup

- Use a current Chromium, Firefox or Edge browser.
- Allow printing and set the printer as the default for the terminal.
- Paper sizes supported by the receipt component: `thermal-58`, `thermal-80`,
  `a4`, `letter`. The paper size is a setting in Settings → Invoice.
- The application is online-only. If the network is down the screen shows a
  retryable failure; switch to paper until the connection returns.

---

## 5. First checks

1. Sign in as the owner.
2. Open **Settings → Pharmacy**, **Business**, **Invoice**, **Tax** and
   **Payment** and set the shop's real details. `tax_rules` starts empty, so
   the shop charges zero tax until a default sales rule is created.
3. Add the reference data and real medicines in **Inventory**.
4. Add staff on **Staff** and assign roles.
5. Ring up one sample sale, print the receipt, then void it so it does not
   remain in the books.
6. Run `python -m app.cli backup` and `python -m app.cli verify-backup`, then
   confirm the off-machine copy exists.
7. Run `python -m app.cli restore-drill` and confirm every check passes.

---

## 6. When something is wrong

| Symptom | What to check |
|---|---|
| The site does not open | Is the frontend process running? Is the local proxy routing `/` and `/api`? |
| The API will not start | Is `SECRET` set? Are the `DATABASE_*` values correct? Check the startup log. |
| Sign-in fails | Is the owner created? Is the account active? Is the clock correct? |
| The database is unreachable | Is PostgreSQL running locally? Does the role/password match `backend/.env`? |
| The screen says the server cannot be reached | Check the API process and the same-origin `/api` route. |
| The receipt does not print | Check the browser print dialog, selected printer and paper size. |
| The audit trail does not verify | Do not rebuild it blindly. Read the trail first; use the runbook §6.4. |

---

## 7. What is where

| Path | What it is |
|---|---|
| `backend/app/config.py` | All environment settings |
| `backend/.env` | Local secrets and database settings (gitignored) |
| `backend/requirements.txt` | Runtime Python dependencies |
| `backend/app/cli.py` | `create-owner`, `seed-demo`, reset tokens, backup/restore, schema checks |
| `backend/alembic/versions/` | Migrations, head `0020_remove_offline` |
| `frontend/src/app/` | Next.js routes |
| `frontend/src/lib/api/client.ts` | Shared browser API client |
| `frontend/public/` | `favicon.svg` |

---

## 8. Checklist

- [ ] PostgreSQL running locally, not exposed to the LAN
- [ ] `backend/.env` created with unique `SECRET` and `BACKUP_ENCRYPTION_KEY`
- [ ] `alembic upgrade head` run (`0020_remove_offline`)
- [ ] Owner account created and password stored safely
- [ ] `/api/v1/health` and `/api/v1/readiness` healthy
- [ ] Frontend built and served on the same origin as `/api`
- [ ] Backup, verify and restore drill pass
- [ ] Off-machine backup destination contains a generation
- [ ] Pharmacy profile, business, invoice, tax and payment settings set
- [ ] Sale completed and voided
- [ ] Staff trained on sign-in, till, returns, stock and what to do when the
  network is down
