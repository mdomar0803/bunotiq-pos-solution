"use client";

/**
 * One customer, in full — details, editable fields and ledger history.
 *
 * The record comes from `GET /customers/{customer_id}` when the dialog
 * opens, because the list row omits `gender` and `notes` and may carry
 * older balances. Saving sends only the fields that changed through
 * `PATCH /customers/{customer_id}`, then reloads the list.
 *
 * The transaction history comes from
 * `GET /customers/{customer_id}/transactions`, which is gated by
 * `customers.view_transactions` separately from the customer record —
 * a caller without it sees the customer details and a clear notice
 * instead of the ledger.
 */

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { StatusBadge, type StatusTone } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail, useResource } from "@/hooks/use-resource";
import {
  getCustomer,
  listCustomerGroups,
  listCustomerTransactions,
  updateCustomer,
  type CustomerDetail,
  type CustomerGroup,
  type CustomerTransaction,
  type CustomerUpdate,
} from "@/lib/api/customers";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** How many ledger rows the dialog asks for at a time. */
const TRANSACTIONS_PAGE_SIZE = 10;

/** The customer types the server accepts (data-dictionary §8.1). */
const CUSTOMER_TYPES = ["walk_in", "customer", "patient"] as const;

/** The tone a transaction type wears. */
function toneForTransaction(type: string): StatusTone {
  switch (type) {
    case "sale":
      return "info";
    case "payment":
      return "positive";
    case "purchase":
      return "warning";
    case "credit_note":
      return "violet";
    default:
      return "neutral";
  }
}

type CustomerFormHandle = {
  save: () => Promise<void>;
};

type CustomerDetailModalProps = {
  customerId: string;
  canEdit: boolean;
  canViewTransactions: boolean;
  onClose: () => void;
  /** Called after the customer is saved, so the list can reload. */
  onSaved?: () => void;
};

