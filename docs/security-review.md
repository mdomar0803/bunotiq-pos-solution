# Security review — Phase 8 (updated for online-only)

**Scope:** `backend/app` in full, with the hardening work for audit-log
integrity, backup and restore drill, and the online-only permission and
session model.

**Date:** 7 December 2026 · **Updated:** 31 December 2026
**Reviewer:** Phase 8 implementation
**Verdict:** **PASS** for the remaining online-only scope. Findings that
concerned the removed offline/device architecture are marked removed rather
than pending.

---

## 1. What was reviewed

The review covers the system that handles **patient health information**
and **money**. Every field is treated as sensitive.

The rules come from `.agents/skills/security-review/SKILL.md`:

| Group | What it asks |
|---|---|
| Authentication & session | Argon2id, opaque server-side sessions, hashed tokens, secure cookies, rotation, expiry, revocation, rate limiting, no hardcoded credentials |
| Authorization (RBAC) | Every route has a permission check; the frontend matrix is a UI aid only; clinical notes are checked separately from prescriptions; object-level checks; permission keys are real |
| PHI & sensitive data | Attachments outside the web root and behind an authorising endpoint, with an access log; explicit response field lists; no PHI in logs, URLs or client storage |
| Money & stock integrity | No floats for money; the server recalculates every total; atomic commits; row locks on stock; database-level protection against negative stock; immutability; idempotency keys; FEFO; rounding defined once |
| Injection, XSS, CSRF | No SQL string interpolation; no `dangerouslySetInnerHTML`; CSRF on cookie-authenticated writes; an explicit CORS allowlist; validated uploads and path parameters |
| Online-only & idempotency | No local sale queue or provisional receipt; retried mutations carry a stable `Idempotency-Key`; network failures are shown as retryable errors |
| Dependencies, secrets, configuration | No secrets in the repo; `.gitignore` covers them; pinned dependencies; the database not exposed; debug off in production; health endpoints leak nothing |

The offline sync/device trust architecture was removed by migration
`0020_remove_offline`; the service worker, IndexedDB/Dexie stores, outbox,
sync endpoints and device endpoints are absent from the current tree.

---

## 2. Findings

### 2.1 Critical — fixed

#### C-1 · The audit chain rebuild was never committed

**File:** `backend/app/api/routers/audit.py`

`POST /api/v1/audit-logs/verify/rebuild` ran the rewrite inside the request's
transaction and returned. The session closed, the transaction rolled back,
and the chain's hashes were exactly as they were before the rebuild while the
response told the operator the chain was intact.

**Fixed by** committing in the route after the rewrite and after the
`audit.chain_rebuilt` row is written. Any restored test suite must read the
result from a **separate connection**.

#### C-2 · An unencrypted backup script (historical; file removed)

The old `backend/docker/backup/backup.sh` bypassed the encrypted backup
service and wrote an unencrypted dump on the host. That script is not in the
current tree. The supported path is `python -m app.cli backup`, which seals
every generation with `BACKUP_ENCRYPTION_KEY`.

#### C-3 · The scratch database's name was interpolated unchecked

**File:** `backend/app/services/restore_drill.py`

The drill drops and creates a scratch database by name, and a name from
`BACKUP_DRILL_DATABASE` containing a quote could break out of the quoted
identifier. A mistyped name equal to the live database could drop the
pharmacy's records.

**Fixed by** `_validate_scratch_name()`, which requires a plain identifier
(`^[a-z_][a-z0-9_]{0,62}$`) and refuses the live database's own name before
anything is read or dropped.

### 2.2 High — fixed

#### H-4 · The tenders the till accepts were readable by any staff member

**File:** `backend/app/api/routers/sales.py`

`GET /api/v1/payment-methods` declared no permission. The tenders are the
shop's own configuration.

**Fixed by** gating it on `sales.access`, the right to open the point of
sale.

#### H-5 · The role and permission catalogue was readable by any staff member

**File:** `backend/app/api/routers/roles.py`

`GET /api/v1/roles`, `GET /api/v1/permissions` and `GET /api/v1/roles/{id}`
declared no permission.

**Fixed by** `settings.view_roles`. Reading the catalogue is separated from
changing it (`settings.manage_roles`). The frontend reads the catalogue from
`GET /permissions` at runtime rather than compiling a copy.

#### Removed with the offline architecture

The earlier device-list, device-registration, sync-status and session-to-
device findings (H-1, H-2, H-3, H-6 and M-3) concerned routes and tables that
are gone. `devices.*` and `sync.*` keys were removed from the permission
catalogue by migration `0020_remove_offline`; the catalogue is now **63
permissions in 13 groups**.

### 2.3 Medium — fixed

