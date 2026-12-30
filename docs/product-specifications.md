# BunotiQ Pharmacy POS — Project Reference

**Version:** 1.3 · **Updated:** 31 December 2026

The working reference for building BunotiQ. It states what must be true, not
how every screen looks. Detail lives in the code and the three project skills
(`.agents/skills/`).

**Decisions.** Phase 0 is complete — DEC-1 … DEC-18 are resolved. §12 states
the rules; `docs/decisions.md` records the reasoning and what each decision
blocks.

---

## 1. What this is

A point-of-sale, inventory, purchasing, dispensing, customer and finance system
for a single pharmacy in Bangladesh.

**The counter workflow is the product:**

```
search / scan → select batch → add to cart → validate → take payment
→ deduct stock → print receipt
```

This is not generic retail POS. Batches, expiry, stock movements, dispensing
history and an auditable money trail are core domain concepts.

### The three invariants

Every rule below serves one of these. A feature that cannot be reconciled with
them is out of scope.

1. **Exactly-once** — a sale, payment or request takes effect once, even
   under retry, timeout or double submission.
2. **Immutable intent** — what the cashier saw is what gets recorded.
   Corrections are new transactions, never edits.
3. **No silent loss** — nothing disappears without a human seeing it.

### Current state

| Layer | State |
|---|---|
| `frontend/` | **Wired against the API.** 59 pages, design system, every screen reading the server's answer. The catalogue holds **1351 keys** in two locales. |
| `backend/` | **Built.** FastAPI, async SQLAlchemy, Alembic at head `0020_remove_offline`, PostgreSQL 16. 63 permissions in 13 groups. |
| Database | **Built schema:** 69 ORM tables (including `audit_chain_state` and the other internal/audit tables). |
| Auth | Opaque server-side sessions, Argon2id, server-enforced RBAC on every route, CSRF, 2FA. |
| Tests | No test suite is present in the current working tree. |
| i18n | `en` and `bn`, identical key sets and placeholders. |
| Architecture | **Online-only.** No service worker, IndexedDB/Dexie, outbox, sync engine, device trust or offline UI. |

**What was left to build, and what closed it.** Nothing in the
specified scope is missing an endpoint now. Eleven areas were specified
by the features but not built by the backend; all eleven were closed
across Phase 9, and the register of what each one serves now is in
`docs/api-contracts.md` §19, under **DEC-33**. The **`stock_status=low`
filter** was closed in Wave 1 — it works on `GET /medicines` and
`GET /stock`, and an unrecognised value is a `422` rather than a filter
that quietly returns everything (F-129). The **tax rules** were closed in
Wave 2, and in the same wave the **pharmacy profile**
(`GET`/`PATCH /api/v1/settings/pharmacy`) and the **security policy**
(`GET /api/v1/settings/security`, read-only — the policy is enforced in
code, so a client toggle would not change it; see DEC-36). The **three
stock writes** were closed in Wave 4 — the adjustments, the transfers and
the counts now have their endpoints and their screens (DEC-37). The
**quotations** were closed in Wave 5 — the priced draft now has its eight
routes, its two tables and its screen (DEC-14). The **notifications** and
their **preferences** were closed in Wave 6 — the per-person inbox, its
generator and its six routes are live, and the top bar's bell and the
Notifications page now read the same endpoint (F-86). The **last three**
were closed in Wave 7 — the **bank account details**
(`GET`/`POST /api/v1/settings/bank-accounts`,
`PATCH`/`DELETE /api/v1/settings/bank-accounts/{id}`), the **appearance
palette** (`GET`/`PUT /api/v1/settings/appearance`) and the **tender
switch** (`PATCH /api/v1/payment-methods/{id}`) (DEC-39).

**No screen is left reporting a missing endpoint.** The frontend's own
`UNAVAILABLE_ENDPOINTS` map was emptied in Wave 7 and deleted in Wave 8,
along with the `UnavailablePanel` component and its
`common.notAvailableInThisBuild` message in both locales. DEC-33 is
**obeyed**, not revisited: every gap panel was replaced by a real screen
that reads the server's answer.

---

## 2. Stack

### Frontend — preserve

Next.js 16 App Router · React 19 · TypeScript 5 · Tailwind CSS 4 ·
shadcn/ui · lucide-react · `cn` package. Security headers and CSP already set
in `next.config.ts` — do not weaken them.

**Not installed:** TanStack Query, Redux Toolkit, Dexie, Zod, next-intl, a
test runner. The app uses `useResource` / `useAction` and local component
state instead.

### Backend — extend the existing skeleton

FastAPI · SQLAlchemy 2.x async · Alembic · asyncpg · Pydantic v2 ·
pydantic-settings · Argon2id · server-side opaque sessions · PostgreSQL 16+.
Ruff and mypy are declared in `requirements.txt`; the current tree has no test
harness.

### Database

PostgreSQL 16+. Authoritative. On the pharmacy's own machine. Never exposed to
the LAN — only the API connects to it.

---

## 3. Repository layout

```
bunotiq-pos-solution/
├── frontend/                    # Next.js app — the design contract
│   ├── src/app/                 # routes; (auth) | (dashboard) | legal
│   ├── src/components/
│   │   ├── ui/                  # shared UI primitives
│   │   ├── inventory/           # data-table, modal, toolbar, status-badge
│   │   ├── layout/              # app-shell, sidebar, topbar, nav-data
│   │   ├── dashboard/ staff/ sales/ inventory/ purchases/
│   │   ├── customers/ prescriptions/ finance/ reports/ settings/ auth/
│   │   ├── quotations/ receipt/ legal/ i18n/
│   │   └── staff/permission-group.tsx # RBAC groups, read from the server
│   ├── src/lib/
│   │   ├── api/client.ts        # shared typed API client
│   │   ├── api/*.ts             # one client module per API group
│   │   ├── i18n/                # en.json, bn.json, index.ts
│   │   └── format.ts validators.ts utils.ts chart.ts
│   ├── src/hooks/               # use-resource, use-dismiss, use-form-reset
│   └── public/                  # favicon.svg, theme-init.js
├── backend/                     # FastAPI
│   ├── app/
│   │   ├── main.py              # app factory, CORS, /media mount
│   │   ├── config.py            # pydantic-settings
│   │   ├── api/routes.py        # master_router
│   │   ├── api/routers/         # per-module routers
│   │   ├── core/                # permissions, errors, logging, middleware, crypto
│   │   ├── database/session.py  # async engine, SessionDep
│   │   ├── models/              # ORM models
│   │   ├── schemas/             # Pydantic DTOs
│   │   ├── services/            # business logic
│   │   ├── dependencies/        # FastAPI auth dependencies
│   │   ├── workers/             # scheduled jobs
│   │   └── demo/                # demo dataset + seed
│   ├── alembic/                 # migrations (env.py wired to Base.metadata)
│   ├── alembic.ini
│   └── requirements.txt         # runtime pins
├── docs/product-specifications.md   # this file
├── .agents/skills/              # pos-checkout, i18n-bangla, security-review
└── AGENTS.md                    # working rules for agents
```

> **Deployment layout.** The repository currently contains the application
> source, migrations, requirements and documentation. There is no Docker or
> reverse-proxy directory in the current tree. Run PostgreSQL locally, start
> FastAPI with `uvicorn app.main:app`, and build/serve the frontend with
> `npm run build` / `npm run start`, routing `/api/*` to the same origin as the
> frontend so the session cookie remains first-party.

### Backend conventions

- `app/api/routes.py` exports `master_router`; per-module routers live in
  `app/api/routers/` and are included there.
- `app/database/session.py` exports `SessionDep` — use it in every handler.
- `alembic/env.py` already reads `Base.metadata`. **New models must be
  imported in `env.py` or autogenerate will miss them.**
- Business logic lives in `services/`. Route handlers authenticate, validate,
  call a service, return a response. No business rules in handlers.
- Runtime dependencies are pinned in `requirements.txt`.

---

## 4. Domain model

~58 tables in 11 groups.

> **The finalised schema is 72 tables.** Fourteen tables the features require
> were added beyond the list below — each is justified in
> `docs/database-planning.md` §2. The column-level detail is in
> `docs/data-dictionary.md`; the relationships are drawn in
> `docs/database-erd.html`.
>
> **All domain tables are built.** Phases 1–7 are migrated, the three stock
> documents came with the Phase 9 Wave 4 migration `0014`, the two quotation
> tables came with the Phase 9 Wave 5 migration `0015`, the two notification
> tables came with the Phase 9 Wave 6 migration `0016`, and `bank_accounts`
> and `appearance_settings` came with the Phase 9 Wave 7 migration `0018`.
> Migration `0020_remove_offline` removes the offline sync/device tables and
> columns from existing databases. The current ORM metadata holds **69
> tables** (including `audit_chain_state` and the other internal/audit
> tables).

| Group | Tables |
|---|---|
| Config | `pharmacy_profile` `business_settings` `tax_rules` `payment_methods` `number_sequences` `locations` `bank_accounts` `appearance_settings` |
| Access | `staff_members` `roles` `permissions` `staff_roles` `role_permissions` `staff_sessions` `login_attempts` `staff_2fa` `staff_password_resets` |
| Catalogue | `categories` `brands` `units` `medicine_forms` `manufacturers` `medicines` `medicine_barcodes` `medicine_unit_conversions` |
| Purchasing | `suppliers` `purchase_orders` `purchase_order_items` `purchases` `purchase_items` `goods_receipts` `goods_receipt_items` `purchase_returns` `purchase_return_items` |
| Stock | `medicine_batches` `stock_levels` `stock_movements` `stock_adjustments` `stock_adjustment_items` `stock_transfers` `stock_transfer_items` `stock_counts` `stock_count_items` |
| Customers | `customer_groups` `customers` `customer_transactions` |
| Sales | `sales` `sale_items` `sale_payments` `sale_returns` `sale_return_items` `quotations` `quotation_items` |
| Prescriptions | `prescriptions` `prescription_items` `dispensings` `dispensing_items` |
| Finance | `cash_registers` `cash_register_sessions` `cash_movements` `expenses` `income_entries` `financial_transactions` |
| Notifications | `notifications` `notification_recipients` |
| Audit | `audit_logs` `security_events` `prescription_attachments` |

### Money, time and identity

- Money is `NUMERIC(14,2)`. Rates `NUMERIC(7,4)`. Quantities `INTEGER` —
  whole units only, never fractional.
  **Never float, in the database, in Python, or in TypeScript.**
- Timestamps are `TIMESTAMPTZ` in UTC. Business dates are `DATE` in
  `Asia/Dhaka`.
- UUID primary keys are server-minted.
- Business numbers are server-generated from `number_sequences`. No client
  mints an invoice number.

### Reference numbers

