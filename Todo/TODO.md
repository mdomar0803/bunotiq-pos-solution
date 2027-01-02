# TODO

## Frontend Technology Stack

- Next.js 16, React 19, TypeScript 5, Tailwind CSS 4, shadcn/ui, lucide-react
- Shared API client in `frontend/src/lib/api/client.ts`
- Message catalogue in `frontend/src/lib/i18n/` (`en` and `bn`)
- The application is **online-only**

## Backend Technology Stack

- FastAPI, SQLAlchemy 2.x (async), Alembic, asyncpg, Pydantic v2,
  pydantic-settings, PostgreSQL
- Argon2id passwords, opaque server-side sessions, server-enforced RBAC
- Runtime dependencies pinned in `backend/requirements.txt`

## Product Engineering To-Do List

- [x] 1. Project Feature Planning
- [x] 2. Database Planning
- [x] 3. Create the Frontend Design System
- [x] 4. Resolve open decisions (spec §12, DEC-2..DEC-18) — recorded in
  `docs/decisions.md`; DEC-2 and DEC-7's rate remain provisional pending the
  pilot pharmacy
- [x] 5. Finalise ERD, data dictionary and API contracts — `docs/database-erd.html`,
  `docs/data-dictionary.md`, `docs/api-contracts.md`
## Backend To-Do List

- [x] 1. Set Up the Backend Project Structure
- [x] 2. Populate `backend/requirements.txt`
- [x] 3. Phase 1 — Backend foundation: settings from env, PostgreSQL + first
  Alembic migration, structured logging, health/readiness
  - `backend/app/config.py` exposes composable `pydantic-settings` sections.
  - `backend/alembic/versions/0001_initial_schema.py` creates the Config tables
    and seeds the reference rows.
  - `backend/app/core/logging.py` uses structlog with a `ContextVar`-bound
    correlation ID; `backend/app/core/middleware.py` adds security headers and
    correlation IDs.
  - `GET /api/v1/health` and `GET /api/v1/readiness` are live.
  - `backend/app/core/errors.py` holds the error-code registry and the one
    error envelope `{error:{code,message,params,details}}`.
- [x] 4. Phase 2 — Auth & access: staff model, Argon2id, server-side sessions,
  roles and permissions, server-enforced RBAC
  - `backend/app/core/permissions.py` is the single source of truth:
    **63 permissions in 13 groups** plus the five system roles and their
    permission sets.
  - Models include `staff_members`, `roles`, `permissions`, `staff_roles`,
    `role_permissions`, `staff_sessions`, `login_attempts`, `staff_2fa`,
    `audit_logs`, `security_events` and `staff_password_resets`.
  - Passwords use Argon2id; sessions are opaque server-side tokens stored
    hashed in PostgreSQL; permissions are resolved on every request.
  - `python -m app.cli create-owner` bootstraps the first owner.
  - `python -m app.cli issue-reset-token <identifier>` mints a reset token.
- [x] 5. Phase 3 — Catalogue & inventory reads: categories, brands, units,
  forms, manufacturers, medicines, barcodes, batches, expiry, stock levels and
  the stock ledger
- [x] 6. Phase 4 — Online POS slice: search and barcode lookup, FEFO batch
  selection, cart validation, transactional checkout, payments, stock
  movements, receipt, idempotency and concurrency handling
  - `pricing_service` owns the calculation order and rounds once.
  - Checkout is one transaction with row locks and rollback on failure.
  - Posted sales are corrected with new payment, void and return documents.
- [x] 8. Phase 6 — Customers, purchases, prescriptions: customers and groups,
  customer ledger, suppliers, purchase orders, goods receipts creating batches,
  purchase returns, prescription line editor, dispensing linked to sale
- [x] 9. Phase 7 — Finance & reporting: cash register sessions and
  close/variance, expenses, other income, balances, and all seven reports
- [x] 10. Phase 8 — Hardening: backup and restore drill, audit-log integrity,
  printer compatibility, upgrade and rollback, installation and staff guides,
  pilot deployment
- [x] 11. Phase 9 — Closed the eleven specified-but-not-built endpoint gaps and
  the `stock_status=low` filter
  - Wave 1: the `low` filter works on both medicine and stock lists and shares
    one definition with the dashboard.
  - Wave 2: tax rules CRUD and the default-rule rules.
  - Wave 3: pharmacy profile read/write and read-only security policy.
  - Wave 4: stock adjustments, transfers and counts.
  - Wave 5: quotations.
  - Wave 6: notifications and preferences.
  - Wave 7: bank accounts, appearance palette and the tender switch.
  - Wave 8: documentation and cleanup.
