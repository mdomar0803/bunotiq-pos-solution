# AGENTS.md — BunotiQ Pharmacy POS

Working rules for coding agents in this repository. Read
`docs/product-specifications.md` before implementing anything — it is the
authoritative project reference.

---

## The project in one paragraph

A pharmacy point-of-sale system for a single pharmacy in Bangladesh. Next.js
frontend, FastAPI backend, PostgreSQL. The product is the counter workflow:
**search/scan → select batch → cart → validate → payment → deduct stock →
receipt**. Batches, expiry, stock movements and an auditable money trail are
core domain concepts, not extensions.

The application is **online-only**. The original offline-first architecture
(service worker, IndexedDB, outbox, sync engine, device trust and provisional
receipts) has been removed.

Three invariants govern every decision:

1. **Exactly-once** — a sale, payment or request takes effect once, even under
   retry, timeout or double submission.
2. **Immutable intent** — what the user saw is what gets recorded.
   Corrections are new transactions, never edits.
3. **No silent loss** — nothing disappears without a human seeing it.

---

## Current state

- `frontend/` — the complete UI wired to the API: 59 pages, the design system,
  the `en`/`bn` message catalogue, and the shared API client.
- `backend/` — FastAPI app, async SQLAlchemy, Alembic, PostgreSQL, 63
  permissions in 13 groups, opaque server-side sessions, server-enforced RBAC,
  and all built modules (catalogue, stock, sales, customers, purchasing,
  prescriptions, finance, reports, quotations, notifications, settings).
  The schema head is `0020_remove_offline`.
- **Tests** — there is currently no test suite in the working tree. When
  adding tests, backend integration tests must run against PostgreSQL, never
  SQLite.

Do not assume a feature exists because a screen for it exists.

---

## Repository layout

```
frontend/src/app/(auth)|(dashboard)|   routes
frontend/src/components/ui/            shared UI primitives
frontend/src/components/inventory/     data-table, modal, toolbar, status-badge
frontend/src/components/layout/        app-shell, sidebar, topbar, nav-data
frontend/src/components/i18n/          message-provider
frontend/src/lib/api/                  typed client (client.ts) and per-module API modules
frontend/src/lib/                      format.ts, validators.ts, utils.ts, chart.ts
frontend/src/lib/i18n/                 en.json, bn.json, the catalogue

backend/app/main.py        app factory, CORS, /media mount
backend/app/config.py      pydantic-settings
backend/app/api/routes.py  exports master_router; per-module routers in api/routers/
backend/app/api/routers/   one router per module (health, auth, sales, …)
backend/app/core/          errors, logging, middleware, permissions, crypto, passwords
backend/app/database/      session.py exports SessionDep
backend/app/models/        ORM models
backend/app/schemas/       Pydantic DTOs (common.py envelopes)
backend/app/services/      business logic
backend/app/dependencies/  auth dependencies
backend/app/workers/       scheduled jobs
backend/app/demo/          demo dataset and seed
backend/alembic/           migrations; env.py wired to Base.metadata
```

---

## Rules

### Architecture

- **Business logic lives in `services/`.** Route handlers authenticate,
  validate, call a service, return a response. No business rules in handlers,
  no business rules in SQLAlchemy event hooks.
- **The frontend is the contract.** When the backend and a page disagree about
  a field, value or vocabulary, the spec's §16 gap list wins, then the page,
  then the backend. Update the page when the spec says it is wrong.
- **Do not replace the design system.** Reuse `data-table.tsx`, `toolbar.tsx`,
  `modal.tsx`, `status-badge.tsx`, `row-menu.tsx`, `pagination.tsx`,
  `summary-card.tsx`. Preserve 4–5px radii, hairline rules, flat panels.
- **`Modal` accessibility is already correct** — `role="dialog"`,
  `aria-modal`, focus trap, focus restoration, body scroll lock. Do not
  regress it.
- **New models must be imported in `alembic/env.py`**, or autogenerate will
  silently miss them.