| Document | Format | Example |
|---|---|---|
| Sale invoice | `{PREFIX}{YYMM}-{NNNN}` | `PH2601-0001` |
| Purchase | `PUR-{YYYY}-{NNNN}` | `PUR-2026-0001` |
| Purchase order | `PO-{YYYY}-{NNNN}` | `PO-2026-0001` |
| Goods receipt | `GRN-{YYYY}-{NNNN}` | `GRN-2026-0001` |
| Payment | `PAY-{YYYY}-{NNNN}` | `PAY-2026-0001` |
| Expense | `EXP-{YYYY}-{NNNN}` | `EXP-2026-0001` |
| Income | `INC-{YYYY}-{NNNN}` | `INC-2026-0001` |
| Sales return | `RET-{YYYY}-{NNNN}` | `RET-2026-0001` |
| Purchase return | `PR-{YYYY}-{NNNN}` | `PR-2026-0001` |
| Quotation | `QUO-{YYYY}-{NNNN}` | `QUO-2026-0001` |
| Stock adjustment | `ADJ-{YYYY}-{NNNN}` | `ADJ-2026-0001` |
| Stock transfer | `TRF-{YYYY}-{NNNN}` | `TRF-2026-0001` |
| Prescription | `RX-{YYYY}-{NNNN}` | `RX-2026-0001` |
| Customer | `CUS-{NNNN}` | `CUS-0001` |
| Supplier | `SUP-{NNNN}` | `SUP-0001` |
| Medicine SKU | `MED-{NNNN}` | `MED-0001` |
| Financial ledger | `TXN-{YYYY}-{NNNN}` | `TXN-2026-0001` |
| Customer ledger | `CTX-{YYYY}-{NNNN}` | `CTX-2026-0001` |

`TXN-` is the **financial** ledger only. The customer ledger uses `CTX-`.

Batch numbers (`BAT-…`) are manufacturer-assigned strings, unique per
(medicine, supplier), never globally.

### Key entity rules

**Medicine.** Carries `medicine_code` (SKU), `name`, `generic_name` (the INN
name), `brand_id`, `category_id`, `manufacturer_id`, `form_id` (dosage form),
`strength`, `pack_size`, `base_unit_id`, `sale_unit_id`, `barcode`,
`requires_prescription`, `is_controlled`, `reorder_level`, `default_purchase_price`,
`default_selling_price`, `is_active`.

> `generic_name` (INN, "Amoxicillin") and `form_id` (dosage form, "Capsule")
> are different things and must not share a field name. The POS currently binds
> `generic` to the dosage form; the inventory page binds it to the INN name.
> This is the most damaging naming collision in the codebase.

**Batch.** `medicine_id`, `batch_number`, `manufacturer_id`, `manufacture_date`,
`expiry_date`, `purchase_id`, `unit_cost`, `selling_price`, `mrp`, `status`.
Status is `active` | `expired` | `recalled` | `quarantined`. Only `active` is
sellable. Expiry status is **computed** from `expiry_date`, never stored.

**Stock.** `stock_levels` is the current projection, unique on
`(batch_id, location_id)`, carrying `quantity_on_hand`, `quantity_reserved`,
`quantity_available`, and a `version` for optimistic concurrency.
`stock_movements` is the **append-only ledger** — every receipt, sale, return,
adjustment and transfer creates one, with `movement_type`, `quantity_delta`,
`unit_cost_snapshot`, `reference_type`, `reference_id`, `occurred_at`,
`actor_id`, `idempotency_key`.

Sellable quantity is `on_hand − reserved`. Negative stock is prevented at the
**database** level.

**Sale.** Header: `sale_number`, `customer_id`, `location_id`,
`cash_register_session_id`, `status`, `subtotal`, `line_discount_total`,
`invoice_discount_amount`, `tax_total`, `rounding_amount`, `grand_total`,
`paid_amount`, `change_amount`, `balance_due`, `payment_status`.

Status `pending` | `posted` | `partially_returned` | `returned` | `voided`.
Payment status `unpaid` | `partial` | `paid` | `refunded`, **derived** from the
sum of payments.

Line: `medicine_id`, `batch_id`, `quantity`, `unit_id`, `unit_price`,
`unit_cost_snapshot`, `discount_percent`, `discount_amount`,
`tax_rate_snapshot`, `tax_amount`, `line_total`, plus **snapshots** of the
medicine name, generic, batch number and expiry date.

> Every sale line references a specific batch. A sale of "Paracetamol" is a
> sale of "Paracetamol 500mg, batch B-2214, expires 2027-03".

**Money is never edited.** Posted `sales`, `sale_payments`, `stock_movements`,
`customer_transactions` and `audit_logs` are immutable. Corrections are
reversals or new transactions.

---

## 5. The POS checkout flow

The critical path. Normative. It supersedes anything in the frontend, which
currently implements none of §5.2–§5.9.

### 5.1 Screen — preserve

Two-column grid: search panel left, sticky dark-green cart panel right. Keep
the `"Current order"` header, the live `"{n} items in {m} lines"` count, the
`−`/`+` steppers, the `"{price} each"` label, the three-row totals block
(`Subtotal`, `Tax`, `Total`) and the two footer buttons. **The backend changes
the data, not the shape.**

### 5.2 Search and scanning

Search must match on **medicine name, generic name, SKU, barcode, brand and
category**. The POS currently matches three fields and not the barcode — while
the UI tells the cashier *"A USB barcode scanner sends the code straight into
this field."* That hint is currently a lie.

A scanned barcode resolves to a medicine; batch selection then happens by FEFO.

Category chips derive from the results, single-select, `"All"` default.

### 5.3 Batch selection and FEFO

- **FEFO is the default.** Adding a medicine selects the earliest-expiry
  `active` batch with `quantity_available > 0`.
- If the requested quantity exceeds that batch, **split the line across
  batches**, ordered by expiry ascending.
- Expired, quarantined and recalled batches are never sold and never offered.
- A manual batch override may be offered to roles holding the override
  permission, and **must be audited** (actor, batch chosen, batch skipped,
  reason).
- The cart line carries `medicine_id`, `batch_id`, `quantity`, `unit_id`,
  `discount` and the snapshot values shown to the customer.

**The cart must display per line:** medicine name, batch number, expiry date,
available quantity in that batch, unit price and line total. Batch number and
expiry are currently invisible at the point of sale — which is the core of the
pharmacy workflow.

The batch picker shows expiry date and remaining quantity per batch, expiry
ascending, expired batches excluded, and warns when a medicine requires a
prescription and none is attached.

### 5.4 Cart state

- The cart is **transient UI state** — Redux slice. Not TanStack Query, not
  IndexedDB. No server entity is duplicated in Redux.
- Total calculation lives in **exactly one place**. Add, remove, quantity
  change and discount all route through the same helper.
- The cart survives a refresh within a session but is not the source of truth
  for a committed sale.
- A **held / parked sale** must exist — survives navigation and refresh, with a
  visible list. Currently entirely missing, and a lost cart at a busy counter
  is a real cost.
- The **"Receipt" button must not silently discard the cart.** A separate
  explicit **"Clear cart"** action with a confirmation dialog is required.
  Today both footer buttons simply clear the cart.

### 5.5 Pricing, discount and tax — server authority

The **server is the sole authority** on price, discount, tax and totals.
Client-sent values are **ignored and recomputed**, never compared.

- Unit price resolves server-side from the batch's selling price, falling back
  to the medicine's default selling price.
- **Customer-group discount** applies at line level, before tax, capped by the
  group's `max_discount_percent` and by the staff member's discount permission.
  The POS currently applies **no discount whatsoever** — the group discount is
  defined on the Groups page and promised on the Customers page, and never
  applied at the till.
- **Tax** resolves from `tax_rules`, honouring `tax_included_in_price` and the
  per-rule `Sales` / `Exempt` / `Purchase` type. The POS's old hardcoded
  `TAX_RATE = 0.1` is gone, and the Tax Settings page now **reads and writes
  the server's own rules** through `/api/v1/tax-rules` — it does not invent
  them.
- Calculation order is fixed and **identical on the server, in the receipt and
  in reports**:

```
unit price → line discount → tax base → tax → line total
           → invoice discount → rounding → grand total
```

Rounding is applied **once**, at that defined point, with a configured rule.

### 5.6 Payment

- A **payment step exists** as a distinct stage. The POS has none today.
- Multiple methods per sale, each with an optional `reference_number` (card
  auth code, MFS transaction ID).
- Tender amount is captured; **change is computed server-side** from
  `sum(payments) − grand_total`.
- **Store credit** is a supported tender, bounded by the customer's balance.
- Overpayment beyond change follows an explicit policy (reject, or record as
  customer credit). It is never silently absorbed.
- `Idempotency-Key` is sent on checkout, created **once per checkout attempt**
  and **reused on every retry**.

### 5.7 The checkout transaction

Everything happens in **one** transaction:

```text
BEGIN
  lock stock rows (SELECT ... FOR UPDATE) per line's batch + location
  verify available quantity >= requested
  allocate sale_number from number_sequences
  insert sale
  insert sale_items (with name/batch/expiry/cost/tax/discount snapshots)
  insert sale_payments
  insert stock_movements (negative, type = sale)
  update stock_levels (on_hand, reserved, available)
  insert customer_transactions (if a customer is attached)
  insert cash_movements (if cash and a register session is open)
  insert audit_logs (sale.posted)
COMMIT   -- or ROLLBACK everything on any error
```

Stock rows are locked `FOR UPDATE`, or updated with an atomic conditional
`UPDATE ... WHERE quantity_available >= :n` whose affected-row count is
checked. On any failure the whole transaction rolls back and a stable
machine-readable error code is returned. The response carries the final
`sale_number` and server-computed totals.

If the sale originates from a dispensing, the prescription's status and
per-item status update in the same transaction.

### 5.8 Cart validation endpoint

```
POST /api/v1/sales/validate
```

Validates every line (medicine active, batch exists and sellable, quantity
positive, unit valid, unit conversion defined, quantity available),
recalculates price/discount/tax/totals, suggests a FEFO batch when the client
did not specify one, returns **per-line problems as machine-readable codes**,
and returns the authoritative total.

A tampered client price **must not** change the returned total.

### 5.9 Receipt

- Renders from the **server's** returned values, never from local cart state.
- Separate CSS print layouts for **Thermal (80mm)**, **Thermal (58mm)**,
  **A4** and **Letter**. Must not clip due to default browser margins.
- Honours Invoice Settings: *Show pharmacy logo*, *Show tax breakdown*,
  *Show discount lines*, *Show pharmacist signature*, *Auto-print after sale*.
- The receipt total equals the ledger total, including tax and discount lines.
- A receipt is produced only after the server confirms the sale and carries
  the final server-minted invoice number. There is no provisional receipt.

---

## 6. Roles and permissions

Five roles, from the server's own catalogue:
`administrator`, `pharmacist`, `cashier`, `inventory-clerk`, `manager`.

**63 permissions in 13 groups** — inventory (9), sales (10), purchases (5),
customers (5), finance (5), reports (7), settings (6), prescriptions (6),
dashboard (1), stock (4), audit_logs (2), notifications (2), help (1).

