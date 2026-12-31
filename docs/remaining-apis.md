# Remaining APIs — Backend Endpoints Not Implemented in the Frontend

Generated from the current codebase: every route in
`backend/app/api/routers/` compared against API calls in
`frontend/src/lib/api/` and their usage in pages/components under
`frontend/src/`.

## Summary

- **Total backend endpoints:** 189
- **Implemented and used in the frontend UI:** 120
- **Remaining:** 69
  - **No frontend API client wrapper at all:** 9
  - **Client wrapper exists, but no UI screen/component uses it:** 60

An endpoint is counted as implemented only when a page/component reaches it
through a frontend API function. A wrapper that is defined in `lib/api` but
never imported by any page or component is listed as remaining in Section 2.

> Note: `GET /api/v1/reports/{kind}` is used for JSON reports, but its CSV
> mode (`format=csv` via `getReportCsv`) is not wired to any report page.
> See “Partial implementation notes” below.

## Coverage by module

| Module | Backend endpoints | Implemented in UI | Remaining |
|---|---:|---:|---:|
| audit | 4 | 1 | 3 |
| auth | 9 | 6 | 3 |
| catalogue | 33 | 19 | 14 |
| customers | 9 | 5 | 4 |
| dashboard | 1 | 1 | 0 |
| finance | 18 | 9 | 9 |
| health | 3 | 1 | 2 |
| notifications | 6 | 6 | 0 |
| prescriptions | 12 | 5 | 7 |
| purchasing | 25 | 15 | 10 |
| quotations | 8 | 7 | 1 |
| reports | 1 | 1 | 0 |
| roles | 7 | 6 | 1 |
| sales | 10 | 7 | 3 |
| settings | 12 | 11 | 1 |
| staff | 10 | 5 | 5 |
| stock | 4 | 3 | 1 |
| stock_documents | 12 | 9 | 3 |
| tax_rules | 5 | 3 | 2 |
| **Total** | **189** | **120** | **69** |

---

## Section 1 — No frontend API client wrapper (9)

These backend routes are not represented in `frontend/src/lib/api/` at all.

### Audit

| Method | Endpoint | Backend handler | Notes |
|---|---|---|---|
| GET | `/api/v1/audit-logs/verify` | `verify_audit_chain` | Verify the audit trail |
| POST | `/api/v1/audit-logs/verify/rebuild` | `rebuild_audit_chain` | Rebuild the audit trail |
| GET | `/api/v1/audit-logs/{audit_log_id}` | `read_audit_log` | Read one audit row |

### Health

| Method | Endpoint | Backend handler | Notes |
|---|---|---|---|
| GET | `/api/v1/health` | `health` | Process liveness probe (operational endpoint) |
| GET | `/api/v1/readiness` | `readiness` | Dependency readiness probe (operational endpoint) |

### Sales

| Method | Endpoint | Backend handler | Notes |
|---|---|---|---|
| POST | `/api/v1/sales/{sale_id}/void` | `void_sale` | Void a posted sale |
| POST | `/api/v1/sales/{sale_id}/returns` | `create_sale_return` | Process a return against a posted sale |

The sales-returns page (`/sales/returns`) currently only reads the audit trail
for `sale.returned`; it does not create a return.

### Settings

| Method | Endpoint | Backend handler | Notes |
|---|---|---|---|
| GET | `/api/v1/settings/bank-accounts/{account_id}` | `get_bank_account` | Read one bank account (list/create/update/delete are wired) |

### Staff

| Method | Endpoint | Backend handler | Notes |
|---|---|---|---|
| POST | `/api/v1/staff/me/password` | `change_own_password` | Change own password (UI uses `POST /api/v1/auth/password/change` instead) |

---

## Section 2 — Client wrapper exists, but no UI uses it (60)

Each endpoint below has a typed helper in `frontend/src/lib/api/`, but no page
or component imports/calls that helper.

### Auth (3)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| POST | `/api/v1/auth/2fa/enrol` | `two_factor_enrol` | `auth.ts:enrolTwoFactor` |
| POST | `/api/v1/auth/2fa/verify` | `two_factor_verify` | `auth.ts:verifyTwoFactor` |
| POST | `/api/v1/auth/2fa/disable` | `two_factor_disable` | `auth.ts:disableTwoFactor` |