- Use `SessionDep` from `app/database/session.py` in every handler.
- Runtime dependencies are pinned in `backend/requirements.txt`.

### Money, stock and time

- **Never use float for money.** `NUMERIC(14,2)` in the database. Rates
  `NUMERIC(7,4)`, quantities `INTEGER` — whole units, never fractional. Not
  in Python, not in TypeScript.
  JavaScript arithmetic is display-only.
- **The server is the sole authority** on price, discount, tax and totals.
  Client-sent values are ignored and recomputed — never compared, never
  trusted.
- Calculation order is fixed and identical on the server, in the receipt and
  in reports:
  `unit price → line discount → tax base → tax → line total → invoice discount → rounding → grand total`.
- Rounding is applied **once**, at that defined point.
- Sellable stock is `quantity_on_hand − quantity_reserved`. Negative stock is
  prevented at the **database** level.
- Posted `sales`, `sale_payments`, `stock_movements`, `customer_transactions`
  and `audit_logs` are **immutable**. Corrections are reversals or new
  transactions.
- Timestamps are UTC `TIMESTAMPTZ`. Business dates are `DATE` in
  `Asia/Dhaka`.
- Transaction lines carry **snapshots**: medicine name, generic, batch number,
  expiry, unit, cost, price, tax rate, discount. A later price change must
  never alter a historical invoice or its COGS.

### API

- Versioned REST under `/api/v1`. Pagination on every list endpoint.
- **The API never sends display strings.** It returns stable lowercase status
  codes (`posted`, `active`, `partially_dispensed`) and machine-readable error
  codes. The frontend renders codes through the message catalogue. No stack
  traces, no ORM objects dumped wholesale — use explicit Pydantic field lists.
- Error shape:
  ```json
  { "error": { "code": "batch.expired", "message": "...",
               "params": {}, "details": [] } }
  ```
- `Idempotency-Key` on checkout, payments, returns, adjustments, transfers
  and stock writes. The server must actually store and check it.
- Enforce permissions on **every** protected endpoint. The frontend permission
  matrix is a UI aid only. A route without a permission dependency is a
  finding.
- Return **403** for denied access, not a 404 used as cover — unless hiding
  existence is a deliberate PHI decision, documented per route.
- No SQL string interpolation. Bind parameters only.
- CORS is an explicit allowlist. Never `*`.

### Frontend

- **The server owns business data.** Replace hardcoded arrays with API calls
  as each module is touched. No hardcoded reference data in components —
  categories, brands, units, payment methods and tax rules come from the API.
- **Cart state is transient UI state** — keep it in the page/component, not in
  browser storage. No server entity is duplicated in local storage.
- Total calculation lives in **exactly one place**.
- Every data-bearing screen shows its states: loading, empty, failed (with
  retry) and permission denied.
- The screen only reports a sale complete after the server confirms it.
- Use `cn` from `@/lib/utils`. Do not reimplement class merging.
- Currency is **BDT**, not USD, with a locale-aware formatter in
  `lib/format.ts`.

### Security

- Passwords: **Argon2id**. Never bcrypt, MD5, SHA-1 or plaintext.
- **Opaque server-side sessions** in PostgreSQL. Not self-signed JWTs. Store a
  hash of the token, not the raw token.
- Cookies: `HttpOnly`, `Secure` under HTTPS, `SameSite=Lax`. CSRF protection
  on cookie-authenticated writes — double-submit token plus `SameSite`.
- Session id rotates on login **and** on privilege change. Sessions revoked
  when a staff member is disabled or their role changes.
- No PHI in logs, URLs or client storage beyond the documented minimum.
- Clinical notes, attachments and prescription images are **never cached in
  the browser**. Attachments live outside the web root and access is logged.
- Do not weaken the CSP in `frontend/next.config.ts`.
- Secrets never in the repository, `.env` files, build args or logs. Never
  commit `backend/.env`.

### Testing

