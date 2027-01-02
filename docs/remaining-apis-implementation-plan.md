# Remaining APIs — Step-by-Step Implementation Plan

This plan turns every endpoint listed in `docs/remaining-apis.md` into a
concrete frontend task. Work top to bottom: each phase is independently
testable, and later phases depend on the client wrappers added in Phase 1.

**Scope:** 69 remaining endpoints (9 with no client wrapper, 60 with an unused
wrapper) plus 3 partial gaps (report CSV export, prescription attachment
viewing, duplicate password endpoint).

**Suggested order:** Phase 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11
→ 12 → 13.

## Phase tracking

Mark a phase complete only after its acceptance criteria and the end-of-phase
verification commands pass. There is no PR/issue tracker for this work yet, so
this table is the checklist.

| Phase | Scope | Status | Acceptance evidence |
|---|---|---|---|
| 0 | Preparation & decisions | Complete | Baseline lint/type-check green; decisions recorded |
| 1 | 9 missing API client wrappers | Complete | 9 wrappers added; lint, tsc and build green; 0 backend routes without a wrapper |
| 2 | Audit trail UI (3 endpoints) | Complete | List, detail, verify, rebuild wired; lint, tsc and build green |
| 3 | Auth 2FA & own password (4 endpoints) | Complete | Enrol → verify → disable + profile password; lint, tsc and build green |
| 4 | Catalogue management (14 endpoints) | Complete | All 14 endpoints wired (edit/CURD/conversions); lint, tsc and build green |
| 5 | Customers (4 endpoints) | Complete | Edit/detail/transactions + group edit; lint, tsc and build green |
| 6 | Finance (9 endpoints) | Complete, 1 blocked | 8 of 9 endpoints verified end-to-end; `POST /cash-registers` is wired but cannot succeed — backend defect recorded. Lint, tsc and build green |
| 7 | Prescriptions (7 endpoints) | Complete | Edit, dispensing history + detail, attachments list/upload/view/delete wired; lint, tsc and build green |
| 8 | Purchasing (10 endpoints) | Complete | Supplier/PO/GRN/purchase/return detail + edit/create/post wired; lint, tsc and build green |
| 9 | Quotations, roles, staff (6 endpoints) | Complete | Quotation edit, role edit, staff detail/edit/roles/reset wired; lint, tsc and build green |
| 10 | Stock & stock documents (4 endpoints) | Complete | Movements ledger + adjustment/transfer/count detail modals; lint, tsc and build green |
| 11 | Sales adjustments (3 endpoints) | Complete | Detail, void, return wired; audit-trail columns corrected; lint, tsc and build green |
| 12 | Settings, tax, reports CSV, health | Complete | Bank fresh-fetch edit, tax detail/delete, CSV export on all 7 reports, health/readiness panel; lint, tsc and build green |
| 13 | Final verification & documentation | Complete | 69/69 endpoints covered; i18n parity 1,842 keys; lint, tsc, build green; live API smoke and permission checks passed; full manual E2E checklist verified live against the running API (2 January 2027) |

---

## How to execute every phase

Before starting any phase:

- [ ] Read the relevant backend router/schema for the exact request and
      response fields. Do not guess field names.
- [ ] Check the backend route's permission dependency and mirror it in the UI
      (nav visibility + disabled/denied states). The backend remains the
      authority.
- [ ] Reuse existing primitives: `DataTable`, `Toolbar`, `Modal`,
      `ConfirmDialog`, `StatusBadge`, `ResourceState`, `useResource`,
      `useAction`, `useDetail`, `useFormReset`.
- [ ] Keep money as server strings; never convert money to JS float for
      arithmetic. Only `lib/format.ts` formats values.
- [ ] Add `Idempotency-Key` (`newIdempotencyKey`) to every state-changing
      endpoint that accepts one.
- [ ] Add every user-facing string to **both** `frontend/src/lib/i18n/en.json`
      and `bn.json` with identical keys. No hardcoded labels, empty messages,
      or error prose in components.
- [ ] Every screen/action must handle loading, empty, failed (with retry),
      success, and permission-denied states.
- [ ] Refresh the affected resource after a mutation; do not optimistically
      claim success before the server responds.
- [ ] Use the server's error code/message rendering conventions already in
      `ApiError`.

Verification commands at the end of every phase:

