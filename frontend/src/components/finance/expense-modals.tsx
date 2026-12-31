"use client";

/**
 * The expense dialogs: view, edit and cancel.
 *
 * **Each dialog mounts only while it is open**, and only for a chosen
 * row. The page renders `{editingId ? <EditExpenseModal … /> : null}`, so
 * a dialog that has never been opened spends no request, and a dialog
 * reopened for a different row is a fresh mount — the previous row's typed
 * values cannot leak into it.
 *
 * **The amount and the tax are not editable.** An expense is `posted` the
 * moment it is created, and the server refuses an amount or tax change on
 * a posted expense. Offering the field would mean a save that always
 * fails, so both are shown read-only and the dialog says why.
 *
 * **A cancellation keeps the row.** It is not a delete: the server sets the
 * status, writes a reversing cash movement and a reversing ledger row, and
 * stores the reason over the row's notes. The dialog says so, because an
 * operator who thinks they are deleting will not expect the row to stay.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail, useResource } from "@/hooks/use-resource";
import {
  cancelExpense,
  EXPENSE_CATEGORIES,
  getExpense,
  updateExpense,
  type Expense,
  type ExpenseCategory,
  type ExpenseUpdate,
} from "@/lib/api/finance";
import { listPaymentMethods } from "@/lib/api/sales";
import { formatCurrency, formatDate } from "@/lib/format";

/** A read-only label/value pair, used by the detail dialog. */
function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="text-[12px] text-faint">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] text-strong">{children}</dd>
    </div>
  );
}

/** The error banner every dialog in this file shows. */
function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      className="rounded-md border border-negative/25 bg-negative/[0.04] px-3 py-2 text-[12.5px] text-negative"
      role="alert"
    >
      {message}
    </p>
  );
}

type ExpenseDialogProps = {
  expenseId: string;
  onClose: () => void;
  /** Called after a successful save or cancellation. */
  onSaved?: () => void;
};

/**
 * The read-only view of one expense.
 *
 * There is no submit action — the dialog is a record, not a form — so
 * `showSubmit` is off and the cancel action is the only control.
 */