- [x] 12. Session credential: JWT token pair (DEC-41) — access 15 min,
  refresh 7 days, both `HttpOnly` cookies; `Authorization: Bearer`
  accepted for non-browser clients; the refresh token stored hashed and
  bound to its `staff_sessions` row, so revocation, rotation and logout
  stay server-authoritative; the frontend silently refreshes and replays
  on an expired access token
  - `backend/app/core/tokens.py` mints and verifies the pair.
  - `POST /auth/refresh` rotates the session; `auth_service.rotate_refresh_token`.
  - `frontend/src/lib/api/client.ts` refreshes once on 401 and retries.

## Frontend To-Do List

- [x] 1. Set Up the Frontend Project Architecture Using Next.js
- [x] 2. Create the Required Files and Folders Based on the Backend API
  Documentation
  - `frontend/src/lib/api/` holds one client module per API group, all over
    the shared typed client in `src/lib/api/client.ts`.
  - `src/hooks/use-resource.ts` holds `useResource` and `useAction`;
    `src/components/ui/resource-state.tsx` holds the loading/empty/error
    surface every page renders through.
- [x] 3. Plan Frontend Sprints and implement all screens
  - 59 pages are wired to the API through `useResource`, `ResourceState` and
    the message catalogue.
  - Every screen renders the server's answer; no fake rows or hardcoded
    reference data remain.
- [x] 4. Extract the message catalogue per module as each module is touched
  - `frontend/src/lib/i18n/en.json` and `bn.json` carry identical key sets;
    the active locale lives in browser local storage and in the staff profile.
  - `frontend/src/components/i18n/message-provider.tsx` provides `useMessages`.

### Frontend Integration Sequence

- [x] 1. Typed API client and common error handler
- [x] 2. Authentication and session handling
- [x] 3. Data fetching hooks for catalogue and list pages
- [x] 4. Replace static category, brand, unit and medicine arrays with API calls
- [x] 5. Loading, empty, error and permission-denied states on every page
- [x] 6. Wire inventory read pages
- [x] 7. Wire create and update forms with server validation
- [x] 8. Build the POS flow against the online API
- [x] 11. Add report APIs and remove hardcoded dashboard metrics
- [x] 12. Extract the message catalogue per module
- [x] 13. Language switcher (`en` + `bn`) via `MessageProvider`

## Known Defects to Fix (spec §16)

All recorded defects are fixed. The remaining online-only scope is:

- [x] POS cart uses `{ medicine_id, batch_id, unit_id, quantity }` and FEFO.
- [x] Post-sale action takes a tender, posts the sale and renders the receipt.
- [x] Tax is resolved server-side; no `TAX_RATE` constant.
- [x] Barcode scanning resolves through `GET /barcodes/lookup`.
- [x] Generic name and dosage form are separate fields.
- [x] Customer-group discount is applied and displayed from the server.
- [x] Administrator holds all 63 permissions; the "All Access" tag is computed.
- [x] Clinical notes are gated by `prescriptions.clinical_notes.view`.
- [x] Every nav item carries the server's permission key.
- [x] Currency is BDT with South Asian grouping and Latin digits.
- [x] `formatDate` / `formatDateTime` format in `Asia/Dhaka`.
- [x] One server-side number allocator mints every business number.
- [x] GRN carries three separate numbers: `grn_number`, `po_number`,
  `purchase_number`.
- [x] All stock adjustment types are supported, including `restock`.
- [x] Sales and purchase returns share one status vocabulary.
- [x] Real Code 128 / EAN-13 barcodes.
- [x] Catch-all 404 page; no "Coming soon".
- [x] Reference-data dropdowns read the whole server set.
- [x] Explicit CORS allowlist.
- [x] Opaque session settings with a required `SECRET`.
- [x] `backend/app/api/routes.py` exports `master_router`.
- [x] API docs disabled in production.
- [x] Append-only guards on audit logs, payments and stock movements.
- [x] Audit hash chain and verification endpoint.

## Current Project Structure

```text
frontend/        Next.js online-only UI
  src/app/       routes
  src/components/ UI, layout, inventory, auth, dashboard, finance, sales,
                  customers, prescriptions, purchases, quotations, reports,
                  settings, staff, legal, i18n
  src/hooks/     use-resource, use-dismiss, use-form-reset
  src/lib/api/   typed client and per-module API modules
  src/lib/i18n/  en.json, bn.json
backend/         FastAPI application
  app/api/       routers and master router
  app/core/      permissions, errors, logging, middleware, crypto, passwords
  app/models/    ORM models
  app/schemas/   Pydantic DTOs
  app/services/  business logic
  app/dependencies/ auth dependencies
  app/workers/   scheduled jobs
  app/demo/      demo data and seed
  alembic/       migrations, head 0020_remove_offline
docs/            product, database, API, decisions, guides
.agents/skills/  pos-checkout, i18n-bangla, security-review
```