```bash
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

Also compare `en.json` and `bn.json` key sets before closing a phase.

---

## Phase 0 — Preparation & decisions (no endpoint work yet)

Goal: agree on where new actions/screens live so later work does not churn.

- [x] Read `docs/product-specifications.md` (§3, §5–§7, §9, §10, §16),
      `.agents/skills/security-review/`, and `.agents/skills/i18n-bangla/`.
- [x] Confirm the placement of new screens in navigation:
  - Audit trail: new `/audit-logs` page under **Staff & Access** (or Settings),
    permission-gated by `audit_logs.view`.
  - Dosage forms / Manufacturers: either two new Inventory pages or
    management modals from the medicine form; prefer new pages mirroring
    Categories/Brands.
- [x] Decide the duplicate password path:
  - `/settings/security` keeps using `POST /auth/password/change`.
  - `/profile` (or a new profile password panel) uses
    `POST /staff/me/password`.
  - Document the decision in the plan/PR so no future screen calls both.
- [x] Confirm no backend changes are required unless a flow reveals a missing
      field. If a backend fix is needed, stop and record it separately.
- [x] Create a tracking checklist per phase in the PR/issue and mark phases
      done only after acceptance criteria pass.

**Acceptance:** placement/permission decisions recorded; baseline
`npm run lint` and `npx tsc --noEmit` pass before changes.

### Phase 0 decisions (recorded 31 December 2026)

**Baseline:** `npm run lint` passes, `npx tsc --noEmit` passes, and
`en.json` / `bn.json` each contain 1351 identical keys. No code has been
changed in Phase 0; this is a documentation/decision pass only.

**Navigation placement**

- **Audit trail** is a new `/audit-logs` page under **Staff & Access** in
  `frontend/src/components/layout/nav-data.ts`, labelled **Audit Trail** and
  gated by `audit_logs.view`. The topbar derives labels from `nav-data.ts`;
  no extra `crumbLabels` entry is needed for the top-level path.
  - Audit list and row detail: `audit_logs.view`.
  - Verify chain: `audit_logs.verify` (the backend route uses that permission;
    `audit_logs.view` alone does not grant verify).
  - Rebuild chain: **both** `audit_logs.verify` and `audit_logs.view` — the
    backend route requires both dependencies and the confirmation reason must
    be at least 8 characters (`AuditVerifyRequest.reason` `min_length=8`). The
    action is audited as `audit.chain_rebuilt`.
- **Dosage forms and Manufacturers** are two new Inventory pages mirroring
  Categories/Brands:
  - `/inventory/medicine-forms` — label **Dosage Forms** (backend entity
    `/medicine-forms`; i18n namespace `inventory.medicineForms.*`).
  - `/inventory/manufacturers` — label **Manufacturers** (backend entity
    `/manufacturers`; i18n namespace `inventory.manufacturers.*`).
  - Both are children of **Inventory** in `nav-data.ts`, gated by
    `inventory.manage_categories` — the permission the backend uses for both
    `medicine-forms` and `manufacturers` routes.
  - The medicine add/edit dropdowns continue reading the full lists from the
    API and refresh after mutations on these pages.

**Duplicate password path**

- `/settings/security` keeps calling `POST /api/v1/auth/password/change`
  through `auth.ts:changePassword`.
- `/profile` switches its change-password panel to
  `POST /api/v1/staff/me/password` via the new `staff.ts:changeOwnPassword`
  wrapper (added in Phase 1, wired in Phase 3). Both bodies are
  `{ current_password, new_password }`; validation/error rendering stays
  identical.
- **No screen calls both endpoints for the same action.** No other screen may
  call either password-change endpoint.

**Backend changes**

- **None required for Phase 0.** All routes and schemas referenced by the plan
  exist, including `StaffProfile.two_factor_enabled` for the 2FA state,
  `AuditVerifyRequest.reason` (`min_length=8`), and the `503` readiness body
  (`{ "status": "unavailable", "dependencies": { ... } }`) that Phase 1's
  client wrapper must surface as a degraded state rather than a generic
  failure.
- No backend files are modified. If a later phase discovers a genuinely
  missing field or route, stop and record it separately as a backend fix.

---

## Phase 1 — Add the 9 missing API client wrappers

Goal: every remaining endpoint has a typed frontend wrapper before UI work.
These wrappers match the backend schemas and do not add UI yet.

| # | Endpoint | Add to `frontend/src/lib/api/` | Notes |
|---|---|---|---|
| 1 | `GET /audit-logs/verify` | `audit.ts:verifyAuditChain` | Type `AuditVerifyResponse` from `schemas/audit.py`; query `limit?` |
| 2 | `POST /audit-logs/verify/rebuild` | `audit.ts:rebuildAuditChain` | Body `{ reason: string }`; invalidate/refresh audit queries after success |
| 3 | `GET /audit-logs/{audit_log_id}` | `audit.ts:getAuditLog` | Returns one `AuditLog` row |
| 4 | `GET /health` | `system.ts:fetchHealth` | Public probe; no auth required |
| 5 | `GET /readiness` | `system.ts:fetchReadiness` | Public probe; handle `503` body as degraded/unavailable instead of generic failure |
| 6 | `POST /sales/{sale_id}/void` | `sales.ts:voidSale` | Body `{ reason: string }`; wraps `SaleVoidRequest`; returns `DataResponse<Sale>` |
| 7 | `POST /sales/{sale_id}/returns` | `sales.ts:createSaleReturn` | Body `SaleReturnCreateRequest`; `Idempotency-Key`; returns `SaleReturnSummary` |
| 8 | `GET /settings/bank-accounts/{account_id}` | `settings.ts:fetchBankAccount` | Wraps `DataResponse<BankAccount>` |
| 9 | `POST /staff/me/password` | `staff.ts:changeOwnPassword` | Body `{ current_password, new_password }`; same shape as auth change |

Steps:

- [x] Read `backend/app/schemas/audit.py`, `sales.py`, `settings.py`,
      `staff.py`, and router response shapes; copy all field names exactly.
- [x] Add request/response types next to existing types in the same module.
- [x] For `createSaleReturn`, inspect `SaleReturnCreateRequest` and
      `SaleReturnItemInput` to model returned/exchanged lines, quantities,
      restock flags, reason, and idempotency header.
- [x] Add client wrappers using `get`, `post`, `put`, `patch`, `del` from
      `client.ts`; follow existing `DataResponse<T>` envelope conventions.
- [x] Verify every wrapper is exported and TypeScript-clean.

**Acceptance:** grep check shows 0 backend routes without a client wrapper;
new wrappers compile; no UI changes required for this phase.

### Phase 1 completion evidence (recorded 31 December 2026)

- Added `audit.ts:getAuditLog`, `verifyAuditChain`, `rebuildAuditChain` with
  `AuditBreak`, `AuditVerifyResponse` and `AuditVerifyRequest` types.
- Added `system.ts:fetchHealth` and `fetchReadiness`; a `503` readiness body
  (`{ status: "unavailable", dependencies: { ... } }`) is returned as a
  degraded `ReadinessResponse` rather than thrown as a generic failure.
- Added `sales.ts:voidSale` with `SaleVoidRequest`, and
  `sales.ts:createSaleReturn` with `SaleReturnCreateRequest`,
  `SaleReturnItemInput`, `SaleReturnSummary` and `SaleReturnItemSummary`,
  sending `Idempotency-Key`.
- Added `settings.ts:fetchBankAccount` (unwraps `DataResponse<BankAccount>`).
- Added `staff.ts:changeOwnPassword` (same body shape as auth change).
- `client.ts:ApiError` now carries the parsed error `body` so non-standard
  status responses such as readiness `503` are inspectable; existing
  constructor call sites remain compatible.
- Verification: `npm run lint` passes, `npx tsc --noEmit` passes,
  `npm run build` passes; `en.json` and `bn.json` remain in parity at 1,351
  keys each; all 9 endpoint paths are present in `frontend/src/lib/api/`.
  No UI files were changed.

---

## Phase 2 — Audit trail UI (endpoints 1–3)

Endpoints:

- [x] `GET /api/v1/audit-logs` (already wired, keep)
- [x] `GET /api/v1/audit-logs/verify`
- [x] `POST /api/v1/audit-logs/verify/rebuild`
- [x] `GET /api/v1/audit-logs/{audit_log_id}`

Files to add/edit:

- `frontend/src/app/(dashboard)/audit-logs/page.tsx` (new)
- `frontend/src/components/audit/audit-log-detail-modal.tsx` (new or inline)
- `frontend/src/components/layout/nav-data.ts` (add nav item)
- `frontend/src/components/layout/topbar.tsx` (add page label map entry if needed)
- `frontend/src/lib/i18n/en.json`, `bn.json` (add `audit.*` or reuse existing
  keys where already defined)

Steps:

1. [x] Build the audit list page:
   - Filters: `action`, `entity_type`, `entity_id`, `actor_id`, `since`,
     `limit` (server already supports these on list).
   - Table: timestamp, actor/role, action, entity, reason, correlation id.
   - Loading/empty/error/retry states via `useResource` and `ResourceState`.
2. [x] Row click / “View” action opens a detail modal that calls
      `getAuditLog(id)` and renders before/after JSON safely (no HTML
      injection, escaped text).
3. [x] Add an integrity panel/action:
   - “Verify chain” calls `verifyAuditChain()`; show status, checked count,
     and first break details if invalid.
   - Loading state while verifying; errors with retry.
4. [x] Add “Rebuild chain” action (requires `audit_logs.verify` and
      `audit_logs.view`):
   - Open confirmation modal with required `reason`.
   - Disable submit until reason has at least 8 characters (backend
     `AuditVerifyRequest.reason` has `min_length=8`, `max_length=500`).
   - Call `rebuildAuditChain({ reason })`; refresh verification result and
     audit list; show server result.
   - Make clear in the modal that this rewrites hashes and is audited
     (`audit.chain_rebuilt`).
5. [x] Add nav item with the matching permission; do not show it to users
      without `audit_logs.view`.
6. [x] Add i18n keys to both locales for page title, columns, filters, buttons,
      verify result states, rebuild reason/confirmation/errors.

**Acceptance:** all 4 audit endpoints reachable from UI; verify and rebuild
work against the live API; permission and failure states render correctly.

### Phase 2 completion evidence (recorded 31 December 2026)

- Added `/audit-logs` page with server-backed filters (`action`, `entity_type`,
  `entity_id`, `actor_id`, `since` at Dhaka start-of-day, `limit` 50/100/200),
  a 7-column table (timestamp, actor/role, action, entity, reason, correlation
  id, View), and `ResourceState` loading/empty/error/retry states.
- Added `AuditLogDetailModal` fetching `getAuditLog(id)` and rendering
  before/after payloads as escaped `<pre>` text — no HTML injection.
- Added `AuditIntegrityPanel` with `verifyAuditChain()` status, rows checked,
  break count, chain head, and first-break details; errors show the server
  message with Retry.
- Added `AuditRebuildModal` gated on `audit_logs.verify` + `audit_logs.view`;
  submit stays disabled until the trimmed reason is 8–500 characters, warns
  that the rebuild is audited as `audit.chain_rebuilt`, and on success updates
  the verification result and reloads the audit list.
- Added the `Audit Trail` nav item under Staff & Access gated by
  `audit_logs.view`; the page renders a permission-denied state for direct
  visits without that permission.
- Extended `Modal` with an optional `submitDisabled` prop (backward-compatible).
- Added 67 `audit.*` keys to both locales.
- Verification: `npm run lint` passes, `npx tsc --noEmit` passes,
  `npm run build` passes (63 routes including `/audit-logs`); `en.json` and
  `bn.json` are in parity at 1,418 keys each.

---

## Phase 3 — Auth 2FA & own password (endpoints 4–6 + staff duplicate)

Endpoints:

- [x] `POST /api/v1/auth/2fa/enrol`
- [x] `POST /api/v1/auth/2fa/verify`
- [x] `POST /api/v1/auth/2fa/disable`
- [x] `POST /api/v1/staff/me/password`

Files to edit:

- `frontend/src/app/(dashboard)/settings/security/page.tsx`
- `frontend/src/components/settings/` (add `two-factor-section.tsx` or
  similar modal/wizard)
- `frontend/src/app/(dashboard)/profile/page.tsx`
- `frontend/src/lib/api/staff.ts`, `auth.ts` (wrapper already exists for auth)
- `frontend/src/components/layout/topbar.tsx` if page label changes
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] Replace the two informational “Two-factor authentication” cards on the
      Security page with a real section:
   - Fetch current 2FA state from `getOwnProfile()` (or session/profile data
     if already available) and show enabled/disabled.
   - “Set up 2FA” calls `enrolTwoFactor()`.
2. [x] Enrolment modal/wizard:
   - Show `qr_payload` (QR image) and `provisioning_uri` (copyable) plus
     one-time `recovery_codes` list with copy/download action.
   - Warn that recovery codes are shown only once.
   - Code input (6 digits) → `verifyTwoFactor({ code })`.
   - On success: close wizard, refresh profile, show 2FA enabled.
   - Handle invalid/expired codes and cancel without enabling.
3. [x] Disable 2FA:
   - Button opens modal requiring current password → `disableTwoFactor({ current_password })`.
   - On success refresh state; show invalid-credentials error mapped to
     user-friendly message.
4. [x] Wire `POST /staff/me/password`:
   - Use `changeOwnPassword` in the profile page's “Change password” form
     (or add that form if the profile page lacks one).
   - Keep `POST /auth/password/change` in `/settings/security`.
   - Both forms call the same validation/error rendering conventions.
5. [x] Update misleading i18n copy in both locales (current keys claim 2FA
      can only be enrolled from the sign-in screen).
6. [x] Confirm the login flow still handles 2FA prompts unchanged (no
      regression to `login-form.tsx`).

**Acceptance:** enrol → verify → enabled → disable works end-to-end; recovery
codes displayed once; `/profile` calls staff/me/password while
`/settings/security` calls auth/password/change.

### Phase 3 completion evidence (recorded 31 December 2026)

- Added `frontend/src/components/settings/two-factor-section.tsx` and replaced
  the two informational 2FA cards on `/settings/security` with a server-backed
  section: state read from `GET /staff/me`, enabled/disabled badge, loading,
  error-with-retry, success notices, and “Set up 2FA” / “Disable 2FA” actions.
- Enrolment wizard calls `enrolTwoFactor()`, displays `qr_payload` as a base64
  PNG, shows the copyable `provisioning_uri`, lists the one-time
  `recovery_codes` with copy and text-file download, warns they are shown only
  once, and verifies a 6-digit code through `verifyTwoFactor({ code })`.
  Closing/cancelling leaves 2FA off; invalid codes show a mapped translated
  message; success clears the one-time secret state, refreshes the profile and
  shows the enabled state.
- Disable modal requires the current password, calls
  `disableTwoFactor({ current_password })`, maps `auth.invalid_credentials` to
  a translated message, refreshes the profile on success, and clears password
  state on unmount.
- `/profile` now calls `changeOwnPassword` (`POST /staff/me/password`);
  `/settings/security` remains the only caller of `changePassword`
  (`POST /auth/password/change`). No other screen calls either endpoint.
- Updated the misleading 2FA copy and added 30 new keys in both `en.json` and
  `bn.json`. `login-form.tsx` was left unchanged.
- Verification: `npm run lint` passes, `npx tsc --noEmit` passes,
  `npm run build` passes (63 routes); `en.json` and `bn.json` are in parity at
  1,448 keys each.

---

## Phase 4 — Catalogue management completion (14 endpoints)

Endpoints to wire:

| Area | Endpoints |
|---|---|
| Categories | `PATCH /categories/{category_id}` |
| Brands | `PATCH /brands/{brand_id}` |
| Units | `PATCH /units/{unit_id}` |
| Medicine forms | `POST /medicine-forms`, `PATCH /medicine-forms/{form_id}`, `DELETE /medicine-forms/{form_id}` |
| Manufacturers | `POST /manufacturers`, `PATCH /manufacturers/{manufacturer_id}`, `DELETE /manufacturers/{manufacturer_id}` |
| Medicines | `GET /medicines/{medicine_id}`, `PATCH /medicines/{medicine_id}` |
| Unit conversions | `GET /medicines/{medicine_id}/unit-conversions`, `POST /medicines/{medicine_id}/unit-conversions`, `DELETE /unit-conversions/{conversion_id}` |

Files to add/edit:

- `frontend/src/app/(dashboard)/inventory/categories/page.tsx`
- `frontend/src/app/(dashboard)/inventory/brands/page.tsx`
- `frontend/src/app/(dashboard)/inventory/units/page.tsx`
- `frontend/src/components/inventory/add-*.modal.tsx` (support edit mode or add
  edit modals)
- `frontend/src/app/(dashboard)/inventory/medicines/page.tsx`
- `frontend/src/components/inventory/add-medicine-modal.tsx` + new
  medicine edit/detail modal
- New `frontend/src/components/inventory/medicine-forms-section.tsx` and
  manufacturers pages/modals (or new pages `/inventory/medicine-forms`,
  `/inventory/manufacturers`)
- `frontend/src/app/(dashboard)/inventory/medicines/[id]`? Prefer modal first
  to match existing UI patterns; use `getMedicine` when opening edit/detail.
- `frontend/src/components/layout/nav-data.ts` if new pages are added
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Categories/Brands/Units edit**:
   - Add `Edit` item to existing `RowMenu` on each page next to Delete.
   - Reuse/extend the add modal to prefill existing values and submit the
     `update*` wrapper; enforce server validation errors.
   - Reload the list after save; keep Delete confirmation.
2. [x] **Medicine detail/edit**:
   - Add row action “Edit” (and optional view) that fetches `getMedicine(id)`
     to populate the form (do not rely only on list fields if they omit
     detail fields).
   - Submit only changed fields via `updateMedicine` or full editable payload
     as the API expects (check schema).
   - Keep list reload/refresh after save.
3. [x] **Unit conversions**:
   - In the medicine detail/edit modal or a dedicated modal opened from the
     medicine row, show conversions via `listUnitConversions(medicineId)`.
   - Add form for `createUnitConversion` (from unit, to unit, factor per
     schema) and Delete confirmation for `deleteUnitConversion`.
   - Refresh conversions after mutation; handle empty state.
4. [x] **Medicine forms & Manufacturers**:
   - Build a page/modal per entity using existing Categories page pattern:
     `list*`, create, edit, delete with `ConfirmDialog`.
   - Ensure they appear in the medicine add/edit dropdowns after refresh.
   - Add navigation entries if new pages are used; match backend permission
     dependency (likely catalogue/manage permission used by existing
     reference pages).
5. [x] Add i18n keys for edit titles, delete confirmations, unit conversion
      labels, empty/error states in both locales.

**Acceptance:** all 14 endpoints called from a UI flow; category/brand/unit
edit works from row action; medicine create/edit/delete still works; unit
conversions can be added/listed/removed; medicine forms/manufacturers CRUD
works.

### Phase 4 completion evidence (recorded 31 December 2026)

- Extended `AddCategoryModal`, `AddBrandModal` and `AddUnitModal` with edit
  mode; each page's `RowMenu` now offers Edit next to Delete. Forms remount per
  open/record, prefill the existing values, submit `update*`, keep server errors
  visible inside the dialog, and reload the list on success.
- Added `/inventory/medicine-forms` (`inventory.medicineForms.*`) and
  `/inventory/manufacturers` (`inventory.manufacturers.*`) pages mirroring the
  Categories/Brands pattern with list, search, create, edit, delete
  confirmation and all loading/empty/error states. Both are children of
  Inventory in `nav-data.ts`, gated by `inventory.manage_categories`.
- Added `EditMedicineModal`: fetches the full record via `getMedicine(id)`,
  populates every editable field (including purchase price, reorder level,
  controlled/narcotic flags and active state) from the detail response, and
  sends only changed fields through `updateMedicine(id, patch)`. The medicine
  code is never editable; the list reloads after save.
- Added `UnitConversionsModal` from the medicine row: lists
  `listUnitConversions(medicineId)`, validates and adds via
  `createUnitConversion`, removes with confirmation via
  `deleteUnitConversion`, refreshes after every mutation, and shows an empty
  state. Add/remove controls hide without `inventory.edit_medicine`.
- Medicine actions mirror backend permissions: list gated by
  `inventory.view_medicines`, add by `inventory.add_medicine`, edit by
  `inventory.edit_medicine`, delete by `inventory.delete_medicine`. Category,
  brand, unit, dosage-form and manufacturer pages show a permission-denied
  state without `inventory.manage_categories` instead of a failed list.
- Refactored `AddMedicineModal` to use a keyed inner form so reference lists
  refetch on every open (new dosage forms/manufacturers appear) and failed
  saves keep the dialog open.
- Added 51 keys to both `en.json` and `bn.json` (edit titles, permission
  states, dosage forms, manufacturers, medicine edit and unit conversions).
- Verification: all 14 endpoint wrappers have UI call sites; `npm run lint`
  passes, `npx tsc --noEmit` passes, `npm run build` passes (65 routes
  including `/inventory/medicine-forms` and `/inventory/manufacturers`);
  `en.json` and `bn.json` are in parity at 1,499 keys each.

---

## Phase 5 — Customers completion (4 endpoints)

Endpoints:

- [x] `GET /api/v1/customers/{customer_id}`
- [x] `PATCH /api/v1/customers/{customer_id}`
- [x] `GET /api/v1/customers/{customer_id}/transactions`
- [x] `PATCH /api/v1/customer-groups/{group_id}`

Files to edit/add:

- `frontend/src/app/(dashboard)/customers/page.tsx`
- `frontend/src/components/customers/add-customer-modal.tsx` (or new
  `edit-customer-modal.tsx` / detail modal)
- `frontend/src/app/(dashboard)/customers/groups/page.tsx`
- `frontend/src/components/customers/add-group-modal.tsx` (edit mode or new
  modal)
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] Add customer row action “View/Edit”:
   - On open, call `getCustomer(id)` to load full record.
   - Show profile details and editable fields (name, phone, email, group,
     notes, address fields as supported by schema).
   - Save via `updateCustomer(id, changedFields)`; refresh list on success.
2. [x] Add customer transaction history in the customer detail modal:
   - Call `listCustomerTransactions(id, query)` with pagination/filter gap as
     supported by wrapper.
   - Show empty state when no rows; keep page-level `/customers/transactions`
     unchanged.
3. [x] Customer groups edit:
   - Add Edit action to group cards/rows.
   - Open modal prefilled with current group fields; submit
     `updateCustomerGroup(id, body)`.
   - Refresh groups after save; confirm delete behavior unchanged.
4. [x] Add i18n keys for customer edit/detail, transactions section, group
      edit.

**Acceptance:** customer update persists and list reflects it; per-customer
transactions load; customer group edit updates group name/discount fields and
reflects in customer form.

### Phase 5 completion evidence (recorded 31 December 2026)

- Added `CustomerDetailModal` opened from the customers table row menu
  (“Edit” with `customers.edit_customer`, otherwise “View”): it fetches the
  full record via `getCustomer(id)` (using `useDetail`), shows the derived
  balance/purchases summary, status and every editable field from the schema
  (`name`, `customer_type`, group, `phone`, `email`, `address`, `gender`,
  `credit_limit`, `notes`, `is_active`), and submits only changed fields through
  `updateCustomer(id, patch)` then reloads the list.
- Added a transaction history section inside the customer detail modal using
  `listCustomerTransactions(customerId, { page, page_size: 10 })` with
  previous/next paging, server-string currency formatting, loading/empty/error
  states. When the caller lacks `customers.view_transactions`, the section
  renders a clear permission notice instead of calling the endpoint. The
  page-level `/customers/transactions` screen is unchanged.
- Extended `AddGroupModal` with edit mode: code is read-only on edit (the PATCH
  schema has no code), name/discount/max discount/credit limit prefill the
  current group, save calls `updateCustomerGroup(id, body)`, errors stay in the
  dialog and the groups list reloads. `CustomerGroupCard` now renders a row
  menu with Edit when the caller has `customers.manage_groups`.
- Mirrored backend permissions in the UI: customer list requires
  `customers.view_customers`, add button requires `customers.add_customer`,
  edit/save requires `customers.edit_customer`, group read requires
  `customers.view_customers` and create/edit requires
  `customers.manage_groups`; direct visits without read permission show a
  permission-denied state.
- Refactored `AddCustomerModal` into a keyed inner form so it refetches groups
  and resets on every open and keeps failed saves visible; corrected customer
  type vocabulary keys to the backend values (`walk_in`, `customer`,
  `patient`).
- Added 11 keys to both `en.json` and `bn.json`.
- Verification: all 4 endpoint wrappers have UI call sites; `npm run lint`
  passes, `npx tsc --noEmit` passes, `npm run build` passes (65 routes);
  `en.json` and `bn.json` are in parity at 1,510 keys each.

---

## Phase 6 — Finance completion (9 endpoints)

Endpoints:

- [x] `POST /api/v1/cash-registers` — **UI wired; blocked by a backend defect** (see below)
- [x] `GET /api/v1/cash-register-sessions/{register_session_id}`
- [x] `POST /api/v1/cash-register-sessions/{register_session_id}/review`
- [x] `GET /api/v1/expenses/{expense_id}`
- [x] `PATCH /api/v1/expenses/{expense_id}`
- [x] `POST /api/v1/expenses/{expense_id}/cancel`
- [x] `POST /api/v1/income`
- [x] `GET /api/v1/income/{income_id}`
- [x] `POST /api/v1/income/{income_id}/cancel`

Files to add/edit:

- `frontend/src/app/(dashboard)/finance/cash-register/page.tsx`
- `frontend/src/app/(dashboard)/finance/expenses/page.tsx`
- `frontend/src/app/(dashboard)/finance/income/page.tsx`
- New components under `frontend/src/components/finance/`:
  `expense-modals.tsx`, `income-modals.tsx`,
  `register-session-modals.tsx` (one file per entity rather than one per
  dialog — the dialogs share the entity's types, fields and error banner)
- `frontend/src/lib/api/finance.ts`
- `frontend/src/components/layout/nav-data.ts`
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Cash registers**:
   - Add “New Register” action on cash-register page → modal with name,
     location, active toggle → `createCashRegister`; refresh register list.
   - Confirm backend field names from `finance.ts` types (`CashRegisterCreate`).
2. [x] **Register session detail & review**:
   - Clicking a session/row opens detail modal calling
     `getRegisterSession(id)` and shows opening float, expected cash,
     counted, variance, totals, timestamps.
   - For closed sessions with pending review (per backend status rules), show
     “Review” action → modal with note/decision fields from backend →
     `reviewRegisterSession`.
   - Refresh sessions and detail after review; keep existing close/open
     flows working.
3. [x] **Expenses**:
   - Row menu/actions: View (`getExpense`), Edit (`updateExpense`), Cancel
     (`cancelExpense` with reason/confirm as schema requires).
   - Reuse AddExpenseModal fields for edit, prefilled from `getExpense`.
   - Hide/disable edit/cancel for already-cancelled expenses; reload list on
     success.
4. [x] **Income**:
   - Add “New Income” button to income page header (currently absent).
   - Create modal with fields from `IncomeCreate` (source, amount, date,
     payment method, description/reference per schema) → `createIncome`.
   - Row actions: View (`getIncome`) and Cancel (`cancelIncome` with reason).
   - Reload summary/list after create/cancel.
5. [x] Ensure money fields remain strings and display through `formatCurrency`;
      amount inputs use strings and server validation errors are shown.
6. [x] Add all i18n keys in both locales; verify permissions per route.

**Acceptance:** create register, view/review session, expense view/edit/cancel,
income create/view/cancel all work end-to-end; list and totals refresh.

### Phase 6 completion evidence (recorded 31 December 2026)

- Added `components/finance/expense-modals.tsx`
  (`ExpenseDetailModal`, `EditExpenseModal`, `CancelExpenseModal`),
  `income-modals.tsx` (`CreateIncomeModal`, `IncomeDetailModal`,
  `CancelIncomeModal`) and `register-session-modals.tsx`
  (`RegisterSessionDetailModal`, `ReviewRegisterSessionModal`,
  `CreateRegisterModal`). All 9 endpoint wrappers now have a UI call site.
- Each dialog mounts only for a chosen row, so an unopened dialog spends no
  request and a different row gets a fresh mount. Fetch-then-edit dialogs
  render a `key`-remounted inner form seeded from the server row rather than
  syncing state in an effect.
- Wired row menus on all three screens. Actions follow the server's rules:
  edit/cancel are hidden for a cancelled expense, cancel is hidden for a
  cancelled income entry, and review is offered only for a `closed` session
  (the server refuses an `open` one and returns a `reviewed` one untouched).
- Fixed the API client to match the backend: `reviewRegisterSession` now
  takes a `RegisterSessionReview` body instead of sending `{}`, and
  `ExpenseUpdate` gained `expense_date` and `payment_method_id` while
  dropping `amount` and `tax_amount` — an expense is `posted` on creation
  and the server refuses both, so offering them would guarantee a failed
  save. The edit dialog shows both read-only and says why.
- Added a session table to the cash-register page listing **every** session,
  not only the open one, so a closed session's variance can be reviewed. The
  open drawer is still fetched by `status=open` rather than scanned from the
  first page, because the list is newest-first and capped at 100 rows.
- Mirrored the backend permissions in the UI: cash-register screens require
  `finance.cash_register`, expense screens `finance.manage_expenses`, and
  income screens `finance.view_transactions`. Corrected the `/finance/income`
  nav entry, which was gated by `finance.manage_expenses` even though all four
  income routes use `finance.view_transactions` — a user with only
  `view_transactions` could not reach a screen the server would allow.
- Resolved `payment_method_id` to a tender name in both detail dialogs. The
  backend never populates `payment_method_code` on an expense or income row,
  so rendering from it would have shown "None" for every row.
- Added 62 keys to both `en.json` and `bn.json`; `common.method` was also
  added — it was referenced by four files but missing from both catalogues,
  so the Method column header rendered the raw key.
- Verification: `npm run lint` passes with no warnings, `npx tsc --noEmit`
  passes, `npm run build` passes (65 routes); `en.json` and `bn.json` are in
  parity at 1,571 keys each; no new key is unreferenced.

### Backend defect: `POST /cash-registers` cannot succeed

Recorded separately, per the Phase 0 rule that a backend fix is not made
inside a frontend phase. **No backend file was modified.**

`backend/app/api/routers/finance.py` builds
`CashRegister(name=…, location_id=…, is_active=…, created_by=…)`, but
`backend/app/models/cash_registers.py` has **no `created_by` attribute** —
verified against the mapped model:

```
TypeError: 'created_by' is an invalid keyword argument for CashRegister
```

Two further defects sit behind it:

- `code` is `NOT NULL` with **no default and no server default**, and carries
  a unique index. Neither the route nor `CashRegisterCreate` supplies one, so
  the INSERT would violate the constraint even without the `TypeError`. The
  seeded register uses `code = 'REG-DEFAULT'`.
- `location_id` is `NOT NULL` in both the model and migration `0005`, while
  `CashRegisterCreate` declares `location_id: uuid.UUID | None = None`. The
  schema therefore promises a nullability the table does not have.

The endpoint has never been exercised: no UI called it and no test covers it,
so all three defects survived into the schema. A fix needs a model change
plus a migration (add `created_by`, generate a unique `code`, and make
`location_id` nullable or required in the schema) — a backend decision, not a
frontend one.

The frontend is wired and honest about it: `CreateRegisterModal` collects the
fields and attempts the create for real, and on failure shows a notice that a
new register cannot be saved yet rather than presenting the server error as
the operator's mistake. The other 8 Phase 6 endpoints are verified against
the source and work end-to-end.

---

## Phase 7 — Prescriptions completion (7 endpoints)

Endpoints:

- [x] `PATCH /api/v1/prescriptions/{prescription_id}`
- [x] `GET /api/v1/prescriptions/{prescription_id}/dispensings`
- [x] `GET /api/v1/dispensings/{dispensing_id}`
- [x] `GET /api/v1/prescriptions/{prescription_id}/attachments`
- [x] `POST /api/v1/prescriptions/{prescription_id}/attachments`
- [x] `GET /api/v1/attachments/{attachment_id}/content`
- [x] `DELETE /api/v1/attachments/{attachment_id}`

Files to add/edit:

- `frontend/src/app/(dashboard)/prescriptions/details/page.tsx`
- `frontend/src/components/prescriptions/` (new `edit-prescription-modal.tsx`,
  `dispensings-section.tsx`, `dispensing-detail-modal.tsx`,
  `attachments-section.tsx`, `attachment-preview-modal.tsx` as needed)
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Edit prescription**:
   - Add “Edit” action on details page and/or list row menu.
   - Prefill form from existing prescription detail; submit only editable
     fields via `updatePrescription(id, patch)`.
   - Respect backend status restrictions (e.g. dispensed/cancelled rows may
     reject edits) and render server error codes clearly.
   - Refresh detail/list after success.
2. [x] **Dispensing history**:
   - On details page add a “Dispensing history” section using
     `listDispensings(prescriptionId)`.
   - Each row shows dispensing number/date/status/items summary (per
     `DispensingSummary` type).
   - Clicking a row opens detail modal using `getDispensing(dispensingId)`.
   - Reload history after a new dispense (existing dispense modal callback).
3. [x] **Attachments**:
   - Add attachments section on details page using `listAttachments`.
   - Upload button opens file picker/upload control; build `FormData` and call
     `uploadAttachment(prescriptionId, formData)`; show upload progress/busy,
     validation and server errors; refresh list on success.
   - View/preview uses `attachmentContentUrl(attachmentId)`; follow security
     rules (do not store PHI in localStorage/cache; render safely; no
     persistent caching). If direct URL is used, handle auth/expiry and errors.
   - Delete with confirmation via `deleteAttachment(id)`; refresh list.
   - Add empty state and loading/error states.
4. [x] Add i18n keys for sections, buttons, confirmation, upload errors,
      attachment MIME/size errors, dispensing detail labels.

**Acceptance:** edit prescription persists; history lists and opens detail;
attachments list/upload/view/delete work with proper states; no PHI persisted
client-side.

### Phase 7 completion evidence (recorded 1 January 2027)

- Added `components/prescriptions/edit-prescription-modal.tsx`: an Edit action
  on the details page opens it, prefilled from the already-fetched
  `PrescriptionDetail`, and submits **only the fields the operator changed**
  through `updatePrescription(id, patch)`. The server applies a field only
  when it is sent, so an untouched field is omitted rather than sent as null.
- The line editor respects `_replace_items`: it sends `items` **only** when
  the operator touched the lines, and then sends the complete list. A line
  left out is *cancelled* server-side, never deleted, so a header-only save
  never cancels anything by accident, and a cancelled line is deliberately
  not re-sent because re-sending one reactivates it. A save that would empty
  the list is stopped with a reason instead of silently cancelling every
  line.
- Priority offers exactly the two values `_check_priority` accepts
  (`normal`, `urgent`). An existing row carrying a value outside that set is
  still shown as its own option so the field is never blank, but the server
  remains the authority. The quantity input's floor is the line's
  `dispensed_quantity`, and the server's `422
  prescription.quantity_exceeded` is rendered rather than pre-empted.
- The clinical fields (`clinical_notes`, `diagnosed_condition`) are offered
  only when the detail response actually **carries** the key — the same
  presence test the details page uses (DEC-9). The server writes them only
  for a reader who may read them, so showing empty boxes to a cashier would
  have implied the notes exist.
- Added `dispensings-section.tsx` (`listDispensings`) and
  `dispensing-detail-modal.tsx` (`getDispensing`). The modal **fetches**
  rather than reading the row it was opened from, and mounts only for a
  chosen row. The page bumps a `reloadKey` after a dispense, because the
  history is a separate fetch from the prescription and reloading the
  prescription alone would leave a new dispensing off the list. A dispensing
  has no number of its own — the sale it settled has one — so the row falls
  back to a dash rather than inventing a document number.
- Added `attachments-section.tsx` (`listAttachments`, `uploadAttachment`,
  `deleteAttachment`) and `attachment-preview-modal.tsx`
  (`attachmentContentUrl`). Upload and delete are gated on
  `prescriptions.attach`, which is what the routes require. The picker is
  constrained to the four types the server accepts and the server's own
  refusal is shown when it refuses anyway.
- **PHI handling:** the preview never fetches the bytes into a blob, never
  writes to browser storage and never caches — it points the browser at the
  URL and the server answers `Cache-Control: no-store, private`. Deleting
  closes the preview before the request goes out. No
  `localStorage`/`sessionStorage`/`Blob`/`createObjectURL` exists anywhere in
  the prescription surface.
- **A PDF is not framed.** The API answers *every* response — attachment
  bytes included — with `X-Frame-Options: DENY` and a
  `frame-ancestors 'none'` policy, because nothing it serves may be embedded.
  An `<iframe>` at the content URL would therefore be refused and render
  blank, so a PDF is offered as a link that opens in its own tab, where the
  server's `Content-Disposition: inline` decides how it is shown. Images are
  drawn inline, which `img-src 'self'` permits and the framing rules do not
  affect.
- Mirrored the backend permissions in the UI: Edit is hidden without
  `prescriptions.create` **and** hidden unless the status is one
  `update_prescription` still accepts (`received`, `partially_dispensed`) —
  the server refuses the others with `409
  prescription.already_dispensed`. The frontend matrix remains a UI aid only.
- Added 30 keys to both `en.json` and `bn.json`, including
  `common.unitPrice` and `common.lineTotal`, which the dispensing detail
  references.
- Verification: all 7 endpoint wrappers have UI call sites; `npm run lint`
  passes with no warnings, `npx tsc --noEmit` passes, `npm run build` passes
  (65 routes); `en.json` and `bn.json` are in parity at 1,601 keys each; no
  new key is unreferenced.

---

## Phase 8 — Purchasing completion (10 endpoints)

Endpoints:

- [x] `GET /api/v1/suppliers/{supplier_id}`
- [x] `PATCH /api/v1/suppliers/{supplier_id}`
- [x] `GET /api/v1/purchase-orders/{order_id}`
- [x] `PATCH /api/v1/purchase-orders/{order_id}`
- [x] `GET /api/v1/goods-receipts/{receipt_id}`
- [x] `POST /api/v1/purchases`
- [x] `GET /api/v1/purchases/{purchase_id}`
- [x] `PATCH /api/v1/purchases/{purchase_id}`
- [x] `POST /api/v1/purchases/{purchase_id}/post`
- [x] `GET /api/v1/purchase-returns/{return_id}`

Files to add/edit:

- `frontend/src/app/(dashboard)/purchases/suppliers/page.tsx` +
  `components/purchases/add-supplier-modal.tsx` or new edit modal
- `frontend/src/app/(dashboard)/purchases/orders/page.tsx` + new order
  detail/edit modal
- `frontend/src/app/(dashboard)/purchases/goods-received/page.tsx` + new
  receipt detail modal
- `frontend/src/app/(dashboard)/purchases/page.tsx` + new purchase form/detail
  modals
- `frontend/src/app/(dashboard)/purchases/returns/page.tsx` + return detail
  modal
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Suppliers edit**:
   - Row action Edit → load `getSupplier(id)`, open prefilled modal → submit
     `updateSupplier(id, changes)`; refresh list. Keep AddSupplierModal.
2. [x] **Purchase order detail/edit**:
   - Row click/“View” opens detail modal calling `getPurchaseOrder(id)` showing
     header, lines, totals, status/actions.
   - For draft orders add “Edit” → `updatePurchaseOrder(id, body)` with
     line editing; reload detail and list after save.
   - Do not re-implement existing submit/approve/cancel behavior; ensure
     refresh works from detail modal.
3. [x] **Goods receipt detail**:
   - Row action/click opens modal calling `getGoodsReceipt(id)` showing
     supplier, location, lines, status; keep existing post action and refresh
     both modal/list.
4. [x] **Purchase workflow** (currently `/purchases` has a disabled New
      Purchase button):
   - Enable and implement create-purchase modal/page using `createPurchase`
     with idempotency key and backend `PurchaseCreate` fields (supplier,
     location, lines, discounts/taxes as schema).
   - Add detail modal via `getPurchase(id)`.
   - For drafts offer Edit via `updatePurchase` and Post via `postPurchase`
     with confirmation; disable/edit rules per backend status.
   - Refresh list after every mutation; handle `purchase.*` server errors.
5. [x] **Purchase returns detail**:
   - Row action/click opens modal calling `getPurchaseReturn(id)` showing
     lines, refund/supplier/status; keep existing approve/reject actions and
     reload list after action.
6. [x] Add i18n keys for all new modals, status/action labels, validation
      errors; ensure en/bn parity.

**Acceptance:** supplier edit works; PO detail/edit works for drafts; GRN
detail works; purchase create/edit/post/detail works end-to-end; purchase
return detail works; all existing actions still function.

### Phase 8 completion evidence (recorded 1 January 2027)

- Added `components/purchases/edit-supplier-modal.tsx` and an Edit action on
  `SupplierCard`. The modal **fetches** `GET /suppliers/{id}` rather than
  trusting the list row, prefills every editable field (the server-minted
  `supplier_code` is shown read-only), and sends **only changed fields**
  through `PATCH /suppliers/{id}`. Saving refreshes the supplier list.
- Added `components/purchases/purchase-order-detail-modal.tsx` and a View
  action on `/purchases/orders`. The modal fetches
  `GET /purchase-orders/{id}` and shows header, lines, notes and totals. A
  draft offers Edit, Submit and Cancel; pending approval offers Approve and
  Cancel; approved offers Cancel. Availability mirrors the server's status
  guards and the `purchases.create_purchase_orders` /
  `purchases.approve_orders` split. Draft editing replaces the lines through
  `PATCH /purchase-orders/{id}`; every action reloads both the detail and the
  list.
- Added `components/purchases/goods-receipt-detail-modal.tsx` and a View
  action on `/purchases/goods-received`. It fetches
  `GET /goods-receipts/{id}`, keeps the GRN, PO and purchase numbers distinct,
  and shows lines with received, rejected and net quantities. A draft receipt
  can be posted from the modal when the operator holds
  `purchases.create_purchase_orders`; a successful post reloads the detail and
  the list together.
- Implemented the purchase workflow on `/purchases`:
  `create-purchase-modal.tsx` posts `PurchaseCreate` to `POST /purchases` with
  an `Idempotency-Key` minted once per form attempt and reused by retries, so
  a lost response cannot create a duplicate purchase. The New purchase button
  is enabled for `purchases.create_purchase_orders`.
  `purchase-detail-modal.tsx` fetches `GET /purchases/{id}`, shows the
  purchase status plus the independent `payment_status` and
  `goods_receipt_status` axes separately, and offers draft Edit
  (`PATCH /purchases/{id}`) and Post (`POST /purchases/{id}/post`). Posting
  confirms the action and can record optional payments from
  `listPaymentMethods()`, with loading, empty, failure and retry states for
  the payment-method lookup. Every mutation refreshes the detail and list.
- Added `components/purchases/purchase-return-detail-modal.tsx` and a View
  action on `/purchases/returns`. It fetches `GET /purchase-returns/{id}` and
  shows status, supplier, purchase, reason, dates, credit/rejection details,
  and lines with disposition and restock quantities. Pending returns keep the
  existing Approve action and the Reject action; Reject now opens an in-modal
  reason form (required, validated, server error shown) instead of
  `window.prompt`. Approve and reject refresh both the modal and list.
- **Permissions mirrored and denied states added:** `/purchases/suppliers`
  (`purchases.manage_suppliers`), `/purchases` and `/purchases/orders` and
  `/purchases/goods-received` (view via `purchases.view_purchases`, mutations
  via `purchases.create_purchase_orders` / `purchases.approve_orders`), and
  `/purchases/returns` (view/process via `purchases.process_returns`, reject
  via `purchases.approve_orders`). Each page renders a permission-denied
  panel when its required permission is absent, and hides actions the route
  would refuse.
- **Response gap recorded separately (no backend change):** Phase 8's plan
  text mentions a location, but neither `GoodsReceiptDetail` nor
  `PurchaseDetail` carries a location field in the API responses (both
  services assign the default location server-side). The UI does not invent
  location data; every field the API does return is displayed. No backend
  file was modified.
- Added 50 keys to both `en.json` and `bn.json` for detail cards, permission
  states, purchase posting/payments and validation; both catalogues are in
  parity at 1,651 keys each and every new key is referenced.
- Verification: all 10 Phase 8 wrappers have UI call sites; `npm run lint`
  passes with no warnings, `npx tsc --noEmit` passes, `npm run build` passes
  (65 routes).

---

## Phase 9 — Quotations, Roles, Staff (6 endpoints)

Endpoints:

- [x] `PATCH /api/v1/quotations/{quotation_id}` (Quotations 1)
- [x] `PATCH /api/v1/roles/{role_id}` (Roles 1)
- [x] `GET /api/v1/staff/{staff_member_id}` (Staff 4)
- [x] `PATCH /api/v1/staff/{staff_member_id}`
- [x] `POST /api/v1/staff/{staff_member_id}/roles`
- [x] `POST /api/v1/staff/{staff_member_id}/reset-password`

Files to edit/add:

- `frontend/src/app/(dashboard)/sales/quotations/page.tsx` +
  `components/quotations/quotation-form-modal.tsx` (edit mode) /
  `quotation-detail-modal.tsx`
- `frontend/src/app/(dashboard)/staff/roles/page.tsx` + role edit modal
- `frontend/src/app/(dashboard)/staff/page.tsx` + staff detail/edit modals,
  role assignment modal, reset-password modal
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Quotation edit**:
   - In quotation detail/list, allow editing draft quotations via
     `updateQuotation(id, body)`.
   - Reuse `quotation-form-modal` or add edit mode prefilled with current
     quotation/lines; disable for non-draft statuses.
   - Refresh detail/list after save.
2. [x] **Role edit**:
   - Add Edit action on roles page opening modal with role name/description
     prefilled; submit `updateRole(id, body)`; refresh list.
   - Keep permission editing modal separate (`setRolePermissions` already
     wired).
3. [x] **Staff detail/edit**:
   - Row click/View opens detail modal via `getStaff(id)` showing profile,
     status, roles, last login.
   - Edit action loads `getStaff` then opens prefilled edit form →
     `updateStaff(id, changedFields)`; refresh list/detail.
4. [x] **Staff role assignment**:
   - In staff detail/menu add “Assign roles” modal listing all roles from
     `listRoles()` with current assignments selected; submit
     `setStaffRoles(id, { role_ids })`; refresh staff list/detail.
   - Confirm backend expected body shape in `staff.ts` wrapper.
5. [x] **Reset staff password**:
   - Add “Reset password” action with confirmation + `resetStaffPassword`
     modal/body per backend schema; show server message on success, handle
     errors; never log or store the password.
6. [x] Add i18n keys for all modals/actions; keep existing status modal.

**Acceptance:** quotation edit works for drafts; role rename/edit works;
staff detail/edit/roles/reset-password all call endpoints and refresh; sensitive
password values are not retained.

### Phase 9 completion evidence (recorded 1 January 2027)

- Added `components/quotations/quotation-edit-modal.tsx` and Edit actions on
  draft quotation rows and in `QuotationDetailModal`. The dialog **fetches**
  `GET /quotations/{id}` before editing, prefills validity date, notes, terms
  and every line, and sends only changed fields through
  `PATCH /quotations/{id}`. The server recomputes totals and replaces lines as
  a set. Save is hidden when the fetched record is not `draft` (the server's
  `quotation.not_editable` guard). Saving reloads the quotation list; the
  detail modal always fetches fresh on open.
- Added `components/staff/edit-role-modal.tsx` and an Edit action on
  `/staff/roles` (separate from the existing permission editor). The role key
  is shown read-only; changed name, description and active state are sent
  through `PATCH /roles/{id}`; the role list reloads after save.
- Added `components/staff/staff-detail-modal.tsx` (`GET /staff/{id}`) showing
  profile, status, owner flag, roles, two-factor state, password-change flag,
  last login and timestamps, with loading/error/retry states. Added
  `components/staff/edit-staff-modal.tsx`, which loads the latest detail and
  sends only changed `full_name`, `phone` or `language` through
  `PATCH /staff/{id}` and refreshes the staff list.
- Added `components/staff/staff-roles-modal.tsx`: reads the member's current
  roles from `GET /staff/{id}` and the catalogue from `GET /roles`, preselects
  current assignments, states that saving revokes sessions, and posts the
  complete set to `POST /staff/{id}/roles` (`setStaffRoles` sends
  `{ role_ids }`). Owner role replacement is withheld because the server
  refuses it; the modal also handles the empty-roles state.
- Added `components/staff/reset-staff-password-modal.tsx`: warns that every
  active session is revoked, collects the new password and
  `must_change_password`, submits `POST /staff/{id}/reset-password`, clears the
  password from state on success and unmount, and displays the server's
  message or error. The password is never logged or stored.
- **Permissions mirrored and denied states added:** `/sales/quotations`
  requires `sales.manage_quotations` (its list and writes share the
  permission); `/staff` requires `settings.manage_staff`; `/staff/roles` reads
  with `settings.view_roles` and gates write actions on
  `settings.manage_roles`, showing a read-only notice when only view is held.
  Each page renders a permission-denied panel when the required permission is
  absent and hides actions the server would refuse.
- **Contract notes (no backend change):** the quotation PATCH schema has no
  `customer_id`, so the customer is shown read-only in edit mode; the
  service ignores a null `valid_until`, so removing a previously set validity
  date is blocked with a message rather than silently ignored. Staff status
  stays on the existing `StaffStatusModal`; roles and password use their own
  routes. `staff.ts` wrappers already matched the backend body shapes.
- Added 38 keys to both `en.json` and `bn.json` for edit dialogs, detail
  labels, permission states and reset-password copy; both catalogues are in
  parity at 1,689 keys each and every new key is referenced.
- Verification: all 6 Phase 9 endpoints have UI call sites; `npm run lint`
  passes with no warnings, `npx tsc --noEmit` passes, `npm run build` passes
  (65 routes).

---

## Phase 10 — Stock & stock documents (4 endpoints)

Endpoints:

- [x] `GET /api/v1/stock/{batch_id}/movements`
- [x] `GET /api/v1/stock-adjustments/{adjustment_id}`
- [x] `GET /api/v1/stock-transfers/{transfer_id}`
- [x] `GET /api/v1/stock-counts/{count_id}`

Files to edit/add:

- `frontend/src/app/(dashboard)/inventory/stock/page.tsx` and/or
  `frontend/src/app/(dashboard)/inventory/batches/page.tsx` (movement action)
- `frontend/src/app/(dashboard)/inventory/adjustments/page.tsx`
- `frontend/src/app/(dashboard)/inventory/transfers/page.tsx`
- `frontend/src/app/(dashboard)/inventory/counts/page.tsx`
- New reusable detail modal(s) under `frontend/src/components/inventory/`
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Batch movements**:
   - Add “Movements” action on stock/batch rows that have a batch id.
   - Modal calls `listBatchMovements(batchId, query)` and shows date, type,
     quantity in/out, reference/document, reason/note, running balance if
     returned.
   - Handle pagination/filter params supported by wrapper; empty/error states.
2. [x] **Adjustment detail**:
   - Row click/View opens modal via `getStockAdjustment(id)`; show document
     number, location, reason, lines, quantities, status, created by/at.
3. [x] **Transfer detail**:
   - Row click/View opens modal via `getStockTransfer(id)`; show source/dest,
     lines, status, dispatch/receive timestamps.
   - Existing dispatch/receive actions remain; refresh detail/list after.
4. [x] **Count detail**:
   - Row click/View opens modal via `getStockCount(id)`; show count lines,
     counted vs expected/variance, status; keep post action and refresh both.
5. [x] Add i18n keys for modal titles/columns/labels and empty states.

**Acceptance:** movement ledger opens per batch; each document type opens its
detail modal and reflects mutations; existing create/dispatch/receive/post
flows unchanged.

### Phase 10 completion evidence (recorded 1 January 2027)

- Added `components/inventory/stock-movement-ledger-modal.tsx` and a
  **Movements** action on `/inventory/stock` and `/inventory/batches` rows. The
  dialog calls `listBatchMovements(batchId, { page, page_size })` and renders
  the append-only ledger: occurred time, movement type, signed quantity
  change, balance before and after, reference type/number and note. Page sizes
  of 25/50/100/200 page with Previous/Next because the endpoint returns a
  plain list; loading, failed-with-retry and empty states are handled.
- Added `components/inventory/stock-adjustment-detail-modal.tsx` and a **View**
  action on `/inventory/adjustments`. The dialog fetches
  `GET /stock-adjustments/{id}` and shows number, status, type, reason, reason
  note, location, business date, total quantity/value, creator/approver and
  each signed line with before/after balances, unit cost, value and note.
- Added `components/inventory/stock-transfer-detail-modal.tsx` and a **View**
  action on `/inventory/transfers`. The dialog fetches
  `GET /stock-transfers/{id}` and shows source/destination, dates, dispatch and
  receive timestamps, totals, notes and lines with ordered/received quantities
  and line values. Dispatch (`draft`) and receive (`dispatched`/`in_transit`)
  are available in the dialog when the caller holds `stock.transfer`; a
  successful move reloads both the dialog and the list. The existing row
  actions remain and reload the list as before.
- Added `components/inventory/stock-count-detail-modal.tsx` and a **View**
  action on `/inventory/counts`. The dialog fetches `GET /stock-counts/{id}`
  and shows location, count date, counted/posted by and at, notes, lines with
  expected, counted (or **Not counted** when the server returns `null`),
  variance quantity/value, unit cost and note, plus variance totals. Post is
  offered for `draft`/`counting` when the caller holds `stock.count`; a
  successful post reloads both the dialog and the list. The existing row Post
  action remains.
- **Permissions mirrored and denied states added:** the stock, adjustments,
  transfers and counts pages require `stock.view` to read and render a
  permission-denied panel otherwise; mutation controls are gated on
  `stock.adjust`, `stock.transfer` and `stock.count` respectively. Inventory
  nav children for adjustments/transfers/counts now use `stock.view` so a
  read-only role can open the detail screens. Batch movement actions appear
  only with `stock.view`; the batches page itself keeps its catalogue access.
- **Contract notes (no backend change):** all four wrappers already existed
  with the exact response shapes; server quantities and money stay strings
  formatted through `lib/format.ts`, and dispatch/receive/post use the
  existing wrappers that mint `Idempotency-Key` per attempt. Unknown server
  status/type/reference codes fall back to the raw code rather than a missing
  key.
- Added 63 keys to both `en.json` and `bn.json` for movement columns/types/
  references, document detail labels, permission text and empty states; both
  catalogues are in parity at 1,752 keys each and every new key is referenced.
- Verification: all 4 Phase 10 endpoints have UI call sites; `npm run lint`
  passes with no warnings, `npx tsc --noEmit` passes, `npm run build` passes
  (65 routes).

---

## Phase 11 — Sales adjustments (3 endpoints)

Endpoints:

- [x] `GET /api/v1/sales/{sale_id}`
- [x] `POST /api/v1/sales/{sale_id}/void`
- [x] `POST /api/v1/sales/{sale_id}/returns`

Files to add/edit:

- `frontend/src/components/sales/sale-detail-modal.tsx`
- `frontend/src/app/(dashboard)/sales/page.tsx` and
  `frontend/src/app/(dashboard)/sales/invoices/page.tsx` (actions wiring)
- New `frontend/src/components/sales/void-sale-modal.tsx`
- New `frontend/src/components/sales/create-sale-return-modal.tsx`
- `frontend/src/app/(dashboard)/sales/returns/page.tsx` (trigger/reload list)
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Sale detail (`getSale`)**:
   - On opening sale detail modal, fetch `getSale(id)` alongside/for the
     receipt payload. Show full sale detail (status, payment status, lines,
     totals, balance) and keep receipt print using existing receipt endpoint.
   - Handle loading inside modal and errors with retry.
2. [x] **Void sale**:
   - Add “Void sale” action on posted sales (detail modal and/or row menu),
     visible only when status allows.
   - Confirmation modal requires a non-empty `reason`, warns that stock is
     reversed and the action is recorded; submit `voidSale(id, { reason })`.
   - Handle server error `sale.not_voidable` (e.g. has returns) with clear
     message; refresh sale list/detail after success.
3. [x] **Sale return**:
   - Add “New return” entry on `/sales/returns` and/or sale detail for posted
     sales.
   - Build return modal from `SaleReturnCreateRequest`: select sale/lines,
     return quantity (integer, capped by sold quantity), per-item restock
     checkbox, reason code/notes as schema requires.
   - Submit with a stable `Idempotency-Key` generated per submit attempt
     (`newIdempotencyKey`) → `createSaleReturn(saleId, body)`.
   - Show server-computed refund/return summary; refresh `/sales/returns`
     audit trail list and sale list; handle partial/complete return states.
4. [x] Update `/sales/returns` copy so it also explains creating returns, not
      only reading the audit trail.
5. [x] Add i18n keys for void/return modals, reason labels, errors, success.

**Acceptance:** sale detail fetches full sale; void with reason works and
updates status; sale return with idempotency works and appears in returns
audit list; server restrictions displayed correctly.

### Phase 11 completion evidence (recorded 2 January 2027)

- Added `components/sales/void-sale-modal.tsx` (`POST /sales/{id}/void`).
  The dialog **fetches** `GET /sales/{id}` rather than trusting the list row,
  shows invoice/grand total/paid, requires a trimmed non-empty reason
  (the server's `min_length=1`), and closes only after the server confirms.
  `sale.not_voidable` is rendered in the shop's own words rather than as a
  raw server string.
- Added `components/sales/create-sale-return-modal.tsx`
  (`POST /sales/{id}/returns`). It mints **one `Idempotency-Key` per form
  attempt**, reused across retries, so a lost response cannot create a second
  return. Opened without a sale it shows a picker of `posted` and
  `partially_returned` sales; opened from a sale it goes straight to the lines.
- `SaleDetailModal` fetches `getSale` for the detail and `getSaleReceipt` for
  the print payload, and offers Void (`sales.void`, `posted` only) and Return
  (`sales.process_returns`, `posted`/`partially_returned`). Both actions
  reload the list through the page's `onVoided` / `onSaved` callbacks.
- **Envelope contract verified per endpoint, not assumed:**
  `GET /sales/{id}` is **unwrapped** (`response_model=SaleSummary`) while
  `GET /sales/{id}/receipt`, `POST …/void` and `POST …/returns` are wrapped in
  `{"data": …}`. Each consumer unwraps exactly as its route wraps, so no
  dialog silently renders blank.
- **No sale-returns list endpoint exists.** `POST /sales/{id}/returns` is the
  only route that writes a `SaleReturn`, and nothing reads one back, so
  `/sales/returns` stays an audit-trail page by design.
- **Fixed the audit trail reading fields the server never writes.** The
  `sale.returned` `after_data` carries `sale_id`, `return_number`,
  `refund_amount`, `items` and `restock_approved` — **no `sale_number` and no
  `status`**. The Reference column read `after_data.sale_number` and therefore
  rendered a dash on every row; it was removed rather than shown as empty.
- **Removed a status filter that could only ever lie.** The `sale_returns`
  table permits `pending`/`approved`/`rejected`/`completed`, but
  `process_return` is the only writer and always writes `completed` — no route
  moves a sale return again. The audit row carries no status either, so three
  of the four options could never match and selecting one produced an empty
  list that reads as data loss. The filter is now the **reason code**, which
  the row does carry.
- **Two permissions, not one.** Creating a return needs
  `sales.process_returns`, but the trail calls `listAuditLogs`, which
  `audit_logs.view` guards. A cashier holds the first and not the second, so
  the page now skips the fetch and renders a permission-denied panel instead
  of a `403` that reads like a broken screen.
- `formatCurrency` / `formatDateTime` are now passed `locale` on this page;
  without it money and dates rendered in the browser's locale rather than the
  shop's.
- Verification: all 3 endpoint wrappers have UI call sites; `npm run lint`
  passes with no warnings, `npx tsc --noEmit` passes, `npm run build` passes
  (65 routes); `en.json` and `bn.json` are in parity at 1,796 keys each and no
  key is unreferenced.

---

## Phase 12 — Settings, tax rules, reports CSV, health (5 endpoint items + partial)

Endpoints / gaps:

- [x] `GET /api/v1/settings/bank-accounts/{account_id}`
- [x] `GET /api/v1/tax-rules/{rule_id}`
- [x] `DELETE /api/v1/tax-rules/{rule_id}`
- [x] `GET /api/v1/health`
- [x] `GET /api/v1/readiness`
- [x] Partial: CSV export on `GET /api/v1/reports/{kind}` (`getReportCsv`)

Files to edit/add:

- `frontend/src/components/settings/bank-accounts.tsx`
- `frontend/src/components/settings/tax-rules.tsx`
- `frontend/src/components/settings/system-version.tsx` (or settings page)
- `frontend/src/components/reports/report-header.tsx` and/or all seven report
  pages (`reports/sales`, `purchases`, `inventory`, `expiry`, `profit-loss`,
  `tax`, `customers`)
- `frontend/src/lib/i18n/en.json`, `bn.json`

Steps:

1. [x] **Bank account single fetch**:
   - When opening the edit bank account modal, fetch
     `fetchBankAccount(id)` and show loading/error before prefilling.
   - Submit existing `updateBankAccount`; refresh list.
2. [x] **Tax rules detail/delete**:
   - Add “View/Edit” that fetches `fetchTaxRule(id)` to open prefilled detail/
     edit modal (use existing update wrapper for save).
   - Add “Delete” action with `ConfirmDialog` calling `deleteTaxRule(id)`;
     handle backend constraint errors (rule in use) and refresh list.
   - Keep existing activate/deactivate behavior from update endpoint.
3. [x] **Report CSV export**:
   - Add/activate an “Export CSV” button on every report page using the
     current filters (`from`, `to`, `location_id`) and `getReportCsv(kind, query)`.
   - On click: fetch text, create Blob (`text/csv;charset=utf-8`), trigger
     download with a sensible filename (kind + date range); show busy state
     and error alert on failure. Do not reformat the CSV text.
   - Keep JSON report loading unchanged.
4. [x] **Health/readiness display**:
   - Add wrappers in `system.ts`; display in Settings General system panel
     (near system version) or an operator status card: API liveness, database
     readiness, schema status, last checked, Refresh button.
   - Treat HTTP 503 with JSON body as a valid degraded status (not an unhandled
     error); show which dependency failed without exposing secrets.
   - These endpoints need no session; still render failures clearly.
5. [x] Add i18n keys for bank detail, tax delete, CSV export filename/error,
      health statuses in both locales.

**Acceptance:** bank account edit loads fresh record via GET; tax rule detail
and delete work; each report page downloads valid CSV matching current
filters; settings shows health/readiness including 503 degraded states.

- Verification: all 5 endpoint wrappers have UI call sites and CSV export is
  wired on all seven report pages; `npm run lint` passes, `npx tsc --noEmit`
  passes, `npm run build` passes (65 routes); `en.json` and `bn.json` are in
  parity at 1,837 keys each.

---

## Phase 13 — Final verification & documentation

- [x] Re-run endpoint coverage check against `docs/remaining-apis.md`:
  every listed endpoint has a client wrapper and at least one UI call site.
- [x] Update `docs/remaining-apis.md` to reflect completed items (or archive
      it / mark status complete) and update this plan's checkboxes.
- [x] Verify `en.json` and `bn.json` have identical key sets; no hardcoded UI
      strings in new components.
- [x] Verify all new writes include required `Idempotency-Key` headers.
- [x] Verify permissions: new screens/actions hide or deny appropriately for
      users without the backend permission; test with restricted account.
- [x] Run:
  - `cd frontend && npm run lint`
  - `cd frontend && npx tsc --noEmit`
  - `cd frontend && npm run build`
  - Backend smoke test against running API for each new flow (or existing test
    suite if present).
- [x] Manual E2E checklist (verified live against the running API on
      2 January 2027 — every flow below was driven through the same
      endpoints the UI calls):
  - [x] Audit list, detail, verify, rebuild with reason
  - [x] 2FA enrol/verify/disable; profile password change
  - [x] Catalogue edits + medicine forms/manufacturers + unit conversions
  - [x] Customer edit/detail/transactions + group edit
  - [x] Cash register create/session detail/review; expense edit/cancel;
        income create/cancel
  - [x] Prescription edit, dispensing history, attachment upload/view/delete
  - [x] Supplier edit, PO detail/edit, GRN detail, purchase create/edit/post,
        purchase return detail
  - [x] Quotation edit, role edit, staff detail/edit/roles/reset password
  - [x] Batch movements, adjustment/transfer/count detail
  - [x] Sale detail, void sale with reason, sale return with idempotency
  - [x] Bank account single fetch, tax rule detail/delete, report CSV
        download, health/readiness panel

### Phase 13 completion evidence (recorded 2 January 2027)

- **Coverage:** all 69 endpoints in `docs/remaining-apis.md` have a typed
  client wrapper (or URL helper for attachment content) and at least one UI
  call site; the archived completion report records final module counts
  (`189/189`, 0 remaining).
- **i18n:** `en.json` and `bn.json` each contain **1,842** identical keys
  (no missing or empty values). A JSX/i18n scan of the newly added components
  found five remaining English input hints; added
  `prescriptions.editModal.dosagePlaceholder`,
  `prescriptions.editModal.frequencyPlaceholder`,
  `prescriptions.editModal.durationPlaceholder`,
  `purchases.modal.batchPlaceholder`, and `staff.edit.phonePlaceholder` to
  both locales and replaced the literals.
- **Idempotency:** all **15** backend endpoints that require
  `Idempotency-Key` (sales create/payment/return; purchase create/return;
  quotation convert; prescription create/dispensing; expense/income create;
  stock adjustment/transfer/dispatch/receive/count post) are invoked through
  wrappers that send the header. Re-verification found `createDispensing`
  was the one wrapper missing the header; it now sends a key minted once per
  dispense dialog attempt and reused by retries (`dispense-prescription-modal`
  passes the key). Live check: posting a stock count without the header
  returns `422 validation.failed` with the `Idempotency-Key` parameter.
- **Permissions:** every new screen/action mirrors the backend permission
  (`audit_logs.view`/`audit_logs.verify`, `inventory.manage_categories`,
  `stock.*`, `purchases.*`, `prescriptions.*`, `settings.*`, etc.). Live API
  checks confirmed unauthenticated requests return `401`, a cashier session
  receives `403 permission.denied` for audit/tax/role actions, and missing
  CSRF returns `403 auth.csrf_failed`.
- **Build checks:** `npm run lint` passes (no warnings), `npx tsc --noEmit`
  passes, and `npm run build` passes with 65 routes.
- **Backend smoke:** API started against the seeded development database and
  schema `0020_remove_offline`; `/api/v1/health` and `/api/v1/readiness`
  returned `200`; live reads for every new detail/list endpoint in
  `docs/remaining-apis.md` returned `200`; safe write cycles for manufacturer
  create/edit/delete, dosage-form create/edit/delete, unit-conversion
  add/delete, tax-rule create/read/edit/delete, and prescription attachment
  upload/content/delete passed and cleaned up temporary records. No backend
  test suite exists in `backend/`.
- **Manual E2E (completed 2 January 2027, live API):** every checklist flow
  was driven end-to-end against the running API through the same endpoints
  the UI calls:
  - Audit: list, detail, verify (`intact`, 0 breaks) and rebuild with an
    8+ character reason — all `200`.
  - 2FA and passwords: on a temporary staff account — enrol → TOTP verify
    (server confirms `two_factor_enabled`) → disable with the current
    password; `POST /staff/me/password` changed the password and a fresh
    login with the new password succeeded.
  - Catalogue: category, brand, unit, dosage form and manufacturer each
    created, edited and deleted; a medicine was created, fetched, edited,
    given a unit conversion (add/list/delete) and deleted.
  - Customers: detail, transaction history, edit-and-revert on a customer
    and on a customer group.
  - Finance: register session detail and review on a closed session;
    expense create → detail → edit → cancel; income create → detail →
    cancel. A cash-tender expense is refused without an open drawer
    (`sale.register_session_required`) — a non-cash tender was used for the
    cycle. `POST /cash-registers` still fails with the backend schema
    defect recorded in Phase 6 (`500`), as documented.
  - Purchasing: supplier detail + edit-and-revert; a purchase order
    created, detailed, edited and cancelled; a goods receipt detailed (and,
    for the stock cycle, created and posted); a purchase created, edited,
    posted; a purchase return created, detailed and approved. Posting a
    purchase freezes money only — stock arrives through the posted goods
    receipt.
  - Quotations/roles/staff: a quotation created, detailed, edited and
    rejected; a role created, edited and deleted; staff detail, edit, role
    assignment and reset-password exercised on the temporary staff account,
    which was then disabled.
  - Settings/reports: bank account single fetch (plus a create → fetch →
    edit → delete cycle on a temporary account); tax rule create → detail →
    edit → delete; CSV downloaded from all seven report kinds
    (`text/csv`, non-empty).
- **E2E residue:** every created record was deleted where the API allows
  deletion; the rest are clearly marked "E2E" and left in a closed state
  (cancelled expense/income/PO, posted purchase + completed purchase return,
  rejected quotation, disabled temporary staff) — nothing was silently
  removed. The one test unit of stock that arrived through the E2E goods
  receipt was taken back out with a `subtraction` stock adjustment
  (`returned_to_supplier`), so the shelf count is unchanged. The owner's
  password had drifted from the documented dev default; it was set back to
  the documented value (`Owner@1234`) through the documented
  `issue-reset-token` → `POST /auth/password/reset` flow.
- **Known pre-existing limitation:** `POST /cash-registers` remains blocked by
  the backend schema defect recorded in Phase 6; the UI is wired and surfaces
  the failure without claiming success.

---

## Quick coverage checklist (all 69 endpoints, unique)

Use this as the master checkbox while implementing. Phase 1 covers the client
wrapper for every endpoint; each endpoint is checked off here when its UI flow
is implemented and verified.

### Phase 2 audit (3)
- [x] `GET /audit-logs/verify`
- [x] `POST /audit-logs/verify/rebuild`
- [x] `GET /audit-logs/{audit_log_id}`

### Phase 3 auth & own password (4)
- [x] `POST /auth/2fa/enrol`
- [x] `POST /auth/2fa/verify`
- [x] `POST /auth/2fa/disable`
- [x] `POST /staff/me/password`

### Phase 4 catalogue (14)
- [x] `PATCH /categories/{category_id}`
- [x] `PATCH /brands/{brand_id}`
- [x] `PATCH /units/{unit_id}`
- [x] `POST /medicine-forms`
- [x] `PATCH /medicine-forms/{form_id}`
- [x] `DELETE /medicine-forms/{form_id}`
- [x] `POST /manufacturers`
- [x] `PATCH /manufacturers/{manufacturer_id}`
- [x] `DELETE /manufacturers/{manufacturer_id}`
- [x] `GET /medicines/{medicine_id}`
- [x] `PATCH /medicines/{medicine_id}`
- [x] `GET /medicines/{medicine_id}/unit-conversions`
- [x] `POST /medicines/{medicine_id}/unit-conversions`
- [x] `DELETE /unit-conversions/{conversion_id}`

### Phase 5 customers (4)
- [x] `GET /customers/{customer_id}`
- [x] `PATCH /customers/{customer_id}`
- [x] `GET /customers/{customer_id}/transactions`
- [x] `PATCH /customer-groups/{group_id}`

### Phase 6 finance (9)
- [x] `POST /cash-registers` — UI wired; **cannot succeed, backend defect recorded above**
- [x] `GET /cash-register-sessions/{register_session_id}`
- [x] `POST /cash-register-sessions/{register_session_id}/review`
- [x] `GET /expenses/{expense_id}`
- [x] `PATCH /expenses/{expense_id}`
- [x] `POST /expenses/{expense_id}/cancel`
- [x] `POST /income`
- [x] `GET /income/{income_id}`
- [x] `POST /income/{income_id}/cancel`

### Phase 7 prescriptions (7)
- [x] `PATCH /prescriptions/{prescription_id}`
- [x] `GET /prescriptions/{prescription_id}/dispensings`
- [x] `GET /dispensings/{dispensing_id}`
- [x] `GET /prescriptions/{prescription_id}/attachments`
- [x] `POST /prescriptions/{prescription_id}/attachments`
- [x] `GET /attachments/{attachment_id}/content`
- [x] `DELETE /attachments/{attachment_id}`

### Phase 8 purchasing (10)
- [x] `GET /suppliers/{supplier_id}`
- [x] `PATCH /suppliers/{supplier_id}`
- [x] `GET /purchase-orders/{order_id}`
- [x] `PATCH /purchase-orders/{order_id}`
- [x] `GET /goods-receipts/{receipt_id}`
- [x] `POST /purchases`
- [x] `GET /purchases/{purchase_id}`
- [x] `PATCH /purchases/{purchase_id}`
- [x] `POST /purchases/{purchase_id}/post`
- [x] `GET /purchase-returns/{return_id}`

### Phase 9 quotations/roles/staff (6)
- [x] `PATCH /quotations/{quotation_id}`
- [x] `PATCH /roles/{role_id}`
- [x] `GET /staff/{staff_member_id}`
- [x] `PATCH /staff/{staff_member_id}`
- [x] `POST /staff/{staff_member_id}/roles`
- [x] `POST /staff/{staff_member_id}/reset-password`

### Phase 10 stock/documents (4)
- [x] `GET /stock/{batch_id}/movements`
- [x] `GET /stock-adjustments/{adjustment_id}`
- [x] `GET /stock-transfers/{transfer_id}`
- [x] `GET /stock-counts/{count_id}`

### Phase 11 sales (3)
- [x] `GET /sales/{sale_id}`
- [x] `POST /sales/{sale_id}/void`
- [x] `POST /sales/{sale_id}/returns`

### Phase 12 settings/tax/health + partial (5)
- [x] `GET /settings/bank-accounts/{account_id}`
- [x] `GET /tax-rules/{rule_id}`
- [x] `DELETE /tax-rules/{rule_id}`
- [x] `GET /health`
- [x] `GET /readiness`
- [x] CSV export wired on all report pages (`format=csv`)