The catalogue is **canonical in Python** — `backend/app/core/permissions.py`
— and seeded into the `permissions` table. The frontend reads the catalogue
from `GET /permissions` at runtime. The backend enforces every permission
server-side. The `devices.*` and `sync.*` keys were removed by migration
`0020_remove_offline`.

The full key list is in [api-contracts §2.0.1](api-contracts.md#201-the-catalogue).

### Corrections shipped in Phase 2

- **The Administrator now holds all 63 permissions.** It previously had 24
  of 41, omitting all five `settings.*`, `inventory.delete_medicine`,
  `inventory.stock_transfers`, `sales.edit`, `sales.manage_quotations`,
  `purchases.create_purchase_orders`, `purchases.approve_orders`,
  `purchases.process_returns`, `customers.manage_groups`,
  `finance.manage_expenses`, `finance.cash_register` and
  `reports.tax_reports`. The `"All Access"` tag on the Roles page is now
  **computed** from the role's actual grant set rather than hardcoded.
- **The Prescriptions permission group now exists** — all six keys:
  `prescriptions.view`, `prescriptions.create`, `prescriptions.dispense`,
  `prescriptions.clinical_notes.view`, `prescriptions.attach`,
  `prescriptions.print`.
  `prescriptions.clinical_notes.view` is checked **separately** — a Cashier must
  not read clinical notes, patient age or gender by default (DEC-9).
- **The 14 missing permissions now exist:** `dashboard.view`, `stock.view`,
  `stock.adjust`, `stock.transfer`, `sales.discount.apply`, `sales.void`,
  `stock.count`, `audit_logs.view`,
  `reports.customers.view`, `reports.expiry.view`, `notifications.manage`,
  `help.view`.
- Role ids are kebab-case (`inventory-clerk`); display labels are a separate
  string in the message catalogue, not a TypeScript union.

### Corrections shipped in Phase 4

- **The batch override is now a permission of its own** —
  `sales.batch.override`, held by the Administrator, the Pharmacist and the
  Manager (DEC-5). It was previously a behaviour of those roles rather than
  a key the server could check, so an override could not be told apart
  from an ordinary sale in the audit trail. The catalogue grew from 61 keys
  to 62, and the grants from 155 to 158.
- **A discount and a tax rate are two different scales.** A discount is a
  **percentage number** — `10.0000` is 10%, and the discount columns are
  CHECK-constrained to `<= 100` — while a tax rate is a **ratio** —
  `0.1500` is 15%, constrained to `<= 1`. The two meet in exactly one
  place, `pricing_service.percent_to_ratio`. Reading a discount as a ratio
  applies a 10% discount as 1000%, which drove the subtotal negative.
- **`from` and `to` on the ledger and the reports are business dates** in
  `Asia/Dhaka`, not UTC days. A sale posted at 09:00 local belongs to that
  day however the UTC clock falls.
- **A posted sale is immutable.** An additional tender, a void and a
  return are **new documents against the sale**, never edits of it. A void
  puts the stock back as reversing `stock_movements` rows and never edits
  the sale's money; a return refunds from the **original sale lines'
  snapshots**, so it is a refund of what the customer actually paid rather
  than a repricing at today's price (ACC-7).

### Gating

`nav-data.ts` gains a `permission` field per item and the sidebar filters by
the caller's effective permissions. The backend already resolves permissions
**per request** — never cached in the session row — so a role-permission
toggle takes effect on the **next request**, not after a re-login (F-83).

The catch-all `/(dashboard)/[...slug]` must render **404 Not Found**, not
"Coming soon". Every intended page already exists; the placeholder hides
broken links. **Done:** the catch-all is deleted and `(dashboard)/not-found.tsx`
says the address is wrong, in both locales, naming the dashboard as the way
back. A screen that is genuinely being built is that screen's own page that
says so, by name and with the endpoint it is waiting for (DEC-33).

---

## 7. API

Versioned REST under `/api/v1`. Pagination on all list endpoints. Documented,
filterable, sortable query parameters. `Idempotency-Key` on checkout,
payments, returns, adjustments, transfers and stock writes.

> **The full contract is `docs/api-contracts.md`.** This section states the
> rules; that file states every endpoint — request and response shapes,
> required permissions, filters, and the complete error-code registry (§1.7).
> Where the two disagree, **this section wins** and the contract is corrected
> in the same change.

### Error shape

```json
{
  "error": {
    "code": "batch.expired",
    "message": "The selected batch expired on 2026-11-30.",
    "params": { "batch_id": "...", "expiry_date": "2026-11-30" },
    "details": [
      { "line_index": 2, "medicine_id": "...", "code": "stock.insufficient",
        "params": { "requested": 10, "available": 4 } }
    ]
  }
}
```

**The API never sends display strings.** `message` is a developer-facing
English fallback; the frontend renders `code` through the message catalogue.
Pydantic validation errors are converted to codes before leaving the API.
Database exceptions and stack traces are never exposed.

**Status fields are stable lowercase codes**, never labels:
`sale.status = "posted"`, `batch.status = "active"`,
`prescription.status = "partially_dispensed"`. The frontend maps code → label
key. The display vocabularies currently differ page to page — `"Out of Stock"`
on Medicines, `"Out Of-Stock"` on Stock Levels, `"active"` lowercase on
Customers, `"Approved"` on Sales Returns. All of that is presentation and
belongs in the catalogue.

### Route groups

```text
/api/v1/auth                    login, logout, session, password reset, 2FA
/api/v1/dashboard               aggregated dashboard metrics

/api/v1/medicines  /categories  /brands  /units
/api/v1/medicine-forms  /manufacturers  /batches  /barcodes
/api/v1/stock  /stock-adjustments  /stock-transfers  /stock-counts

/api/v1/sales  /sales/validate  /sales/{id}/payments  /sales/{id}/returns
/api/v1/quotations

/api/v1/suppliers  /purchase-orders  /purchases
/api/v1/goods-receipts  /purchase-returns

/api/v1/customers  /customer-groups  /customer-transactions
/api/v1/prescriptions  /prescriptions/{id}/dispensings

/api/v1/expenses  /income  /cash-registers  /cash-register-sessions
/api/v1/transactions            the financial ledger

/api/v1/reports/{kind}          sales, purchases, inventory, expiry,
                                 profit-loss, tax, customers
/api/v1/staff  /roles  /permissions
/api/v1/notifications  /settings  /tax-rules  /payment-methods
/api/v1/audit-logs
```

### `POST /api/v1/sales`

```json
{
  "customer_id": "uuid-or-null",
  "location_id": "uuid",
  "cash_register_session_id": "uuid-or-null",
  "items": [
    { "medicine_id": "uuid", "batch_id": "uuid-or-null", "quantity": 10,
      "unit_id": "uuid", "discount_percent": 10, "discount_amount": null }
  ],
  "payments": [
    { "payment_method_id": "uuid", "amount": 500, "reference_number": "TXN123" }
  ],
  "tender_amount": 1000,
  "prescription_id": "uuid-or-null"
}
```

Response `201` returns `sale_id`, `sale_number`, `status`, `payment_status`,
all totals, `currency_code`, and per-item `batch_number`, `expiry_date`,
`unit_price`, `unit_cost_snapshot`, `tax_amount`, `line_total`.

Client-sent prices, discounts, tax rates and totals are **ignored**. Only
`medicine_id`, `batch_id`, `quantity`, `unit_id`, discount intent, payment
methods and references are read.

---

## 8. Online-only operation

The application is **online-only**. The original offline-first architecture
was removed, including the service worker, IndexedDB/Dexie stores, outbox,
sync engine, device trust and provisional receipts. Migration
`0020_remove_offline` drops the remaining offline tables, columns and
permissions from existing databases.

### Behaviour when the server is unreachable

- Every screen reads the API directly. There is no local copy of business
  data and no pending write queue.
- When a request cannot reach the server, `frontend/src/lib/api/client.ts`
  raises `ApiError` with code `network.unreachable`; the screen shows its
  failed state with a retry action.
- A sale is reported complete only after the server confirms it. There is no
  provisional receipt and no local invoice number.
- The active locale and theme are the only values stored in browser local
  storage; server entities are not cached there.
- The server remains the sole authority on price, discount, tax and totals,
  and `Idempotency-Key` protects retried checkout, payment, return and stock
  writes.

### Removed architecture

The following are intentionally absent from the current tree and should not
be reintroduced without a new architecture decision:

- `devices`, `device_data_scopes`, `sync_operations` and `sync_cursors`
  tables, and `device_id` columns on shared tables;
- the `sync.*` and `devices.*` permissions and their routes;
- device registration, approval, revocation and key rotation;
- service-worker caching, PWA manifest/icons, the offline screen and update
  prompt;
- IndexedDB stores, the outbox, sync engine, conflict UI and sync settings
  screen;
- provisional receipts and local-sale references.

---

## 9. Internationalisation

Two locales: **`en`** (default) and **`bn`** (Bangla). Both LTR.

- Every user-facing string lives in the message catalogue. Zero hardcoded UI
  text in components.
- `en.json` and `bn.json` always have **identical key sets**. Keep both
  bundles in sync when adding or removing a key.
- The API returns **codes**, never display strings.
- **BDT, not USD.** `frontend/src/lib/format.ts` provides the locale-aware BDT
  formatter with South Asian grouping and Latin digits.
- Bangla uses South Asian number grouping (lakh/crore: `1,25,000`). Confirm the
  exact output with the pilot pharmacy.
- Digits are **Latin** in both locales. Bangla numerals are not used.
- Medicine names, SKUs, batch numbers and invoice numbers stay in **Latin
  script** even in Bangla — they must match packaging and the regulatory
  record.
- Dates format per locale (`dd MMM yyyy` in English; Bengali month names via
  `Intl.DateTimeFormat('bn-BD')`). Business dates use **`Asia/Dhaka`**, never
  the browser's timezone.
- Count-bearing strings use separate singular/plural keys (`.one` / `.many`)
  with `{count}` so both locales keep the same placeholders.
- The active locale is kept in browser local storage and on the staff
  member's profile; `frontend/src/components/i18n/message-provider.tsx`
  provides it to every page. There is no `[locale]` URL segment.
- A language switcher shows native script — "English" and "বাংলা" — and
  persists to local storage and `staff_members.language`.
- A Bangla-capable font is **self-hosted** — do not rely on a CDN.
- Line-height, table widths, button heights and dialog padding are audited for
  Bangla glyph height. Clipped Bangla text is unreadable. A4 and thermal
  layouts are re-verified in Bangla.
- A **pharmacy terminology glossary** is agreed before bulk translation, and
  applied identically in the UI and on printed receipts. Inconsistency between
  screen and receipt is a top source of pharmacy complaints.
- Machine translation is a **first pass only**. Every key is reviewed by a
  native Bangla speaker before the module ships. If a module's Bangla lags, it
  ships in **English** rather than shipping broken Bangla.

---

## 10. Security

### Authentication

- Staff login with email or configured username plus password.
- Passwords hashed with **Argon2id** (`argon2-cffi`). Never bcrypt, MD5,
  SHA-1 or plaintext.
- **Opaque server-side sessions** in PostgreSQL — not self-signed JWTs. The
  stored token is a **hash**, not the raw token.
- Cookies: `HttpOnly`, `Secure` under HTTPS, `SameSite=Lax`.
- Session id rotates on login **and** on privilege change.
- Inactivity timeout and absolute expiry, enforced server-side. Default
  inactivity timeout **30 minutes**. The live figures are **read** by
  `GET /api/v1/settings/security`.
- Login rate-limited to **5 attempts** by default. The lockout policy **must
  not** permanently lock the owner out of a local installation.
- `login_attempts` records identifier, time, outcome, IP and user agent.
- Logout invalidates server-side state. Clearing a cookie is not logout.
- Sessions revoked when a staff member is disabled, their role changes, or
  their password changes.
- TOTP 2FA available, disabled by default.
- Password policy: minimum **8**, require uppercase and numbers; special
  characters optional. The policy is enforced in the server's configuration,
  so it is **reported** by `GET /api/v1/settings/security` and is **not**
  editable from a client — a setting that does not change the enforcement
  would be a lie about the shop's rules (DEC-36).
- Owner-controlled password reset. Reset link TTL **30 minutes**.

> **Resolved in Phase 1/2.** `backend/app/config.py` holds opaque
> server-side session settings. `SECRET` is a `SecretStr` with no default, so
> a missing secret is a startup error rather than a silent fallback.
> `backend/.env` is gitignored and must never be committed. The session store
> and login flow are implemented in `staff_sessions` and the auth router.

### Authorization

- The frontend permission matrix is a **UI aid only**. FastAPI enforces
  permissions on **every** protected endpoint and sensitive service action. A
  route without a permission dependency is a finding, even if the UI hides the
  button.
- Denied access returns **403**, not a 404 used as cover — unless hiding
  existence is a deliberate PHI decision, documented per route.
- List endpoints **filter by the caller's permissions** rather than returning
  everything and relying on the UI.
- Permission codes are checked against the canonical catalogue; a typo must
  not create a silently unreachable permission.
- Audit events are written for every permission and role change.

### PHI and sensitive data

- Patient age, gender, address and clinical notes are **not collected** without
  a documented business or legal need.
- Prescription attachments are stored **outside the public web root** and
  served through an authorising endpoint. Access is **logged**.
- Response schemas use **explicit field lists**. No blanket "return the ORM
  object" patterns that leak `password_hash` or future-added columns.
- No PHI in logs, URLs, or client storage beyond the documented minimum. IPs
  and user agents are personal data.
- API errors do not echo user input and contain no stack traces.

### Injection, XSS, CSRF

- No SQL string interpolation — SQLAlchemy expressions or bound parameters only.
- No `dangerouslySetInnerHTML` with user-controlled data.
- CSRF protection for cookie-authenticated state-changing requests:
  double-submit token plus `SameSite`. `Origin`/`Referer` validated where
  relevant.
- File uploads validate content type, extension, size and filename.
  Filenames are never used as a path.
- Path parameters are validated. No traversal via `../`.
- CORS is an explicit **allowlist** — never `*`, never reflecting an arbitrary
  `Origin` with credentials enabled.

> `backend/app/main.py` uses an explicit `CORS_ORIGINS` allowlist, never `*`.

### Deployment

- Secrets are not in the repository, not in `.env.example` beyond placeholders,
  not in build args, not in CI logs.
- PostgreSQL is **not exposed** to the LAN or the internet. Only the API
  connects to it.
- Debug mode is off in production.
- Health endpoints do not leak version or dependency detail to
  unauthenticated callers.
- The **interactive API docs are off in production.** `/docs`, `/redoc` and
  `/openapi.json` enumerate every endpoint, parameter and error code.
  `APP_ENV=production` disables all three; `ENABLE_API_DOCS=1` re-enables
  them for a deliberate debug session.

### Checklist

- [ ] HTTPS for LAN access
- [ ] PostgreSQL not publicly exposed
- [ ] Argon2id password hashing
- [ ] Secure, HttpOnly, SameSite session cookies
- [ ] CSRF protection on cookie-authenticated writes
- [ ] Server-side RBAC on every protected endpoint
- [ ] Login rate limiting and session revocation
- [ ] Minimal sensitive data in browser storage
- [ ] Attachments stored outside public static paths
- [ ] Audit events for financial, stock, prescription and permission actions
- [ ] Input validation and output encoding
- [ ] Explicit CORS allowlist
- [ ] Security headers retained on the frontend and proxy
- [ ] Secrets excluded from Git and logs
- [ ] Dependency updates
- [x] Backup encryption and restore drill — **Phase 8**: every generation is sealed with `BACKUP_ENCRYPTION_KEY`, and the restore drill restores the newest generation into a scratch database and verifies it
- [ ] Defined data retention and deletion policy
- [ ] Staff training for shared devices and logout

An engineering baseline — **not** a certification of compliance with HIPAA,
GDPR or Bangladeshi law.

---

## 11. Testing

### Backend

- **Unit** — pricing, discounts, tax, FEFO selection, unit conversion,
  rounding, expiry bucketing.
- **API** — authentication, RBAC (allowed *and* denied), validation,
  pagination, error codes.
- **Integration** against **PostgreSQL**, not only SQLite.
- **Transaction rollback** — a failure in the last step leaves zero rows.
- **Concurrency** — two terminals selling the final unit: exactly one succeeds.
- **Idempotency** — repeated sale, payment and return requests with the same
  key create exactly one record.
- **Return/refund** — refund computed from the original lines; restock only
  when explicitly approved.
- **Migration** — from a clean database and from the previous schema version.
- **Backup/restore** — a backup restores to a clean installation.
- **Tampering** — a client-supplied price, discount or total does not change
  the server result.

### Frontend

- POS cart and checkout interaction tests.
- Barcode search tests.
- Screen state tests for loading, empty, failed with retry and permission
  denied.
- Network failure shows the failed state with retry; no provisional sale is
  ever shown.
- Print layout tests at all four paper widths.
- Bangla rendering: no tofu, no clipping, no table overflow.
- Accessibility and keyboard/touch interaction tests.
- Message-catalogue key-parity test.

### Required UI states

Every data-bearing screen distinguishes: **loading** · **empty** · **failed
(with retry)** · **permission denied**. There are no offline cached, pending
sync or provisional-receipt states; the application is online-only.

### Acceptance criteria

| # | Criterion |
|---|---|
| ACC-1 | A cashier scans a medicine, a valid batch is auto-selected by FEFO, pays, and gets exactly one sale, one payment and one stock deduction. |
| ACC-2 | The browser retries checkout after a timeout; no duplicate sale or payment. |
| ACC-3 | Two online terminals sell the final units; the database prevents overselling. |
| ACC-4 | A network failure shows a retryable error and never reports an unconfirmed sale. |
| ACC-5 | An expired batch cannot be sold through the normal POS flow. |
| ACC-6 | A sale return creates the correct refund and a stock movement only when the item is approved restockable. |
| ACC-7 | A cashier cannot read restricted prescription clinical notes. |
| ACC-8 | A price change does not alter the historical sale invoice or its COGS. |
| ACC-9 | A backup restores to a clean installation. |
| ACC-10 | A customer-group discount applies at line level before tax, capped at the group's maximum. |
| ACC-11 | A partial dispense records the dispensed portion, leaves the remainder pending, and deducts only what was dispensed. |
| ACC-12 | Posting a goods receipt creates the corresponding batches with correct expiry dates. |
| ACC-13 | The same SKU resolves to one price, one stock figure and one barcode across every screen. |
| ACC-14 | The POS renders correctly in Bangla, and a Bangla thermal receipt fits 80mm without clipping. |
| ACC-15 | A tampered client total does not change the recorded sale. |

---

## 12. Decisions

**Resolved in Phase 0.** The reasoning behind each decision is in
`docs/decisions.md`. This table states the rule that the code must implement;
that file states why.

Two decisions are **provisional** — they depend on a fact only the pilot
pharmacy can supply. They are marked, and the phase that must confirm them is
named.

| # | Decision | Rule | Status |
|---|---|---|---|
| DEC-1 | Offline stock conflict policy | **Superseded** — the offline-first architecture was removed; the application is online-only. | Removed |
| DEC-2 | Number of POS terminals | **One at pilot**, provisional. No longer sizes an offline allowance. | **Provisional** — confirm at pilot |
| DEC-3 | Deployment topology | **Single shop computer**, FastAPI + PostgreSQL locally, frontend same origin. PostgreSQL never exposed to the LAN. | Decided |
| DEC-4 | Customer credit allowed at the till | **Yes**, bounded by the customer's outstanding balance. A credit tender with no customer is rejected. | Decided |
| DEC-5 | Who may override FEFO batch selection | **Pharmacist + Manager only**, audited in the checkout transaction. Expired/quarantined/recalled batches are never overridable. | Decided |
| DEC-6 | Discount authority by role | The **group's automatic discount** applies at line level for any role that can sell. A **manual** discount is capped by the group cap for a Cashier; a Manager may exceed it, up to a configured maximum, audited. | Decided |
| DEC-7 | Tax treatment and rate | **Treatment:** tax resolves from `tax_rules` server-side; the rate is configuration, never a constant — the POS's `TAX_RATE = 0.1` is removed. **Rate:** no rate is seeded until the pilot confirms it; an empty `tax_rules` table means zero tax. | Treatment decided · **rate provisional** — confirm before the Phase 3 seed |
| DEC-8 | Patient data collection | **Age and gender only**, on prescriptions, and only once a need is documented. No date of birth. Columns stay NULL otherwise. | Decided |
| DEC-9 | Prescription clinical notes access | **Pharmacist + Administrator only.** `prescriptions.clinical_notes.view` is separate from `prescriptions.view` and is filtered out of list responses. | Decided |
| DEC-10 | Payment methods at launch | **Cash, Card, Mobile Payments, Bank Transfer** (plus Store Credit when credit ships). "Online" and "Mixed" are not methods — "Mixed" is a derived display value. | Decided |
| DEC-11 | Multi-location | **The schema supports it; the UI ships single-location.** The location resolves from the session, never from a client field. | Decided |
| DEC-12 | Remote access | **LAN only in v1.** No public exposure, no tunnel, no port forwarding. CORS is an explicit allowlist. | Decided |
| DEC-13 | Medicine catalogue sourcing | **Manual entry, with a seeded starter set.** Reference data is seeded; no fake medicines, suppliers, customers, prescriptions or sales. | Decided |
| DEC-14 | Quotation vs invoice | **A quotation is a priced draft.** It reserves no stock and posts nothing to the ledger. Conversion creates a new sale with prices re-resolved server-side. | Decided |
| DEC-15 | Cash register per terminal | **One register, session-scoped.** One open session per register; a cash sale with no open session is rejected. | Decided |
| DEC-16 | Receipt numbering | **`{PREFIX}{YYMM}-{NNNN}`**, prefix configurable. Server-minted from `number_sequences`; no client ever mints one. | Decided |
| DEC-17 | Prescription validity period | **30 days, configurable per prescription.** Expiry runs as a scheduled job with a System-attributed entry; the record is never deleted. | Decided |
| DEC-18 | Refund policy on returns | **Refund to the original method, or to customer credit.** Cash only with explicit approval, audited. Refund is computed from the original sale lines; restock is approved per item. | Decided |

**Nothing in this table blocks Phase 1 or Phase 2.** DEC-7's rate gates only
the Phase 3 `tax_rules` seed; DEC-2 is a pilot configuration value only. Both
are configuration values, not architecture.

---

## 13. Roadmap

Build a working vertical slice first. Do not implement 58 pages independently
before proving the critical workflow.

| Phase | Scope | Deliverable |
|---|---|---|
| **0 — Decisions** | ~~Resolve DEC-1..DEC-18.~~ **Done** — see §12 and `docs/decisions.md`. DEC-2 and DEC-7's rate remain provisional pending the pilot pharmacy. | Approved decisions, ERD, data dictionary, API conventions |
| **1 — Backend foundation** | ~~Populate `requirements.txt`. FastAPI structure, settings from env, PostgreSQL + SQLAlchemy 2.x, Alembic, structured logging, health/readiness.~~ **Done** — the API runs and migration `0001_initial_schema` is applied. | ~~Runnable API, first migration~~ **Done** |
| **2 — Auth & access** | ~~Staff model, owner bootstrap, Argon2id, server-side sessions, roles and permissions, authorisation dependencies, audit events.~~ **Done** | Protected app with server-enforced RBAC — **Done** |
| **3 — Catalogue & inventory reads** | ~~Categories, brands, units, forms, manufacturers, medicines, barcodes, batches, expiry, stock levels, ledger, seed reference data.~~ **Done** | Inventory pages backed by real data — **Done** |
| **4 — Online POS slice** | ~~Search and barcode lookup, FEFO batch selection, cart validation, transactional checkout, payments, stock movements, receipt, idempotency and concurrency handling.~~ **Done** | Reliable online checkout: scan to receipt — **Done** |
| **5 — Offline POS & sync** | ~~PWA shell and service worker, IndexedDB, device policy, catalogue snapshots, outbox, push/pull, conflict and retry UI, provisional receipts.~~ **Removed** — the application is online-only. | Superseded by online-only architecture |
| **6 — Customers, purchases, prescriptions** | ~~Customers and groups, customer ledger, suppliers, POs **with lines**, GRNs creating batches, purchase returns, prescription records with a line editor, dispensing linked to sale.~~ **Done** — see §13.1. | Core workflows beyond POS — **Done** |
| **7 — Finance & reporting** | ~~Cash register sessions and close/variance, expenses, other income, balances, all seven reports, verified against manual examples.~~ **Done** — see §13.2. | Owner-facing financial reporting — **Done** |
| **8 — Hardening** | ~~Backup automation and restore drill, security review, dependency updates, audit-log integrity, performance tests, printer compatibility, upgrade and rollback, installation and staff guides, pilot deployment.~~ **Done** | Pilot-ready release |

**All phases are complete.** The offline Phase 5 was removed in favour of the
online-only architecture. Phase 9 closed the remaining specified gaps (the
`stock_status=low` filter and the eleven endpoint gaps).

### 13.1 What shipped in Phase 6

Phase 6 is the first phase to add **tables** and the first to rewrite an
existing screen against the API rather than to add one.

**Schema.** `0008_purchasing_prescriptions` adds **14 tables** — suppliers,
purchase orders and their lines, purchases and their lines, goods receipts
and their lines, purchase returns and their lines, prescriptions and their
lines, dispensings and their lines, and prescription attachments. It also
closes the **Phase 3 → Phase 6 boundary** by adding the three foreign keys
`medicine_batches` was missing (`supplier_id`, `purchase_id`,
`goods_receipt_item_id`), the mutual link
`goods_receipt_items.manufactured_batch_id`, and `sales.prescription_id`.
The live schema at head `0008` is **57 tables · 785 columns · 137 foreign
keys · 69 permissions in 15 groups · 18 number sequences · 6 customer
groups**. (The catalogue has since grown to 70 keys — Wave 6 added
`notifications.view`.)

**The ledgers are append-only.** `customer_transactions` — which had no
guard at all — now carries the `bunotiq_append_only()` trigger, and so do
`dispensings` and `dispensing_items`.

**Two bugs in the POS backend are fixed.** The `sale.prescription_required`
check fired for **every** line whose medicine requires a prescription,
regardless of an attached prescription, so such a medicine could never be
sold; it now fires only when the attached prescription does not cover the
medicine. And the CSRF cookie was read under the wrong name
(`csrf_token` instead of `bunotiq_csrf`), which rejected **every**
authenticated write from the frontend with `403 auth.csrf_failed`.

**Dispensing is one transaction.** `POST /prescriptions/{id}/dispensings`
calls `sale_service.post_sale()` rather than duplicating it, so the sale,
the sale items, the payments, the stock movements, the stock levels, the
customer ledger row, the cash movement, the dispensing, the dispensing items
and the prescription status updates are written together or not at all. A
partial dispense is first-class, and a line split across two batches
produces two `sale_items` and two `dispensing_items`.

**PHI is absent, not null (DEC-9).** The four protected fields are missing
from the response entirely when the reader lacks
`prescriptions.clinical_notes.view`, so a genuine "no note" and a "note you
may not read" cannot be confused. The page tests for the **key's presence**.

**Six defects are closed** — #1 through #6, #10, #11, #13, #15 and #16 for
the customer surfaces. §16 lists each one with its evidence.

**Deferred to Phase 8**, deliberately: quotations and the notifications
group. Settling a purchase balance *after* posting has not shipped: the
Finance ledger it needed arrived in Phase 7, and the endpoint itself is
Phase 8 work.

> **The three stock writes have since shipped** — in Phase 9 Wave 4, not
> Phase 8. The stock adjustments, transfers and counts are built, migrated
> and wired end-to-end; see §13.9.
>
> **The quotations and the notifications have since shipped too** — in
> Phase 9 Waves 5 and 6, not Phase 8. See §13.5 and §13.6.

### 13.2 What shipped in Phase 7

Phase 7 completes the **Finance** group and the **Reports** group.

**Schema.** `0009_finance_and_ledger` creates the three missing Finance
tables — `expenses`, `income_entries` and `financial_transactions` — and
`0010_cash_movement_ref_uuid` changes `cash_movements.reference_id` from a
loose reference to a `UUID`, so a movement points at exactly one source
document. The live schema at head `0010` is **61 tables · 835 columns · 145
foreign keys · 69 permissions in 15 groups · 18 number sequences · 5 roles · 6
customer groups**. (The catalogue has since grown to 70 keys — Wave 6 added
`notifications.view`.)

**The client never says what the drawer should hold.** A close sends what the
cashier *counted*; the server computes what the drawer *should* hold from the
session's own cash movements and reports the difference. A client that could
assert the expected figure could assert the variance away — so `expected_cash`
and `variance_amount` are **absent from the close body**, and the close dialog
has no field for them. A non-zero variance writes a `closing_adjustment` cash
movement, so the drawer's running balance ends at exactly what was counted: the
variance is visible in the ledger, not only in a column.

**Money that has been recorded is not rewritten.** A posted expense's amount
is not editable — a mistake is a **cancellation**, which keeps the row, moves
it to `cancelled`, and writes a reversing cash movement and a reversing
ledger row. The correction is visible in the ledger rather than the expense
simply vanishing.

**The ledger is a register over the source records.** Every row points back at
the document that carries the money (`source_type` + `source_id`), and the
**direction is the server's**: a row carries `direction` alongside a signed
`amount`, so the two never have to be reconciled against each other. `TXN-` is
the financial ledger's prefix only; the customer ledger uses `CTX-`.

**A cash sale needs an open drawer, and a cash expense needs a drawer too**
(DEC-15). A cash expense with no `cash_register_session_id` is refused, because
cash that left the shop but was not recorded against the drawer cannot be
reconciled by anyone. A cash expense and a cash income entry each write their
cash movement **in the same transaction**, so the drawer and the ledger can
never disagree.

**The category and source vocabularies are closed.** `category` and `source`
are `Literal`s in the API *and* `CHECK` constraints in the database, so an
unknown value is a `422` at the edge rather than a mystery in the ledger.

**All seven reports read the server's own figures.** Historical COGS is
`Σ sale_items.unit_cost_snapshot × quantity` — never today's purchase price,
because a batch repriced yesterday does not rewrite yesterday's profit. The tax
report reads the **documents' own tax snapshots**, not what the rule says
today: a rule changed last week does not rewrite last month's return. Revenue
and outstanding balance are **separate figures** in the customer report, because
money received and money owed are not the same thing and a report that added
them together would report a number that means nothing.

**The report kind is a closed set.** An unknown kind is `404
report.not_found`, not a default report: a typo in the path segment must not
silently return the wrong numbers, because the wrong numbers look exactly like
the right ones. The CSV is the **same figures** in a different rendering, at
the column's own scale — a CSV that re-renders `48250.00` as `48250` has lost
the two decimals, and a spreadsheet will read it as a different number.

**Payments have no free-standing document.** The contract puts the endpoint at
`POST /sales/{id}/payments` (api-contracts §5.4), because a payment is money
received *against something* — a payment needs a sale it can be attached to.
The Payments page and its dialog were rewritten around that: the old dialog
asked for a customer name and an invoice number as free text, which the server
could not accept.

**The report filters now drive the request.** `ReportFilters` used to call
`preventDefault()` and nothing else, so the report on screen was never the
report for the dates the user picked. It now applies a window, and the pages
refetch.

### 13.3 What shipped in Phase 8

Phase 8 is the **hardening** phase. It adds no new business capability to the
pharmacy's daily work; it makes the work that already exists **provable** —
that the money was not altered, that the trail cannot be quietly rewritten,
that a lost disk can be restored, and that the person on the till is the person
who is supposed to be on the till.

**Audit-log integrity.** The audit trail was append-only, which stops an
`UPDATE` and a `DELETE`. It did not stop a `TRUNCATE`, a superuser dropping the
trigger, or a row written with a false story. Every `audit_logs` row now
carries `prev_hash` and `row_hash`: a SHA-256 of the row's own contents
together with the previous row's hash. An edit or a removal in the middle of
the chain breaks every hash after it, and `GET /api/v1/audit-logs/verify`
recomputes the chain and reports the first break.

**The hash is computed by the database.** A trigger, `bunotiq_audit_chain()`,
computes it at INSERT time and takes a row lock on `audit_chain_state` so two
concurrent inserts cannot land in the same chain position. An application that
computed its own hash could be asked to compute a different one; the trigger
cannot. The verification service is therefore a *reader* of the chain, not its
author, and the trigger and verification service must render the payload identically (covered by a regression test when the test suite is restored).

**The sale ledger is guarded, but a posted sale is not static.** Voiding,
returning and paying all update the `sales` row, so a blanket append-only
trigger would have broken correct behaviour. `bunotiq_sales_money_immutable()`
instead refuses **absolutely** any change to `subtotal`, `line_discount_total`,
`invoice_discount_amount`, `tax_total`, `rounding_amount`, `grand_total` and
`currency_code`, and permits an update only when it changes `status` or
`payment_status`. A no-op update is refused too, so the guard cannot be used as
a way to touch the row without changing anything. `sale_payments` and
`stock_movements` get the plain append-only guard, because a payment row and a
movement row really are static.

**A rebuild is an audited act.** `POST /api/v1/audit-logs/verify/rebuild`
recomputes the chain over the rows as they stand. It is not a repair that
hides anything: it requires a reason of at least eight characters, it is
recorded in the audit trail itself as `audit.chain_rebuilt`, and it needs the
separate `audit_logs.verify` permission — which is **not** implied by
`audit_logs.view`, because reading the trail and rewriting it are different
acts.

**What Phase 8 does not do.** It does not change the business rules. A sale is
still voided by a reversal, a return is still a return, and the server is
still the only authority on money. The guards make those rules enforceable by
the database rather than by convention.

**The backup, and the drill that proves it.** A pharmacy's records are worth
nothing if they cannot be recovered, and a backup that has never been
restored is not a verified backup (ACC-10). The scheduled backup is
`python -m app.cli backup`, run from cron. It dumps the database in custom
format, collects the attachment bytes, **seals the lot**, prunes the
generations that fall outside the retention policy, and copies the generation
off the shop computer.

**Every generation is encrypted, and the key is not the session secret.**
`BACKUP_ENCRYPTION_KEY` is a separate setting. `SECRET` guards the session
store and is rotated when the operator chooses to rotate it; a routine
rotation would make every archived generation unreadable. The dump never
touches the disk in the clear — it is held in memory and sealed before
anything is written. The key is never given a default: a missing key is a
refusal, because an archive sealed with a well-known key is not encrypted.

**The drill restores into a scratch database, never the live one.** It creates
`BACKUP_DRILL_DATABASE`, restores the newest generation into it, and checks
the result: the **row counts** against the manifest, the **schema version**,
the **audit trail's hash chain** (a restore that quietly lost the evidence
would have lost the most important thing), and the **rows a login depends
on**. Then it drops the scratch database. A `pg_restore` that exits zero has
restored *something*; it has not proved the something is right, and the drill
is what proves it.