- Tests are mandatory for changes to money, inventory and dispensing logic.
- Backend integration tests run against **PostgreSQL**, not SQLite.
- Required backend cases: transaction rollback leaves zero rows; concurrency
  (two terminals, final unit, exactly one succeeds); idempotency; tampering
  (client price/total changes nothing); expiry blocking; FEFO splitting;
  discount capping; migration from clean and previous schema.
- Frontend: cart and checkout, barcode search, screen states, print layouts at
  all four paper widths, Bangla rendering with no clipping, message-catalogue
  key parity.

### i18n

- Two locales only: `en` and `bn`. Every user-facing string lives in the
  message catalogue. Zero hardcoded UI text in components.
- `en.json` and `bn.json` must have identical key sets. Keep both bundles in
  sync when adding or removing a key.
- Bangla: Latin digits, South Asian number grouping, Latin script for
  medicine names, SKUs, batch and invoice numbers.
- Self-host the Bangla font — do not rely on a CDN.
- Machine translation is a first pass only; every key is reviewed by a native
  speaker before the module ships.

---

## Skills

Three project skills in `.agents/skills/` are **normative** for their domains.
Read them before working in the area.

| Skill | Covers |
|---|---|
| `pos-checkout` | Cart, pricing, transaction, receipt behaviour |
| `i18n-bangla` | Message catalogue, locale routing, Bangla typography |
| `security-review` | Auth, sessions, RBAC, PHI, deployment checks |

When the spec and a skill disagree, the skill wins on its own domain — and
update the spec in the same change.

---

## Working agreements

- **Read before you write.** Understand the existing file first. Do not
  rewrite a page that already matches its spec.
- **One concern per change.** Do not refactor surrounding code while fixing a
  bug.
- **Do not add features beyond the request.** No speculative abstractions, no
  half-finished implementations. Three similar lines beat a premature helper.
- **Do not add error handling for impossible cases.** Trust internal code and
  framework guarantees. Validate at system boundaries only.
- **Delete unused code completely.** No renamed variables, no re-exports, no
  `// removed` comments.
- **Update the spec in the same change** when you fix something it describes
  incorrectly, or when you settle a decision in §12.
- **Never commit secrets, `.env` files, `node_modules`, `.venv` or build
  output.** Verify `.gitignore` covers them before committing.
- **Write commits that explain why**, not what. One logical change per commit.

---

## Order of work

Follow the roadmap in `docs/product-specifications.md` §13. The phases are
gated: **no phase completes until its deliverable is proven by the tests.**
Phases 0 through 9 are complete. The application is online-only; the original
Phase 5 offline architecture was removed and the migration head is
`0020_remove_offline`.

Resolving an open decision from §12 is Phase 0 work and blocks the phase that
depends on it. Record the decision in the spec and remove it from the open
list.

**Phase 0 is complete.** DEC-1…DEC-18 are resolved — the rules are in spec
§12, the reasoning and the "blocks" column are in `docs/decisions.md`. Two are
**provisional**, pending the pilot pharmacy: DEC-2 (terminal count) and
DEC-7's tax rate. DEC-1 (offline conflict policy) is superseded by the
online-only architecture.

---

## Reference

| I need | Look at |
|---|---|
| What a field/table is | spec §4, `docs/database-planning.md` |
| Every column, typed and constrained | `docs/data-dictionary.md` |
| How the tables relate | `docs/database-erd.html` |
| Why something is decided that way | `docs/decisions.md` |
| How checkout behaves | spec §5, then `.agents/skills/pos-checkout/` |
| Which permission gates a route | spec §6, `backend/app/core/permissions.py` |
| Endpoint shapes | spec §7, then `docs/api-contracts.md` |
| Error codes the API returns | `docs/api-contracts.md` §1.7 |
| Bangla/localisation rules | spec §9, then `.agents/skills/i18n-bangla/` |
| Security requirements | spec §10, then `.agents/skills/security-review/` |
| Known broken things | spec §16 |
| Where to put new code | spec §3, and this file |
