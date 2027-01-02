# Remaining APIs — Completion Report (Archived)

Status: **Complete** — verified 2 January 2027 (Phase 13 of
`docs/remaining-apis-implementation-plan.md`).

The original audit compared every route in `backend/app/api/routers/` against
the API client (`frontend/src/lib/api/`) and its usage in pages/components
(`frontend/src/`). All 69 endpoints that were originally missing a wrapper or
a UI call site are now implemented and wired.

## Final status

- **Total backend endpoints:** 189
- **Implemented and used in the frontend UI:** 189
- **Remaining:** 0
  - **No frontend API client wrapper at all:** 0
  - **Client wrapper exists, but no UI screen/component uses it:** 0

An endpoint is counted as implemented only when a page/component reaches it
through a frontend API function. `GET /attachments/{attachment_id}/content`
is reached through the URL builder `prescriptions.ts:attachmentContentUrl`
(rendered in `attachment-preview-modal.tsx`), not a `fetch` helper.

## Coverage by module (final)

| Module | Backend endpoints | Implemented in UI | Remaining |
|---|---:|---:|---:|
| audit | 4 | 4 | 0 |
| auth | 9 | 9 | 0 |
| catalogue | 33 | 33 | 0 |
| customers | 9 | 9 | 0 |
| dashboard | 1 | 1 | 0 |
| finance | 18 | 18 | 0 |
| health | 3 | 3 | 0 |
| notifications | 6 | 6 | 0 |
| prescriptions | 12 | 12 | 0 |
| purchasing | 25 | 25 | 0 |
| quotations | 8 | 8 | 0 |
| reports | 1 | 1 | 0 |
| roles | 7 | 7 | 0 |
| sales | 10 | 10 | 0 |
| settings | 12 | 12 | 0 |
| staff | 10 | 10 | 0 |
| stock | 4 | 4 | 0 |
| stock_documents | 12 | 12 | 0 |
| tax_rules | 5 | 5 | 0 |
| **Total** | **189** | **189** | **0** |

---

## Resolved endpoints (all 69)

### Audit (3)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/audit-logs/verify` | `audit.ts:verifyAuditChain` | `audit-integrity-panel.tsx` |
| POST | `/api/v1/audit-logs/verify/rebuild` | `audit.ts:rebuildAuditChain` | `audit-rebuild-modal.tsx` |
| GET | `/api/v1/audit-logs/{audit_log_id}` | `audit.ts:getAuditLog` | `audit-log-detail-modal.tsx` |

### Auth & own password (4)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| POST | `/api/v1/auth/2fa/enrol` | `auth.ts:enrolTwoFactor` | `two-factor-section.tsx` |
| POST | `/api/v1/auth/2fa/verify` | `auth.ts:verifyTwoFactor` | `two-factor-section.tsx` |
| POST | `/api/v1/auth/2fa/disable` | `auth.ts:disableTwoFactor` | `two-factor-section.tsx` |
| POST | `/api/v1/staff/me/password` | `staff.ts:changeOwnPassword` | `profile/page.tsx` |

### Catalogue (14)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| PATCH | `/api/v1/categories/{category_id}` | `catalogue.ts:updateCategory` | `categories/page.tsx` |
| PATCH | `/api/v1/brands/{brand_id}` | `catalogue.ts:updateBrand` | `brands/page.tsx` |
| PATCH | `/api/v1/units/{unit_id}` | `catalogue.ts:updateUnit` | `units/page.tsx` |
| POST | `/api/v1/medicine-forms` | `catalogue.ts:createMedicineForm` | `medicine-forms/page.tsx` |
| PATCH | `/api/v1/medicine-forms/{form_id}` | `catalogue.ts:updateMedicineForm` | `medicine-forms/page.tsx` |
| DELETE | `/api/v1/medicine-forms/{form_id}` | `catalogue.ts:deleteMedicineForm` | `medicine-forms/page.tsx` |
| POST | `/api/v1/manufacturers` | `catalogue.ts:createManufacturer` | `manufacturers/page.tsx` |
| PATCH | `/api/v1/manufacturers/{manufacturer_id}` | `catalogue.ts:updateManufacturer` | `manufacturers/page.tsx` |
| DELETE | `/api/v1/manufacturers/{manufacturer_id}` | `catalogue.ts:deleteManufacturer` | `manufacturers/page.tsx` |
| GET | `/api/v1/medicines/{medicine_id}` | `catalogue.ts:getMedicine` | `edit-medicine-modal.tsx` |
| PATCH | `/api/v1/medicines/{medicine_id}` | `catalogue.ts:updateMedicine` | `edit-medicine-modal.tsx` |
| GET | `/api/v1/medicines/{medicine_id}/unit-conversions` | `catalogue.ts:listUnitConversions` | `unit-conversions-modal.tsx` |
| POST | `/api/v1/medicines/{medicine_id}/unit-conversions` | `catalogue.ts:createUnitConversion` | `unit-conversions-modal.tsx` |
| DELETE | `/api/v1/unit-conversions/{conversion_id}` | `catalogue.ts:deleteUnitConversion` | `unit-conversions-modal.tsx` |