**Retention is bounded by both a count and an age.** Seven generations by
default, thirty days maximum, and a generation is removed when *either* limit
is passed. An unbounded backup directory fills the disk, and a full disk takes
the till down. The off-machine copy is a **copy**, not a move: the local
generation stays, because the local one is what the next drill reads.

**Device revocation was removed with the offline architecture.** The
`devices` table, device keys, device-bound sessions, sync endpoints and
`devices.*`/`sync.*` permissions are gone (migration `0020_remove_offline`).
The current hardening scope covers audit integrity, backups and online
session revocation when a staff member is disabled, changes role or changes
password.

### 13.4 What shipped in Phase 9 — Wave 4: the three stock writes

Phase 9 closes the gaps between the contract and the server. Wave 4 is the
**three stock writes** — the adjustments, the transfers and the counts — which
were the last of the stock screens that had no endpoint behind them.

**The schema.** Migration `0014_stock_write_documents` creates the six
tables — `stock_adjustments`, `stock_adjustment_items`, `stock_transfers`,
`stock_transfer_items`, `stock_counts` and `stock_count_items` — and seeds
the `CNT-` count-number sequence. The live schema at head `0014` is
**67 tables · 923 columns · 164 foreign keys · 69 permissions in 15 groups ·
19 number sequences · 5 roles · 6 customer groups**. (The catalogue has
since grown to 70 keys — Wave 6 added `notifications.view`.)