### Catalogue (14)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| PATCH | `/api/v1/categories/{category_id}` | `update_category` | `catalogue.ts:updateCategory` |
| PATCH | `/api/v1/brands/{brand_id}` | `update_brand` | `catalogue.ts:updateBrand` |
| PATCH | `/api/v1/units/{unit_id}` | `update_unit` | `catalogue.ts:updateUnit` |
| POST | `/api/v1/medicine-forms` | `create_medicine_form` | `catalogue.ts:createMedicineForm` |
| PATCH | `/api/v1/medicine-forms/{form_id}` | `update_medicine_form` | `catalogue.ts:updateMedicineForm` |
| DELETE | `/api/v1/medicine-forms/{form_id}` | `delete_medicine_form` | `catalogue.ts:deleteMedicineForm` |
| POST | `/api/v1/manufacturers` | `create_manufacturer` | `catalogue.ts:createManufacturer` |
| PATCH | `/api/v1/manufacturers/{manufacturer_id}` | `update_manufacturer` | `catalogue.ts:updateManufacturer` |
| DELETE | `/api/v1/manufacturers/{manufacturer_id}` | `delete_manufacturer` | `catalogue.ts:deleteManufacturer` |
| GET | `/api/v1/medicines/{medicine_id}` | `read_medicine` | `catalogue.ts:getMedicine` |
| PATCH | `/api/v1/medicines/{medicine_id}` | `update_medicine` | `catalogue.ts:updateMedicine` |
| GET | `/api/v1/medicines/{medicine_id}/unit-conversions` | `list_unit_conversions` | `catalogue.ts:listUnitConversions` |
| POST | `/api/v1/medicines/{medicine_id}/unit-conversions` | `add_unit_conversion` | `catalogue.ts:createUnitConversion` |
| DELETE | `/api/v1/unit-conversions/{conversion_id}` | `delete_unit_conversion` | `catalogue.ts:deleteUnitConversion` |

### Customers (4)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/customers/{customer_id}` | `get_customer` | `customers.ts:getCustomer` |
| PATCH | `/api/v1/customers/{customer_id}` | `update_customer` | `customers.ts:updateCustomer` |
| GET | `/api/v1/customers/{customer_id}/transactions` | `list_customer_transactions` | `customers.ts:listCustomerTransactions` |
| PATCH | `/api/v1/customer-groups/{group_id}` | `update_customer_group` | `customers.ts:updateCustomerGroup` |

### Finance (9)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| POST | `/api/v1/cash-registers` | `create_cash_register` | `finance.ts:createCashRegister` |
| GET | `/api/v1/cash-register-sessions/{register_session_id}` | `get_cash_register_session` | `finance.ts:getRegisterSession` |
| POST | `/api/v1/cash-register-sessions/{register_session_id}/review` | `review_cash_register_session` | `finance.ts:reviewRegisterSession` |
| GET | `/api/v1/expenses/{expense_id}` | `get_expense` | `finance.ts:getExpense` |
| PATCH | `/api/v1/expenses/{expense_id}` | `update_expense` | `finance.ts:updateExpense` |
| POST | `/api/v1/expenses/{expense_id}/cancel` | `cancel_expense` | `finance.ts:cancelExpense` |
| POST | `/api/v1/income` | `create_income` | `finance.ts:createIncome` |
| GET | `/api/v1/income/{income_id}` | `get_income` | `finance.ts:getIncome` |
| POST | `/api/v1/income/{income_id}/cancel` | `cancel_income` | `finance.ts:cancelIncome` |

### Prescriptions (7)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| PATCH | `/api/v1/prescriptions/{prescription_id}` | `update_prescription` | `prescriptions.ts:updatePrescription` |
| GET | `/api/v1/prescriptions/{prescription_id}/dispensings` | `list_dispensings` | `prescriptions.ts:listDispensings` |
| GET | `/api/v1/dispensings/{dispensing_id}` | `get_dispensing` | `prescriptions.ts:getDispensing` |
| GET | `/api/v1/prescriptions/{prescription_id}/attachments` | `list_attachments` | `prescriptions.ts:listAttachments` |
| POST | `/api/v1/prescriptions/{prescription_id}/attachments` | `upload_attachment` | `prescriptions.ts:uploadAttachment` |
| GET | `/api/v1/attachments/{attachment_id}/content` | `read_attachment` | `prescriptions.ts:attachmentContentUrl` |
| DELETE | `/api/v1/attachments/{attachment_id}` | `delete_attachment` | `prescriptions.ts:deleteAttachment` |