### Customers (4)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/customers/{customer_id}` | `customers.ts:getCustomer` | `customer-detail-modal.tsx` |
| PATCH | `/api/v1/customers/{customer_id}` | `customers.ts:updateCustomer` | `customer-detail-modal.tsx` |
| GET | `/api/v1/customers/{customer_id}/transactions` | `customers.ts:listCustomerTransactions` | `customer-detail-modal.tsx` |
| PATCH | `/api/v1/customer-groups/{group_id}` | `customers.ts:updateCustomerGroup` | `customers/groups/page.tsx` |

### Finance (9)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| POST | `/api/v1/cash-registers` | `finance.ts:createCashRegister` | `register-session-modals.tsx` |
| GET | `/api/v1/cash-register-sessions/{register_session_id}` | `finance.ts:getRegisterSession` | `register-session-modals.tsx` |
| POST | `/api/v1/cash-register-sessions/{register_session_id}/review` | `finance.ts:reviewRegisterSession` | `register-session-modals.tsx` |
| GET | `/api/v1/expenses/{expense_id}` | `finance.ts:getExpense` | `expense-modals.tsx` |
| PATCH | `/api/v1/expenses/{expense_id}` | `finance.ts:updateExpense` | `expense-modals.tsx` |
| POST | `/api/v1/expenses/{expense_id}/cancel` | `finance.ts:cancelExpense` | `expense-modals.tsx` |
| POST | `/api/v1/income` | `finance.ts:createIncome` | `income-modals.tsx` |
| GET | `/api/v1/income/{income_id}` | `finance.ts:getIncome` | `income-modals.tsx` |
| POST | `/api/v1/income/{income_id}/cancel` | `finance.ts:cancelIncome` | `income-modals.tsx` |

> Known pre-existing backend defect (recorded in Phase 6 of the plan, not
> changed here): `POST /cash-registers` constructs the ORM row with fields
> the `cash_registers` table does not provide. The frontend wrapper and UI
> are wired; the backend fix is a separate schema change.

### Prescriptions (7)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| PATCH | `/api/v1/prescriptions/{prescription_id}` | `prescriptions.ts:updatePrescription` | `edit-prescription-modal.tsx` |
| GET | `/api/v1/prescriptions/{prescription_id}/dispensings` | `prescriptions.ts:listDispensings` | `dispensings-section.tsx` |
| GET | `/api/v1/dispensings/{dispensing_id}` | `prescriptions.ts:getDispensing` | `dispensing-detail-modal.tsx` |
| GET | `/api/v1/prescriptions/{prescription_id}/attachments` | `prescriptions.ts:listAttachments` | `attachments-section.tsx` |
| POST | `/api/v1/prescriptions/{prescription_id}/attachments` | `prescriptions.ts:uploadAttachment` | `attachments-section.tsx` |
| GET | `/api/v1/attachments/{attachment_id}/content` | `prescriptions.ts:attachmentContentUrl` | `attachment-preview-modal.tsx` |
| DELETE | `/api/v1/attachments/{attachment_id}` | `prescriptions.ts:deleteAttachment` | `attachments-section.tsx` |

### Purchasing (10)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/suppliers/{supplier_id}` | `purchasing.ts:getSupplier` | `edit-supplier-modal.tsx` |
| PATCH | `/api/v1/suppliers/{supplier_id}` | `purchasing.ts:updateSupplier` | `edit-supplier-modal.tsx` |
| GET | `/api/v1/purchase-orders/{order_id}` | `purchasing.ts:getPurchaseOrder` | `purchase-order-detail-modal.tsx` |
| PATCH | `/api/v1/purchase-orders/{order_id}` | `purchasing.ts:updatePurchaseOrder` | `purchase-order-detail-modal.tsx` |
| GET | `/api/v1/goods-receipts/{receipt_id}` | `purchasing.ts:getGoodsReceipt` | `goods-receipt-detail-modal.tsx` |
| POST | `/api/v1/purchases` | `purchasing.ts:createPurchase` | `create-purchase-modal.tsx` |
| GET | `/api/v1/purchases/{purchase_id}` | `purchasing.ts:getPurchase` | `purchase-detail-modal.tsx` |
| PATCH | `/api/v1/purchases/{purchase_id}` | `purchasing.ts:updatePurchase` | `purchase-detail-modal.tsx` |
| POST | `/api/v1/purchases/{purchase_id}/post` | `purchasing.ts:postPurchase` | `purchase-detail-modal.tsx` |
| GET | `/api/v1/purchase-returns/{return_id}` | `purchasing.ts:getPurchaseReturn` | `purchase-return-detail-modal.tsx` |

### Quotations, roles, staff (6)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| PATCH | `/api/v1/quotations/{quotation_id}` | `quotations.ts:updateQuotation` | `quotation-edit-modal.tsx` |
| PATCH | `/api/v1/roles/{role_id}` | `staff.ts:updateRole` | `edit-role-modal.tsx` |
| GET | `/api/v1/staff/{staff_member_id}` | `staff.ts:getStaff` | `staff-detail-modal.tsx` |
| PATCH | `/api/v1/staff/{staff_member_id}` | `staff.ts:updateStaff` | `edit-staff-modal.tsx` |
| POST | `/api/v1/staff/{staff_member_id}/roles` | `staff.ts:setStaffRoles` | `staff-roles-modal.tsx` |
| POST | `/api/v1/staff/{staff_member_id}/reset-password` | `staff.ts:resetStaffPassword` | `reset-staff-password-modal.tsx` |