**One writer for the three writes (DEC-37).** The adjustments, the transfers
and the counts all change a quantity on a shelf and append a row to the
append-only `stock_movements` ledger saying so, so they share one writer.
The level's new quantity and the ledger row are written in **one
transaction**, and the `stock_levels` rows are locked `FOR UPDATE` in
ascending `(batch_id, location_id)` order — so two documents touching the
same batch cannot deadlock, and cannot both read the same "before" figure.

**The direction of an adjustment comes from its type, not from the sign of
the number on the wire.** A client asking for a subtraction of 2 sends
`quantity: 2` and `adjustment_type: "subtraction"`; the signed delta
the ledger carries is computed server-side. `addition` and `restock`
increase, `subtraction`, `expiry` and `damage` decrease, and a subtraction
that would drive the shelf negative is **refused** with a message naming the
shortfall rather than being clamped to zero.

**A transfer is two movements, equal and opposite.** `POST
/stock-transfers` creates the document in `draft` and checks the source can
cover it without moving anything; `/dispatch` writes the `transfer_out`
movement at the source; `/receive` writes the `transfer_in` movement at the
destination. The two phases are **separately idempotent** — a retried
dispatch returns the transfer that was already dispatched rather than taking
the stock out twice.

**A count is measured at posting, not at opening.** When the count is posted
the system's quantity is **snapshotted** into the line's `expected_quantity`
under the same row lock, and the variance is the difference between that
snapshot and what was counted. A shelf sold from between opening and posting
must not silently rewrite what the count found. A line whose counted
quantity is null was **not counted** — it posts no movement at all, which is
not the same as counted as zero.