export function CustomerDetailModal({
  customerId,
  canEdit,
  canViewTransactions,
  onClose,
  onSaved,
}: CustomerDetailModalProps) {
  const { t } = useMessages();
  const editor = useRef<CustomerFormHandle>(null);

  const customer = useDetail<CustomerDetail>(
    () => getCustomer(customerId),
    [customerId],
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("customers.detail.title")}
      size="lg"
      showSubmit={canEdit && Boolean(customer.data)}
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("customers.modal.save")}
      cancelLabel={canEdit ? t("common.cancel") : t("common.close")}
    >
      <ResourceState
        loading={customer.loading}
        error={customer.error}
        empty={!customer.data}
        hasRows={Boolean(customer.data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={customer.reload}
      >
        {customer.data ? (
          <>
            <CustomerEditForm
              key={customer.data.id}
              ref={editor}
              customer={customer.data}
              canEdit={canEdit}
              onSaved={onSaved}
              onClose={onClose}
            />
            <CustomerTransactionsSection
              customerId={customer.data.id}
              canView={canViewTransactions}
            />
          </>
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const CustomerEditForm = forwardRef<
  CustomerFormHandle,
  {
    customer: CustomerDetail;
    canEdit: boolean;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function CustomerEditForm({ customer, canEdit, onSaved, onClose }, ref) {
  const { t, locale } = useMessages();
  const { busy, error, run } = useAction();

  const [name, setName] = useState(customer.name);
  const [customerType, setCustomerType] = useState(customer.customer_type);
  const [groupId, setGroupId] = useState(customer.customer_group_id ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [email, setEmail] = useState(customer.email ?? "");
  const [address, setAddress] = useState(customer.address ?? "");
  const [gender, setGender] = useState(customer.gender ?? "");
  const [creditLimit, setCreditLimit] = useState(customer.credit_limit);
  const [notes, setNotes] = useState(customer.notes ?? "");
  const [isActive, setIsActive] = useState(customer.is_active);

  const groups = useResource<CustomerGroup[]>(
    () => listCustomerGroups({ include_inactive: true }),
    [],
  );

  const typeOptions = useMemo(
    () =>
      CUSTOMER_TYPES.map((value) => ({
        value,
        label: t(`customers.type.${value}`),
      })),
    [t],
  );

  const groupOptions = useMemo(
    () =>
      (groups.data ?? []).map((group) => ({
        value: group.id,
        label: group.name,
      })),
    [groups.data],
  );

  async function save() {
    const body: CustomerUpdate = {};

    if (name.trim() !== customer.name) body.name = name.trim();
    if (customerType !== customer.customer_type) {
      body.customer_type = customerType;
    }

    const nextGroup = groupId || null;
    if (nextGroup !== customer.customer_group_id) {
      body.customer_group_id = nextGroup;
    }

    const nextPhone = phone.trim() || null;
    if (nextPhone !== customer.phone) body.phone = nextPhone;

    const nextEmail = email.trim() || null;
    if (nextEmail !== customer.email) body.email = nextEmail;

    const nextAddress = address.trim() || null;
    if (nextAddress !== customer.address) body.address = nextAddress;

    const nextGender = gender.trim() || null;
    if (nextGender !== customer.gender) body.gender = nextGender;

    const nextCredit = creditLimit.trim() || "0";
    if (nextCredit !== customer.credit_limit) {
      body.credit_limit = nextCredit;
    }

    const nextNotes = notes.trim() || null;
    if (nextNotes !== customer.notes) body.notes = nextNotes;

    if (isActive !== customer.is_active) body.is_active = isActive;

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    const failure = await run(() => updateCustomer(customer.id, body));
    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11.5px] text-faint">
          {customer.customer_code}
        </span>
        <StatusBadge tone={customer.is_active ? "positive" : "neutral"}>
          {customer.is_active ? t("common.active") : t("common.inactive")}
        </StatusBadge>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-line bg-surface-soft p-3">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-faint">
            {t("customers.currentBalance")}
          </p>
          <p className="mt-1 truncate text-[13.5px] font-semibold text-strong tabular-nums">
            {formatCurrency(customer.current_balance, locale)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-faint">
            {t("customers.totalPurchases")}
          </p>
          <p className="mt-1 truncate text-[13.5px] font-semibold text-strong tabular-nums">
            {formatCurrency(customer.total_purchases, locale)}
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("customers.name")}
          placeholder={t("customers.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          disabled={!canEdit}
          data-autofocus={canEdit ? true : undefined}
        />
        <SelectField
          label={t("customers.type")}
          value={customerType}
          onChange={(event) => setCustomerType(event.target.value)}
          options={typeOptions}
          disabled={!canEdit}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("common.phone")}
          placeholder={t("common.phone")}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={30}
          disabled={!canEdit}
        />
        <TextField
          label={t("common.email")}
          type="email"
          placeholder={t("common.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={!canEdit}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("customers.group")}
          placeholder={t("customers.noGroup")}
          value={groupId}
          onChange={(event) => setGroupId(event.target.value)}
          options={groupOptions}
          disabled={!canEdit}
        />
        <TextField
          label={t("customers.gender")}
          placeholder={t("customers.gender")}
          value={gender}
          onChange={(event) => setGender(event.target.value)}
          maxLength={20}
          disabled={!canEdit}
        />
      </div>

      <div className="mt-4">
        <TextField
          label={t("common.address")}
          placeholder={t("common.address")}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          disabled={!canEdit}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("customers.creditLimit")}
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={creditLimit}
          onChange={(event) => setCreditLimit(event.target.value)}
          disabled={!canEdit}
        />
        <label className="flex cursor-pointer items-center gap-2.5 pt-6 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            disabled={!canEdit}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong disabled:cursor-not-allowed"
          />
          {t("customers.active")}
        </label>
      </div>

      <div className="mt-4">
        <TextAreaField
          label={t("common.notes")}
          placeholder={t("common.notes")}
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          disabled={!canEdit}
        />
      </div>

      {error ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {error.message}
        </p>
      ) : null}

      {busy ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : null}
    </div>
  );
});

function CustomerTransactionsSection({
  customerId,
  canView,
}: {
  customerId: string;
  canView: boolean;
}) {
  const { t, locale } = useMessages();
  const [page, setPage] = useState(1);

  const transactions = useResource<CustomerTransaction[] | null>(
    () =>
      canView
        ? listCustomerTransactions(customerId, {
            page,
            page_size: TRANSACTIONS_PAGE_SIZE,
          })
        : Promise.resolve(null),
    [canView, customerId, page],
  );

  const columns: TableColumn<CustomerTransaction>[] = [
    {
      header: t("customerTransactions.number"),
      cell: (transaction) => (
        <span className="text-[12px] font-semibold whitespace-nowrap text-strong">
          {transaction.transaction_number}
        </span>
      ),
    },
    {
      header: t("customerTransactions.type"),
      align: "center",
      cell: (transaction) => (
        <StatusBadge tone={toneForTransaction(transaction.transaction_type)}>
          {t(`customerTransactions.type.${transaction.transaction_type}`)}
        </StatusBadge>
      ),
    },
    {
      header: t("common.reference"),
      cell: (transaction) => (
        <span className="text-[12px] whitespace-nowrap text-faint">
          {transaction.reference_number ?? "—"}
        </span>
      ),
    },
    {
      header: t("customerTransactions.debit"),
      align: "right",
      cell: (transaction) => (
        <span
          className={cn(
            "text-[12px] font-semibold whitespace-nowrap tabular-nums",
            Number(transaction.debit_amount) > 0 ? "text-strong" : "text-faint",
          )}
        >
          {formatCurrency(transaction.debit_amount, locale)}
        </span>
      ),
    },
    {
      header: t("customerTransactions.credit"),
      align: "right",
      cell: (transaction) => (
        <span
          className={cn(
            "text-[12px] font-semibold whitespace-nowrap tabular-nums",
            Number(transaction.credit_amount) > 0
              ? "text-positive"
              : "text-faint",
          )}
        >
          {formatCurrency(transaction.credit_amount, locale)}
        </span>
      ),
    },
    {
      header: t("customerTransactions.balanceAfter"),
      align: "right",
      cell: (transaction) => (
        <span className="text-[12px] font-semibold whitespace-nowrap text-strong tabular-nums">
          {formatCurrency(transaction.balance_after, locale)}
        </span>
      ),
    },
    {
      header: t("customerTransactions.businessDate"),
      cell: (transaction) => (
        <span className="text-[12px] whitespace-nowrap text-faint">
          {formatDate(transaction.business_date, locale)}
        </span>
      ),
    },
  ];

  if (!canView) {
    return (
      <section className="mt-6 border-t border-line-soft pt-4">
        <h3 className="text-[13px] font-semibold text-strong">
          {t("customers.detail.transactionsTitle")}
        </h3>
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-line bg-surface-soft px-3 py-3 text-[12.5px] text-muted-foreground">
          <Lock
            className="mt-0.5 size-4 shrink-0 text-faint"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <p>{t("customers.detail.transactionsPermission")}</p>
        </div>
      </section>
    );
  }

  const rows = transactions.data ?? [];
  const hasMore = rows.length === TRANSACTIONS_PAGE_SIZE;
  const isLoading =
    transactions.loading ||
    (transactions.data === null && !transactions.error);

  return (
    <section className="mt-6 border-t border-line-soft pt-4">
      <h3 className="text-[13px] font-semibold text-strong">
        {t("customers.detail.transactionsTitle")}
      </h3>

      <div className="mt-3">
        <ResourceState
          loading={isLoading}
          error={transactions.error}
          empty={rows.length === 0}
          hasRows={rows.length > 0}
          emptyMessage={t("customerTransactions.empty")}
          onRetry={transactions.reload}
        >
          <DataTable
            columns={columns}
            rows={rows}
            getRowKey={(transaction) => transaction.id}
            minWidth="min-w-[760px]"
            emptyMessage={t("customerTransactions.empty")}
          />
        </ResourceState>
      </div>

      {page > 1 || hasMore ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[12px] text-muted-foreground">
            {t("common.page", { page })}
          </span>
          <div className="flex items-center gap-2">
            <ActionButton
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft className="size-3.5" strokeWidth={2} />
              {t("common.back")}
            </ActionButton>
            <ActionButton
              variant="outline"
              size="sm"
              disabled={!hasMore}
              onClick={() => setPage((current) => current + 1)}
            >
              {t("common.next")}
              <ChevronRight className="size-3.5" strokeWidth={2} />
            </ActionButton>
          </div>
        </div>
      ) : null}
    </section>
  );
}