export function ExpenseDetailModal({
  expenseId,
  onClose,
}: ExpenseDialogProps) {
  const { t, locale } = useMessages();

  const expense = useDetail<Expense>(
    () => getExpense(expenseId),
    [expenseId],
  );

  // The server never populates `payment_method_code` on an expense, so the
  // row carries only the id. The tenders are fetched to resolve it — a
  // method shown as "None" would be wrong, not merely unhelpful.
  const tenders = useResource(
    () =>
      listPaymentMethods().then((rows) =>
        rows.map((row) => ({ id: row.id, name: row.name })),
      ),
    [],
  );

  const methodName =
    tenders.data?.find((tender) => tender.id === expense.data?.payment_method_id)
      ?.name ?? null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.expenses.view")}
      size="md"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={expense.loading}
        error={expense.error}
        empty={!expense.data}
        hasRows={Boolean(expense.data)}
        emptyMessage={t("common.loadingError")}
        onRetry={expense.reload}
      >
        {expense.data ? (
          <dl className="divide-y divide-line-soft">
            <DetailRow label={t("finance.expenses.number")}>
              {expense.data.expense_number}
            </DetailRow>
            <DetailRow label={t("common.status")}>
              <StatusBadge
                tone={expense.data.status === "cancelled" ? "neutral" : "positive"}
              >
                {expense.data.status === "cancelled"
                  ? t("finance.expenses.cancelled")
                  : t("common.posted")}
              </StatusBadge>
            </DetailRow>
            <DetailRow label={t("common.date")}>
              {formatDate(expense.data.expense_date, locale)}
            </DetailRow>
            <DetailRow label={t("finance.expenses.category")}>
              {t(`finance.expenses.category.${expense.data.category}`)}
            </DetailRow>
            <DetailRow label={t("finance.expenses.description")}>
              {expense.data.description}
            </DetailRow>
            <DetailRow label={t("finance.expenses.amount")}>
              <span className="tabular-nums">
                {formatCurrency(expense.data.amount, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.expenses.tax")}>
              <span className="tabular-nums">
                {formatCurrency(expense.data.tax_amount, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.expenses.method")}>
              {methodName ?? t("common.none")}
            </DetailRow>
            <DetailRow label={t("finance.expenses.vendor")}>
              {expense.data.vendor_name ?? t("common.none")}
            </DetailRow>
            <DetailRow label={t("finance.expenses.receiptNumber")}>
              {expense.data.receipt_number ?? t("common.none")}
            </DetailRow>
            <DetailRow label={t("finance.expenses.createdBy")}>
              {expense.data.created_by}
            </DetailRow>
            {expense.data.notes ? (
              <DetailRow label={t("common.notes")}>
                {expense.data.notes}
              </DetailRow>
            ) : null}
          </dl>
        ) : null}
      </ResourceState>
    </Modal>
  );
}

/**
 * The edit dialog.
 *
 * Only the fields the server lets a posted expense change are offered.
 * The amount and the tax are rendered read-only so the operator can see
 * what the row says without being able to send a change the server will
 * refuse.
 */
export function EditExpenseModal({
  expenseId,
  onClose,
  onSaved,
}: ExpenseDialogProps) {
  const { t } = useMessages();
  const formRef = useRef<ExpenseFormHandle>(null);

  const expense = useDetail<Expense>(
    () => getExpense(expenseId),
    [expenseId],
  );
  const tenders = useResource(
    () =>
      listPaymentMethods().then((rows) =>
        rows.map((row) => ({ value: row.id, label: row.name })),
      ),
    [],
  );
  const action = useAction();

  // The row is fetched, then the form mounts keyed on it — so the form's
  // state is seeded from the server's row rather than synced by an
  // effect, and a different row cannot inherit these values.
  const cancelled = expense.data?.status === "cancelled";

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.expenses.edit")}
      size="lg"
      // Nothing to submit until the row has loaded, and a cancelled row
      // is one the server will refuse to patch.
      showSubmit={Boolean(expense.data) && !cancelled}
      onSubmit={() => {
        void formRef.current?.save();
        return false;
      }}
      submitLabel={action.busy ? t("common.loading") : t("common.save")}
      submitDisabled={action.busy}
    >
      <ResourceState
        loading={expense.loading}
        error={expense.error}
        empty={!expense.data}
        hasRows={Boolean(expense.data)}
        emptyMessage={t("common.loadingError")}
        onRetry={expense.reload}
      >
        {expense.data ? (
          <ExpenseEditForm
            key={expense.data.id}
            ref={formRef}
            expense={expense.data}
            tenderOptions={tenders.data ?? []}
            action={action}
            onSaved={onSaved}
            onClose={onClose}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

/** What the dialog's submit needs from the form. */
type ExpenseFormHandle = { save: () => Promise<void> };

/** The edit form, seeded from the fetched row. */
const ExpenseEditForm = forwardRef<
  ExpenseFormHandle,
  {
    expense: Expense;
    tenderOptions: { value: string; label: string }[];
    action: ReturnType<typeof useAction>;
    onClose: () => void;
    onSaved?: () => void;
  }
>(function ExpenseEditForm(
  { expense, tenderOptions, action, onClose, onSaved },
  ref,
) {
  const { t, locale } = useMessages();

  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [description, setDescription] = useState(expense.description);
  const [expenseDate, setExpenseDate] = useState(expense.expense_date);
  const [paymentMethodId, setPaymentMethodId] = useState(
    expense.payment_method_id,
  );
  const [vendorName, setVendorName] = useState(expense.vendor_name ?? "");
  const [receiptNumber, setReceiptNumber] = useState(
    expense.receipt_number ?? "",
  );
  const [notes, setNotes] = useState(expense.notes ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const cancelled = expense.status === "cancelled";

  async function save() {
    if (!description.trim()) {
      setLocalError(t("common.requiredField"));
      return;
    }
    if (!expenseDate) {
      setLocalError(t("common.requiredField"));
      return;
    }

    setLocalError(null);

    // Only what actually changed is sent. A field the operator did not
    // touch is not a claim the client gets to make.
    const patch: ExpenseUpdate = {};
    if (expenseDate !== expense.expense_date) patch.expense_date = expenseDate;
    if (category !== expense.category) patch.category = category;
    if (description.trim() !== expense.description) {
      patch.description = description.trim();
    }
    if (paymentMethodId !== expense.payment_method_id) {
      patch.payment_method_id = paymentMethodId;
    }
    if ((vendorName.trim() || null) !== expense.vendor_name) {
      patch.vendor_name = vendorName.trim() || null;
    }
    if ((receiptNumber.trim() || null) !== expense.receipt_number) {
      patch.receipt_number = receiptNumber.trim() || null;
    }
    if ((notes.trim() || null) !== expense.notes) {
      patch.notes = notes.trim() || null;
    }

    // An empty patch would still be a request. Nothing changed, so the
    // dialog simply closes.
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    const failure = await action.run(() => updateExpense(expense.id, patch));
    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <>
      <ErrorNote message={localError ?? action.error?.message ?? null} />

      {cancelled ? (
        <p className="rounded-md border border-line bg-surface-soft px-3 py-2 text-[12.5px] text-body">
          {t("finance.expenses.cancelledHint")}
        </p>
      ) : (
        <p className="text-[12.5px] text-body">
          {t("finance.expenses.editHint")}
        </p>
      )}

      {/* The money is shown, never edited. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("finance.expenses.amount")}
          value={formatCurrency(expense.amount, locale)}
          readOnly
          disabled
        />
        <TextField
          label={t("finance.expenses.tax")}
          value={formatCurrency(expense.tax_amount, locale)}
          readOnly
          disabled
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("finance.expenses.category")}
          value={category}
          onChange={(event) =>
            setCategory(event.target.value as ExpenseCategory)
          }
          options={EXPENSE_CATEGORIES.map((value) => ({
            value,
            label: t(`finance.expenses.category.${value}`),
          }))}
          disabled={cancelled}
        />
        <TextField
          label={t("common.date")}
          type="date"
          value={expenseDate}
          onChange={(event) => setExpenseDate(event.target.value)}
          disabled={cancelled}
        />
      </div>

      <TextAreaField
        label={t("finance.expenses.description")}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        rows={3}
        disabled={cancelled}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("finance.expenses.method")}
          value={paymentMethodId}
          onChange={(event) => setPaymentMethodId(event.target.value)}
          options={tenderOptions}
          disabled={cancelled}
        />
        <TextField
          label={t("finance.expenses.receiptNumber")}
          value={receiptNumber}
          onChange={(event) => setReceiptNumber(event.target.value)}
          disabled={cancelled}
        />
      </div>

      <TextField
        label={t("finance.expenses.vendor")}
        value={vendorName}
        onChange={(event) => setVendorName(event.target.value)}
        disabled={cancelled}
      />

      <TextAreaField
        label={t("common.notes")}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={2}
        disabled={cancelled}
      />
    </>
  );
});

/**
 * The cancel dialog.
 *
 * A reason is required — the server enforces `min_length=1` and stores it
 * on the row, so a cancellation without one would leave no record of why
 * the money was reversed.
 */
export function CancelExpenseModal({
  expenseId,
  onClose,
  onSaved,
}: ExpenseDialogProps) {
  const { t } = useMessages();

  const action = useAction();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(): Promise<boolean> {
    if (!reason.trim()) {
      setLocalError(t("finance.expenses.cancelReasonRequired"));
      return false;
    }

    setLocalError(null);

    const failure = await action.run(() =>
      cancelExpense(expenseId, { reason: reason.trim() }),
    );
    if (failure) return false;

    onSaved?.();
    return true;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.expenses.cancelTitle")}
      size="md"
      submitLabel={
        action.busy ? t("common.loading") : t("finance.expenses.cancelConfirm")
      }
      onSubmit={handleSubmit}
      submitDisabled={action.busy}
    >
      <ErrorNote message={localError ?? action.error?.message ?? null} />

      <p className="text-[12.5px] text-body">
        {t("finance.expenses.cancelHelp")}
      </p>

      <TextAreaField
        label={t("finance.expenses.cancelReason")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={3}
        data-autofocus
      />
    </Modal>
  );
}