**A posted document is never edited.** The database refuses it: migration
`0014` adds `bunotiq_stock_document_immutable()` for the header and
`bunotiq_stock_line_frozen()` for the lines, and the header trigger fires on
the state the row is **leaving**, so a draft may be edited and a posted
document may not. A mistake in a posted adjustment is a second, opposite
adjustment; a mistake in a posted count is a correcting count.

**The frontend now shows the server's answer.** The adjustments page offers
all **five** types — the old page offered four and was missing `restock`.
The transfers page offers **dispatch** and **receive** as the two acts a
transfer actually has. The counts page offers **post**, which is what
snapshots the quantity and writes the movements. The three
`UNAVAILABLE_ENDPOINTS` entries are gone.

### 13.5 What shipped in Phase 9 — Wave 5: the quotations

Wave 5 is the **quotation** — the priced offer that is not a sale. The
contract had specified it in detail (§5.7) and the data dictionary had
specified its columns (§9.6–§9.7), but there was no table, no model, no
service and no route. The two pieces that *were* already in place are the
permission key `sales.manage_quotations` and the `QUO-` number-sequence
prefix, seeded in migration `0001` — so the rights and the number were
there and the document was not.

**The schema.** Migration `0015_quotations` creates `quotations` (21
columns) and `quotation_items` (17 columns) and seeds nothing, because the
`QUO-` sequence was already seeded. The live schema at head `0015` is
**68 tables · 957 columns · 172 foreign keys · 69 permissions in 15 groups ·
19 number sequences · 5 roles · 6 customer groups**. (The catalogue has
since grown to 70 keys — Wave 6 added `notifications.view`.)

**A quotation is a priced draft (DEC-14).** It reserves **no** stock and
posts **nothing** to the ledger. It writes no `stock_movements` row and
changes no `stock_levels` row. The line's `available_quantity` is a
**display snapshot** taken at quote time — not a reservation, and not a live
figure. A month of unanswered quotations must not hold the shop's shelves.

**The server prices the quotation, and the request cannot even try.** The
request schema carries no price, no tax and no total, so a client-sent price
is **refused at the edge** rather than ignored (ACC-16). The only figure the
client sends is the **discount**, and it travels as an *intent* — a
**percentage number** (`10.0000` = 10%), not a rate. The price, the tax and
the four totals are computed by `pricing_service` from the batch's price and
the resolved tax rule.

**The money freezes the moment the quote leaves `draft`.** The customer has
been told a price, so a correction is a **new** quotation, never an `UPDATE`
of the old one. Migration `0015` adds `bunotiq_quotation_immutable()` for the
header and `bunotiq_quotation_line_frozen()` for the lines; the header
trigger fires on the state the row is **leaving**, so a draft may be edited
and a sent quotation may not. Only the documented transitions are permitted
(`draft → sent` / `rejected` / `expired`, `sent → accepted` / `rejected` /
`expired`, `accepted → converted`), a no-op `UPDATE` is refused, and
`sent_at`, `responded_at` and `converted_at` are exempt because they are
written by the very transition that sets them.

**The conversion is one transaction.** `POST /quotations/{id}/convert-to-sale`
turns an **accepted** quotation into a sale by calling `sale_service.post_sale()`
inside the same transaction — the sale, its lines and its movements are
written together, or nothing is. A quotation is a promise; the sale is the
fact, so the sale is a **new** document and the quotation is marked
`converted` with `converted_sale_id` naming it. The conversion is gated on
`sales.create` — turning a quote into a sale is a sale — and a repeat of the
same `Idempotency-Key` returns the original sale rather than posting a
second one.

**An unsent quote still lapses.** A nightly job marks any quotation whose
`valid_until` has passed `expired`, so a quote left open does not sit
looking live forever.

**The frontend now lists the server's quotations.** The `/sales/quotations`
page was a placeholder that said the endpoint did not exist; it now shows the
server's rows, the server's statuses and the server's money, and the row
menu offers **only** the moves the status allows — a `draft` can be sent, a
`sent` quote can be accepted or rejected, an `accepted` quote can be
converted, and a `converted` one has nothing left to do. The
`UNAVAILABLE_ENDPOINTS.quotations` entry is gone.

### 13.6 What shipped in Phase 9 — Wave 6: the notifications

**The gap was a missing endpoint, not a missing screen.** The permission key
`notifications.manage` and the `notification_preferences` JSONB column on
`staff_members` had always existed, but there was no model, no table, no
service, no generator and no route. The `/notifications` page said so on the
screen, and the top bar's bell showed **three invented notifications** about
a shop that did not exist.

**The schema.** Migration `0016_notifications` creates two tables —
`notifications` (14 columns) and `notification_recipients` (7 columns).
The live schema at head `0019` is
**74 tables · 998 columns · 174 foreign keys · 70 permissions in 15 groups ·
19 number sequences · 5 roles · 6 customer groups**. The two tables beyond
the contract's 72 are `audit_chain_state` and `alembic_version`.

**Two tables, because an inbox is per person.** A notification is a *fact*
about the shop — a batch is expiring, a medicine has fallen to its reorder
level — and that fact is the same for everybody who needs to know about it.
So the fact is **one row** in `notifications`, and each person who has to
see it gets **one row** in `notification_recipients`. The content is
append-only; the delivery state is not. `read_at` and `dismissed_at` are the
only things that change, and they change because the person acting changed
them.