#### M-2 · The audit rebuild needed the right to write but not the right to read

`POST /api/v1/audit-logs/verify/rebuild` required `audit_logs.verify` but
not `audit_logs.view`. It now requires both, so a manager who may rewrite
the evidence's hashes can also read the evidence.

#### M-4 · The origin was not checked on state-changing requests

**File:** `backend/app/core/middleware.py`

CORS alone does not stop a non-browser client, and a browser sends `Origin`
on cross-site writes. `OriginCheckMiddleware` refuses a state-changing
request whose `Origin` is not on the allowlist with `auth.origin_refused`.

#### M-5 · Free-text reasons could carry patient details into the audit trail

**File:** `backend/app/core/logging.py`

`redact_reason()` strips patient-identifying content from a free-text reason
before it reaches the audit trail.

#### M-6 · Uploaded filenames were used unsanitised

**File:** `backend/app/services/attachment_service.py`,
`backend/app/api/routers/prescriptions.py`

Filenames are stripped of non-printables, quotes and path separators,
truncated and never used as a path. The `Content-Disposition` header carries
a quoted name and an RFC 5987 encoded name.

#### M-7 · The backup generation and its off-site copy were world-readable

**Files:** `backend/app/workers/backup.py`,
`backend/app/services/backup_service.py`

Both now `chmod 0600` before the file is moved into place.

#### M-8 · The backup key had no minimum length

`BACKUP_ENCRYPTION_KEY` must be at least 20 characters.

### 2.4 False positives — recorded, not "fixed"

- *"The drill's table count is built by string interpolation."* It is not:
  `restore_drill` looks each table up in `CHECKED_MODELS` and counts through
  SQLAlchemy's `func.count`. Only the database name needed validating, and it
  is (C-3).
- *"The route's `dependencies=` list may be ignored."* It is not. FastAPI
  resolves route `dependencies=` before parameter dependencies.

### 2.5 Low — open, with a recommendation

| # | Finding | Recommendation |
|---|---|---|
| L-1 | The audit chain rebuild is not atomic with the trigger that computes it. | Take an exclusive table lock for the rebuild so the rewrite is atomic against the trigger. |
| L-2 | Login lockout is keyed on the identifier alone, so an attacker can lock a colleague out. | Key on identifier and source IP; never lock the owner out of a local install. |
| L-3 | The frontend has no Zod; forms rely on Pydantic at the boundary. | Add frontend schema validation for money and patient forms. |
| L-4 | Health endpoints report dependency health to unauthenticated callers. | Acceptable locally; restrict at the proxy if ever reachable from the internet. |

---

## 3. Automated route check (historical script removed)

Phase 8 added `backend/scripts/security_check.py` to walk the route table and
check protection, permission declarations, CSRF on writes, permission-key
validity, committed secrets and SQL interpolation. That script and the CI
workflow are **not present in the current tree**.

The rule still applies and must be checked in review:

1. every route outside the short public allowlist depends on the
   authenticated user;
2. every protected route declares a real permission from
   `backend/app/core/permissions.py` (except self-service routes acting only
   on the caller's own account, and the reports route whose permission comes
   from the report kind);
3. every cookie-authenticated state-changing route requires the double-submit
   CSRF token;
4. no route uses a dynamically missing permission key or silently drops an
   immutable field;
5. secrets stay out of the repository and logs.

When tests are restored, the route-audit and regression cases listed in the
previous review remain the expected coverage: audit integrity and rebuild
persistence, backup/restore drill, route permissions and permission-catalogue
seeding.

---

## 4. What was verified

The Phase 8 review verified the running application with ruff, mypy, pytest,
a migration round-trip and the security check script. The **current working
tree has no test suite or script directory**, so those commands are not
available as-is. The migration history now ends at
`0020_remove_offline`, the catalogue is 63 permissions in 13 groups, and the
seeded migration `0013` now covers the remaining `settings.view_roles` key.

The current review confirms by inspection that:

- no `devices`, `sync`, `device_data_scopes` or `sync_cursors` tables,
  routers, models, schemas or services remain in `backend/app`;
- no `device_id` columns remain in models or frontend API types;
- no service-worker, offline UI, IndexedDB or sync code remains in
  `frontend/src`;
- no route under `/api/v1/sync` or `/api/v1/devices` is registered;
- secrets continue to be read only from environment settings with no
  defaults, and `backend/.env` is gitignored.

---

## 5. What a review cannot do

A review is a snapshot and does not run the system. A route can pass every
check and still be wrong — a permission checked against the wrong thing, a
missing object-level check, a transaction that does not cover what it should.
Those are found by a restored **test suite** and by reading the code. The
review catches the class of mistake that is hard to see: **the route that
forgot its guard entirely.**