### Purchasing (10)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/suppliers/{supplier_id}` | `get_supplier` | `purchasing.ts:getSupplier` |
| PATCH | `/api/v1/suppliers/{supplier_id}` | `update_supplier` | `purchasing.ts:updateSupplier` |
| GET | `/api/v1/purchase-orders/{order_id}` | `get_purchase_order` | `purchasing.ts:getPurchaseOrder` |
| PATCH | `/api/v1/purchase-orders/{order_id}` | `update_purchase_order` | `purchasing.ts:updatePurchaseOrder` |
| GET | `/api/v1/goods-receipts/{receipt_id}` | `get_goods_receipt` | `purchasing.ts:getGoodsReceipt` |
| POST | `/api/v1/purchases` | `create_purchase` | `purchasing.ts:createPurchase` |
| GET | `/api/v1/purchases/{purchase_id}` | `get_purchase` | `purchasing.ts:getPurchase` |
| PATCH | `/api/v1/purchases/{purchase_id}` | `update_purchase` | `purchasing.ts:updatePurchase` |
| POST | `/api/v1/purchases/{purchase_id}/post` | `post_purchase` | `purchasing.ts:postPurchase` |
| GET | `/api/v1/purchase-returns/{return_id}` | `get_purchase_return` | `purchasing.ts:getPurchaseReturn` |

### Quotations (1)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| PATCH | `/api/v1/quotations/{quotation_id}` | `update_quotation` | `quotations.ts:updateQuotation` |

### Roles (1)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| PATCH | `/api/v1/roles/{role_id}` | `update_role` | `staff.ts:updateRole` |

### Sales (1)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/sales/{sale_id}` | `get_sale` | `sales.ts:getSale` |

### Staff (4)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/staff/{staff_member_id}` | `read_staff` | `staff.ts:getStaff` |
| PATCH | `/api/v1/staff/{staff_member_id}` | `update_staff` | `staff.ts:updateStaff` |
| POST | `/api/v1/staff/{staff_member_id}/roles` | `set_staff_roles` | `staff.ts:setStaffRoles` |
| POST | `/api/v1/staff/{staff_member_id}/reset-password` | `reset_staff_password` | `staff.ts:resetStaffPassword` |

### Stock (1)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/stock/{batch_id}/movements` | `list_batch_movements` | `stock.ts:listBatchMovements` |

### Stock documents (3)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/stock-adjustments/{adjustment_id}` | `get_stock_adjustment` | `stock.ts:getStockAdjustment` |
| GET | `/api/v1/stock-transfers/{transfer_id}` | `get_stock_transfer` | `stock.ts:getStockTransfer` |
| GET | `/api/v1/stock-counts/{count_id}` | `get_stock_count` | `stock.ts:getStockCount` |

### Tax rules (2)

| Method | Endpoint | Backend handler | Frontend wrapper |
|---|---|---|---|
| GET | `/api/v1/tax-rules/{rule_id}` | `get_tax_rule` | `tax-rules.ts:fetchTaxRule` |
| DELETE | `/api/v1/tax-rules/{rule_id}` | `delete_tax_rule` | `tax-rules.ts:deleteTaxRule` |

---

## Partial implementation notes

These endpoints are implemented for some modes/operations but have an
unwired part:

- **`GET /api/v1/reports/{kind}` — CSV mode:** `getReport` is used by all
  report pages, but `getReportCsv` (`format=csv`) in `reports.ts` is not used
  by any page. CSV export/download is therefore not wired.
- **`GET /api/v1/attachments/{attachment_id}/content`:** counted in Section 2
  because `attachmentContentUrl` is defined but never referenced by the
  prescription UI; prescription attachment viewing is not wired.
- **`POST /api/v1/auth/password/change` vs `POST /api/v1/staff/me/password`:**
  the profile/security pages use the auth endpoint; the staff endpoint is
  unwrapped and unused.