**Reading your own inbox is not an administrative act.** The contract
already named `notifications.view`, but the catalogue held only
`notifications.manage` — which **only the Administrator had** — so a
cashier could not read their own alerts. Wave 6 added `notifications.view`
to the catalogue, granted it to every role, and seeded it in migration
`0017_seed_notifications_view`, following the precedent of migration
`0013`. `notifications.manage` stays with the Administrator alone:
*generating* notifications for other people is not the same act as
*receiving* them.

**The generator cannot repeat itself.** The scheduled job runs on the same
cron entry as the expiry job, and the shop's state does not change between
two runs: a batch that was expiring yesterday is still expiring today. A
notification therefore carries a `dedupe_key` under a **partial unique
index**, so a condition that is still true does not raise a second alert,
and a condition that was resolved and came back raises a **new** one.

**The content is a catalogue key, never a sentence.** A notification row
stores `title` and `message_key` as **keys** into the message catalogue and
carries the values in `message_params`. The server never writes English or
Bengali into a row, so a notification can be shown in the member's language
without the server knowing what language it is in (F-111).

**The bell and the page read one source (F-86).** Both now call
`GET /api/v1/notifications`. They cannot disagree about what is in the
inbox, because there is only one answer to that question. The bell's
failure state is deliberately **not** "0 unread" — a failure sets the count
to unknown rather than to a number that would read as "nothing to do".

### 13.7 What shipped in Phase 9 — Wave 7: the bank details, the palette and the tender switch

Wave 7 closed the **last three** of the eleven gaps. Like Waves 4–6, the
work was **building the endpoint**, not rewording the screen: each of the
three screens had been honest about its missing backend, and each now reads
the server's answer.

**The schema.** Migration `0018_bank_and_appearance` creates two tables —
`bank_accounts` (11 columns) and `appearance_settings` (4 columns). The live
schema at head `0019` is
**74 tables · 998 columns · 174 foreign keys · 70 permissions in 15 groups ·
19 number sequences · 5 roles · 6 customer groups**. The two tables beyond
the contract's 72 are `audit_chain_state` and `alembic_version`.

**A bank account is retired, not deleted.** `bank_accounts` carries
`deleted_at`, and `DELETE /api/v1/settings/bank-accounts/{id}` sets it
rather than dropping the row. The reason is the paper: the account number
is printed on an invoice, and an invoice is a thing that has already been
handed to a customer. A hard delete would leave that paper pointing at an
account that no longer exists, and there would be no row left to answer
"which account was on invoice PH2601-0001?". The account number is
**redacted from the logs** (`REDACTED_KEYS`) but is carried whole in the
response, because the owner has to be able to read it back against the
bank's own paperwork (DEC-39).

**The account number is a string.** `account_number` is `VARCHAR(64)`, not
an integer, because it may carry leading zeros — and a leading zero
dropped by an integer round-trip is an account number that no longer
exists. `routing_number` is `VARCHAR(32)` and nullable: a shop paid into a
mobile wallet has no routing number, and the column says so rather than
holding an empty string that looks like a real value.

**The palette is an override, not a replacement.** `appearance_settings` is
a **single-row** table seeded with an empty map. The compiled-in palette in
`globals.css` is the floor; each key in the stored map overwrites one CSS
custom property on `:root`. The frontend applies the server's map to
`document.documentElement`, so every screen moves at once — overriding a
subtree would leave the sidebar, the modal and the top bar on the old
colours. The map is **replaced whole** on save, not merged, so removing an
override actually removes it rather than leaving a stale value behind. The
token set is closed (43 CSS custom-property names) and every value must be
a hex colour, so the screen cannot be handed something it cannot paint.

**A tender is switched off, never deleted.** `PATCH
/api/v1/payment-methods/{id}` sets `is_active`. A tender used on a posted
sale **must not be deleted** — the sale's payment row points at it, and the
row must keep resolving to something meaningful. So the switch is the only
way to retire a tender, and the endpoint refuses to deactivate the **last**
active tender, because a shop with no tender cannot take money.

**The read and the write are not the same permission.** `GET
/api/v1/payment-methods` is `sales.access` — the till needs to read the
tenders it can pay with. `PATCH /api/v1/payment-methods/{id}` is
`settings.payment_settings` — turning a tender off is the owner's
decision, not the cashier's.

### Frontend integration sequence

1. Typed API client and common error handler.
2. Authentication and session handling.
3. TanStack Query hooks for catalogue and list pages.
4. Replace static category, brand, unit and medicine arrays with API calls.
5. Loading, empty, error and permission-denied states on every page.
6. Wire inventory read pages.
7. Wire create and update forms with server validation.
8. Build the POS flow against the online API.
9. ~~Add IndexedDB and offline state~~ — removed; online-only.
10. ~~Add sync status and stale-data indicators~~ — removed.
11. Add report APIs and remove hardcoded dashboard metrics.
12. Extract the message catalogue per module as each module is touched.
13. Locale switcher (`en` + `bn`) through `MessageProvider`.

All steps are complete.

---

## 14. Deployment

```
frontend   Next.js application
backend    FastAPI application
db         PostgreSQL (local, not exposed to the LAN)
proxy      local reverse proxy or same-origin routing (TLS termination)
worker     optional background job runner
```

- Runs on a dedicated shop computer or small local server. PostgreSQL is local
  and only the API connects to it.
- **Do not add Redis, Celery, Kafka or microservices** because they are common
  in production systems. Start with a modular monolith. Add a durable queue
  when there is a real need for retries, scheduled work or tasks that must
  survive process restarts.
- The repository currently contains no Docker or reverse-proxy files. Run the
  API with `uvicorn app.main:app` from `backend/` after installing
  `backend/requirements.txt`, and run the frontend with `npm run build` /
  `npm run start` from `frontend/`. Route `/api/*` to the API on the same
  origin so the session cookie remains first-party. Keep PostgreSQL off the
  LAN and terminate TLS at the local proxy.
- **Backups** are implemented through the CLI:
  `python -m app.cli backup` takes an encrypted generation;
  `python -m app.cli verify-backup` opens the newest generation and checks it
  against its manifest; `python -m app.cli restore-drill` restores the newest
  generation into a **scratch** database and verifies the row counts, schema
  version, audit hash chain and login-critical rows without touching the live
  database. Every generation is sealed with `BACKUP_ENCRYPTION_KEY`, which is
  deliberately **not** the session secret. Attachment bytes travel with the
  database dump.
- Backups: scheduled, multiple generations, encrypted, at least one off the
  shop computer, and **restored regularly** — a backup that has never been
  restored is not a verified backup. Retention is bounded by both a count and
  an age; the off-machine copy is `BACKUP_OFFSITE_ROOT`.
- Updates are versioned. A backup is taken before migrations. Migrations run as
  a controlled deployment step. Health checks are verified after upgrade.
- Seed scripts are versioned and idempotent: pharmacy profile placeholder, one
  default location, categories, forms, units, payment methods, tax rules (only
  after DEC-7), default customer group, walk-in customer, system roles, the
  permission catalogue and role-permission mappings.
- The initial owner account is created through a **secure bootstrap process** —
  never a hardcoded password in source control.
- **Do not seed fake production medicines, suppliers, customers, prescriptions
  or sales as if they were real data.**

---

## 15. Frontend conventions to preserve

The design system is a deliberate asset. The backend changes the data; the
interface stays.

- 4–5px radii, hairline rules, flat panels, no new shadows.
- Reuse the existing primitives — `data-table.tsx`, `toolbar.tsx`, `modal.tsx`,
  `status-badge.tsx`, `row-menu.tsx`, `pagination.tsx`, `summary-card.tsx` —
  do not replace them.
- The `Modal` behaviour is preserved: `role="dialog"`, `aria-modal="true"`,
  Escape to close, backdrop click to close, focus trap with a Tab loop,
  autofocus on first focusable, focus restoration on close, body scroll lock.
  These are already correct and accessibility-critical at a busy counter.
- `DataTable` renders both an empty `<tbody>` and the empty message.
- `StatusBadge` tone vocabulary is a **presentation** concern. Extend the set
  if needed; the underlying status stays a code.
- Theme is persisted to `localStorage["bunotiq-theme"]`, initialised by
  `public/theme-init.js` to avoid a flash.
- Fonts: Instrument Sans, Newsreader, IBM Plex Mono, as defined in
  `globals.css`. Radius `--radius: 0.4375rem`.
- `cn` comes from the `cn` package via `src/lib/utils.ts` — do not reimplement.

---

## 16. Known gaps in the current code

Fix in the order listed. Each is a real defect, not a stylistic preference.
**Fixed** means the gap is closed and the fix is proven by a test.