### Stock & stock documents (4)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/stock/{batch_id}/movements` | `stock.ts:listBatchMovements` | `stock-movement-ledger-modal.tsx` |
| GET | `/api/v1/stock-adjustments/{adjustment_id}` | `stock.ts:getStockAdjustment` | `stock-adjustment-detail-modal.tsx` |
| GET | `/api/v1/stock-transfers/{transfer_id}` | `stock.ts:getStockTransfer` | `stock-transfer-detail-modal.tsx` |
| GET | `/api/v1/stock-counts/{count_id}` | `stock.ts:getStockCount` | `stock-count-detail-modal.tsx` |

### Sales (3)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/sales/{sale_id}` | `sales.ts:getSale` | `sale-detail-modal.tsx` |
| POST | `/api/v1/sales/{sale_id}/void` | `sales.ts:voidSale` | `void-sale-modal.tsx` |
| POST | `/api/v1/sales/{sale_id}/returns` | `sales.ts:createSaleReturn` | `create-sale-return-modal.tsx` |

### Settings, tax rules, health (5)

| Method | Endpoint | Frontend wrapper | UI call site |
|---|---|---|---|
| GET | `/api/v1/settings/bank-accounts/{account_id}` | `settings.ts:fetchBankAccount` | `bank-accounts.tsx` |
| GET | `/api/v1/tax-rules/{rule_id}` | `tax-rules.ts:fetchTaxRule` | `tax-rules.tsx` |
| DELETE | `/api/v1/tax-rules/{rule_id}` | `tax-rules.ts:deleteTaxRule` | `tax-rules.tsx` |
| GET | `/api/v1/health` | `system.ts:fetchHealth` | `system-health.tsx` |
| GET | `/api/v1/readiness` | `system.ts:fetchReadiness` | `system-health.tsx` |

---

## Previously partial items — now closed

- **Report CSV export:** `reports.ts:getReportCsv` (`format=csv`) is used by
  `components/reports/use-report-export.ts`, which is wired into all seven
  report pages. Filename/error strings are in both locales.
- **Prescription attachment viewing:** `attachmentContentUrl` is used by
  `attachment-preview-modal.tsx`; upload/list/delete are wired through
  `attachments-section.tsx`.
- **Duplicate password endpoint:** resolved per Phase 0 — `/profile` uses
  `POST /staff/me/password`; `/settings/security` uses
  `POST /auth/password/change`. No screen calls both.

## Phase 13 verification evidence

- Endpoint coverage: all 69 endpoints above have a typed client wrapper (or
  URL helper) and at least one UI call site; 0 missing.
- i18n parity: `en.json` and `bn.json` each contain **1,842** keys with an
  identical key set; newly added placeholder keys exist in both locales and
  are referenced in the components.
- Hardcoded UI strings: added components pass the JSX/i18n scan. Five
  previously hardcoded input hints in Phase-added components (prescription
  dosage/frequency/duration, purchase batch, staff phone) were moved to the
  message catalogue.
- Idempotency: all 15 backend endpoints that require `Idempotency-Key`
  (sales create/payment/return, purchase create/return, quotation convert,
  prescription create/dispensing, expense/income create, stock
  adjustment/transfer/dispatch/receive/count post) are called through
  wrappers that send the header. Final re-verification corrected
  `createDispensing`, which had omitted the header, and its dialog now keeps
  one key per attempt for retries.
- Permissions: UI gating mirrors backend route permissions; live API checks
  confirmed unauthenticated `401`, cashier `403` on audit/tax/role actions,
  and `403 auth.csrf_failed` when the CSRF header is missing.
- Build checks: `npm run lint`, `npx tsc --noEmit`, and `npm run build`
  (65 static routes) all pass.
- Backend smoke checks against the running API (`/api/v1/health` and
  readiness `200`): all read endpoints in this report returned `200` with
  owner session; safe write cycles for manufacturers, dosage forms, unit
  conversions, tax rules, and prescription attachments (upload → content
  with `no-store` → delete) passed and cleaned up.
- Manual E2E (2 January 2027): every flow in the plan's manual checklist was
  driven live through the API — audit verify/rebuild, 2FA enrol/verify/
  disable + `staff/me/password`, full catalogue and conversion cycles,
  customer/group edit, register-session review, expense/income cycles,
  supplier/PO/GRN/purchase/return cycles, quotation reject, role and staff
  administration, bank-account and tax-rule cycles, CSV export on all seven
  reports, and health/readiness. Records the API cannot delete are left
  cancelled/rejected/disabled and marked "E2E"; the one test unit of stock
  was returned via a `subtraction` adjustment. `POST /cash-registers` still
  fails with the Phase 6 backend defect.