| # | Gap | Where |
|---|---|---|
| 1 | ~~Cart line is `{id, qty}` against an aggregate `stock` — no batch, no expiry, no FEFO~~ — **fixed in Phase 6**: the cart line is `{ medicine_id, batch_id, unit_id, quantity }` and the server picks the batch by FEFO | `sales/pos/page.tsx` |
| 2 | ~~Both footer buttons clear the cart; no payment step~~ — **fixed in Phase 6**: one "post sale" action takes the tender, posts the sale and renders the receipt | `sales/pos/page.tsx` |
| 3 | ~~`TAX_RATE = 0.1` hardcoded; Tax Settings page ignored~~ — **fixed in Phase 6**: the constant is deleted and the tax comes from the server's dry run | `sales/pos/page.tsx` |
| 4 | ~~Search does not match barcode, despite the scanner hint~~ — **fixed in Phase 6**: Enter in the search field resolves the barcode through `GET /barcodes/lookup` | `sales/pos/page.tsx` |
| 5 | ~~`generic` means dosage form on POS, INN name on inventory~~ — **fixed in Phase 6**: the POS reads `generic_name` for the INN name and `form.name` for the dosage form, separately | `sales/pos/page.tsx` |
| 6 | ~~Customer-group discount defined but never applied at the till~~ — **fixed in Phase 6**: the till sends the `customer_id`, the server resolves the group and applies the rate, and the group discount is **displayed** | `sales/pos/page.tsx`, `customers/groups` |
| 7 | Administrator has 24 of 41 permissions; `"All Access"` tag is hardcoded — **fixed in Phase 2**: the Administrator holds all **63**, and the tag is computed | `app/core/permissions.py`, `staff/roles/page.tsx` |
| 8 | No Prescriptions permission group; clinical notes visible to all — **fixed in Phase 2**: the group exists and `prescriptions.clinical_notes.view` is enforced server-side | `app/core/permissions.py`, `prescriptions/details` |
| 9 | ~~`nav-data.ts` has no `permission` field; every item renders for everyone~~ — **fixed**: every item and child carries the server's permission key, and `useVisibleNav` filters on it; a group whose children are all hidden disappears with them | `components/layout/nav-data.ts`, `components/layout/use-visible-nav.ts` |
| 10 | ~~`formatCurrency` hardcodes USD~~ — **fixed in Phase 6**: the currency is BDT, with South Asian grouping and Latin digits in both locales | `lib/format.ts` |
| 11 | ~~No date formatter exists at all~~ — **fixed in Phase 6**: `formatDate` and `formatDateTime` format in `Asia/Dhaka` | `lib/format.ts` |
| 12 | ~~Reference numbers use 20+ inconsistent schemes; `TXN-` used for two concepts~~ — **fixed**: one server-side allocator (`number_sequences`) mints every business number; `TXN-` is the financial ledger alone and the customer ledger uses `CTX-` | `app/models/number_sequences.py` |
| 13 | ~~GRN table column `"PO #"` filled with `PUR-` values~~ — **fixed in Phase 6**: `grn_number`, `po_number` and `purchase_number` are three columns reading three fields | `purchases/goods-received` |
| 14 | ~~Adjustments have 4 types; `restock` is missing; `Expiry` has no tile~~ — **fixed in Phase 9 Wave 4**: the adjustment screen carries all **five** types, and the server now has an endpoint behind it that accepts all five. The expiry screen's tile is computed from the batch date and never stored | `inventory/adjustments`, `inventory/expiry` |
| 15 | ~~Sales-return statuses (`Approved`/`Pending`) differ from purchase returns~~ — **fixed in Phase 6**: both pages speak `pending`, `approved`, `rejected`, `completed`, from one set of message keys | `sales/returns`, `purchases/returns` |
| 16 | `"Senior"` vs `"Senior Citizen"` spellings; five language options with no behaviour — **fixed in Phase 6 for the customer surfaces**: the group name comes from the API. **The `reports/customers` page is fixed in Phase 7**: it reads `GET /reports/customers` and shows the group's own revenue, not mock rows | `customers`, `customers/groups`, `reports/customers` |
| 17 | ~~`RowMenu` renders a button with no menu; `ViewButton` has no handler~~ — **fixed**: `RowMenu` opens, dismisses and closes on a change of actions, and renders **no button** when a row has no action; the View button opens the record it names | `inventory/row-menu.tsx` |
| 18 | ~~Barcode SVG is decorative (FNV-1a + LCG bars), not scannable~~ — **fixed**: the bars are real **Code 128** (data, check digit and stop pattern computed) or **EAN-13**, rendered at a fixed module width so a scanner reads the right ratios | `inventory/barcode.tsx` |
| 19 | ~~Catch-all renders "Coming soon" instead of 404~~ — **fixed**: the catch-all is deleted and `(dashboard)/not-found.tsx` says the address is wrong, in both locales, naming the dashboard as the way back (DEC-33) | `(dashboard)/not-found.tsx` |
| 20 | ~~Reference-data dropdowns are truncated subsets (6 of 10 categories, 5 of 6 brands, 5 of 8 units)~~ — **fixed**: the dropdowns read the whole reference set from the server | add-medicine/add-brand/add-unit modals |
| 21 | ~~`backend/requirements.txt` is empty~~ — **fixed**; runtime pins in `requirements.txt` | `backend/` |
| 22 | ~~`backend/app/main.py` uses `allow_origins=["*"]` with credentials~~ — **fixed**; an explicit `CORS_ORIGINS` allowlist, with `Idempotency-Key`, `X-CSRF-Token` and `X-Correlation-ID` allowed | `backend/app/main.py` |
| 23 | ~~`backend/app/config.py` is JWT-based; `.env` holds a committed secret~~ — **fixed**; opaque session settings with a `SecretStr` secret that has no default, and `.env` is gitignored | `backend/` |
| 24 | ~~`AGENTS.md` is empty~~ — **fixed** | repo root |
| 25 | ~~`backend/app/api/routes.py` was empty~~ — **fixed**; `master_router` now exists, so `app.main` imports and the API boots | `backend/app/api/routes.py` |
| 26 | ~~Interactive API docs exposed in production~~ — **fixed**; `/docs`, `/redoc` and `/openapi.json` are disabled when `APP_ENV=production` | `backend/app/main.py` |
| 27 | ~~`stock_movements` is specified append-only but has no trigger~~ — **fixed in Phase 8**: migration `0011` gives the table the `bunotiq_append_only()` guard, so a movement row can no longer be edited or deleted | `alembic/versions/` |
| 28 | ~~A posted sale's money columns were mutable at the database level~~ — **fixed in Phase 8**: `bunotiq_sales_money_immutable()` refuses any change to the money columns of a posted sale and permits only the documented lifecycle transitions (void, return, payment) | `alembic/versions/` |
| 29 | ~~The audit trail could not prove it had not been edited~~ — **fixed in Phase 8**: every row carries a SHA-256 hash of its own contents chained to the previous row, and `GET /api/v1/audit-logs/verify` recomputes the chain | `app/services/audit_integrity_service.py` |
| 30 | ~~Revoking a device only set its status, so a stolen terminal kept its staff sessions alive~~ — **removed** with the offline-first architecture; devices and sync no longer exist | — |
| 31 | ~~The three stock writes had no endpoint, so the adjustments, transfers and counts pages were `UnavailablePanel``s~~ — **fixed in Phase 9 Wave 4**: the six tables, the services, the router and the three pages are built; the transfer page can move the stock (dispatch **and** receive) and the count page can post the count | `app/api/routers/stock_documents.py`, `inventory/adjustments`, `inventory/transfers`, `inventory/counts` |
| 32 | ~~The transfers page had no way to move stock at all~~ — **fixed in Phase 9 Wave 4**: a transfer has two acts and the page now offers both — *dispatch* takes the quantity out of the source, *receive* puts it into the destination | `inventory/transfers` |
| 33 | ~~The counts page could not post the count, and posting is what snapshots the system's quantity and writes the movements~~ — **fixed in Phase 9 Wave 4**: a draft count offers **post**, and the count's variance is signed — a shortfall is negative | `inventory/counts` |
| 34 | ~~The quotations had no endpoint, so `/sales/quotations` was an `UnavailablePanel`~~ — **fixed in Phase 9 Wave 5**: the two tables, the service, the eight routes and the page are built; the screen lists the server's quotations and the row menu offers only the moves the status allows | `app/api/routers/quotations.py`, `sales/quotations` |
| 35 | ~~The quotations page had no way to raise a quote, and a quote the customer took had no way to become a sale~~ — **fixed in Phase 9 Wave 5**: the form raises a **draft** with no price field (the server prices it, ACC-16), and an **accepted** quotation converts to a sale in **one transaction** | `components/quotations`, `app/services/quotation_service.py` |
| 36 | ~~The notifications had no endpoint, so `/notifications` was an `UnavailablePanel` and the top bar's bell showed three invented rows~~ — **fixed in Phase 9 Wave 6**: the two tables, the service, the scheduled generator and the six routes are built, and both the page and the bell now read `GET /api/v1/notifications` (F-86) | `app/api/routers/notifications.py`, `notifications/page.tsx`, `components/layout/notifications-menu.tsx` |
| 37 | ~~The inbox was guarded by `notifications.manage`, which only the Administrator held, so no other role could read its own alerts~~ — **fixed in Phase 9 Wave 6**: `notifications.view` joined the catalogue, every role holds it, and migration `0017` seeded it | `app/core/permissions.py`, `alembic/versions/0017_seed_notifications_view.py` |
| 38 | ~~The notification settings screen held five invented preferences in local state with no save button~~ — **fixed in Phase 9 Wave 6**: it reads and writes `GET`/`PATCH /api/v1/notifications/preferences`, and the toggles show the server's answer | `settings/notifications/page.tsx`, `lib/api/notifications.ts` |
| 39 | ~~The bank details had no endpoint, so the payment settings screen could not show the shop's own banking details~~ — **fixed in Phase 9 Wave 7**: the `bank_accounts` table, the service and the five routes are built, and the screen lists the server's accounts, marks the default, and lets the owner add, edit and retire one | `app/api/routers/settings.py`, `app/services/bank_account_service.py`, `components/settings/bank-accounts.tsx` |
| 40 | ~~The appearance screen held five invented hex colours and could not save them~~ — **fixed in Phase 9 Wave 7**: the palette is read from and written to `GET`/`PUT /api/v1/settings/appearance`; the screen shows the server's overrides, applies them to the document, and the editor sends only the tokens the operator actually changed | `app/api/routers/settings.py`, `app/services/appearance_service.py`, `components/settings/appearance-palette.tsx` |
| 41 | ~~A tender used on a posted sale could not be taken out of service without deleting it~~ — **fixed in Phase 9 Wave 7**: `PATCH /api/v1/payment-methods/{id}` switches a tender off, the endpoint refuses to deactivate the last active tender, and a tender in use is never deleted | `app/api/routers/sales.py`, `app/services/payment_method_service.py`, `components/settings/payment-methods.tsx` |

---

## 17. Definition of done

A module ships when:

1. Its endpoints exist, are documented, and enforce permissions server-side.
2. Its screens show all eight UI states (§11) and use the message catalogue.
3. Its data comes from the API — no hardcoded arrays remain in the module.
4. Its money and stock maths match the server exactly, verified by a test.
5. Its mutations are idempotent and write to the audit log.
6. Its acceptance criteria in §11 pass.
7. It works in Bangla and in all four print widths.

The release ships when every phase in §13 completes, the checklist in §10 is
green, and a backup has been restored from scratch on a clean machine.

---

## Appendix — Source index

| Path | What it defines |
|---|---|
| `docs/decisions.md` | DEC-1…DEC-40 resolutions — rationale, status, what each blocks |
| `docs/database-planning.md` | ERD and data dictionary for the current online schema |
| `docs/features-planning.md` | Feature-by-feature work list (F-01…F-129) |
| `backend/app/core/permissions.py` | RBAC catalogue, roles, default grants — the only source of truth |
| `frontend/src/components/layout/nav-data.ts` | Navigation tree; every item carries its permission key |
| `frontend/src/app/(dashboard)/sales/pos/page.tsx` | POS layout and cart shape |
| `frontend/src/lib/format.ts` | Currency/number formatting (BDT) |
| `frontend/src/app/globals.css` | Design tokens, fonts, radius |
| `frontend/next.config.ts` | CSP and security headers |
| `backend/app/main.py` | App factory, CORS, media mount |
| `backend/app/config.py` | Settings, database URL, opaque session settings |
| `backend/app/database/session.py` | Async engine, `SessionDep` |
| `backend/alembic/env.py` | Migration wiring to `Base.metadata` |
| `backend/app/services/stock_write_service.py` | The one writer for the three stock writes (DEC-37) |
| `.agents/skills/pos-checkout/SKILL.md` | Normative checkout behaviour |
| `.agents/skills/i18n-bangla/SKILL.md` | Normative i18n behaviour |
| `.agents/skills/security-review/SKILL.md` | Normative security behaviour |
| `AGENTS.md` | Working rules for agents working in this repo |
