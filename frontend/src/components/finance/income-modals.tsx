"use client";

/**
 * The income dialogs: create, view and cancel.
 *
 * **Each dialog mounts only while it is open**, and only for a chosen row.
 * The page renders `{viewingId ? <IncomeDetailModal … /> : null}`, so a
 * dialog that has never been opened spends no request, and a dialog
 * reopened for a different row is a fresh mount — the previous row's typed
 * values cannot leak into it.
 *
 * **A cash income entry needs a drawer.** The server refuses a cash entry
 * with no open session: money that arrived and was never recorded against
 * a drawer is cash the owner cannot reconcile. So the drawer is picked
 * here, from the open sessions, and only offered when the chosen method is
 * cash — exactly as the expense dialog does for the same reason.
 *
 * **The amount is a string.** It crosses the wire at the column's scale and
 * is never parsed into a float.
 *
 * **A cancellation keeps the row.** It is not a delete: the server sets the
 * status, writes a reversing cash movement and a reversing ledger row, and
 * stores the reason over the row's notes.
 */

import { useState } from "react";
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
  cancelIncome,
  createIncome,
  getIncome,
  INCOME_SOURCES,
  listRegisterSessions,
  type IncomeEntry,
  type IncomeSource,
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

/** The tenders the till accepts, fetched once per dialog mount. */
function useTenders() {
  const tenders = useResource(
    () =>
      listPaymentMethods().then((rows) =>
        rows.map((row) => ({ id: row.id, name: row.name, is_cash: row.is_cash })),
      ),
    [],
  );

  return tenders.data ?? [];
}

/** The open drawers, for a cash income entry. */
function useOpenSessions() {
  const sessions = useResource(
    () =>
      listRegisterSessions({ status: "open", page_size: 100 }).then((page) =>
        page.data.map((row) => ({
          id: row.id,
          label: `${row.register_name ?? row.cash_register_id.slice(0, 8)} · ${
            row.opening_float
          }`,
        })),
      ),
    [],
  );

  return sessions.data ?? [];
}

type CreateIncomeModalProps = {
  onClose: () => void;
  /** Called after the income is recorded. */
  onSaved?: () => void;
};

/** The "record income" dialog. */
export function CreateIncomeModal({
  onClose,
  onSaved,
}: CreateIncomeModalProps) {
  const { t } = useMessages();

  const tenders = useTenders();
  const sessions = useOpenSessions();
  const action = useAction();

  const [incomeDate, setIncomeDate] = useState("");
  const [source, setSource] = useState<IncomeSource>("sales");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [referenceType, setReferenceType] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedTender = tenders.find(
    (tender) => tender.id === paymentMethodId,
  );
  const isCash = selectedTender?.is_cash ?? false;

  async function handleSubmit(): Promise<boolean> {
    if (!incomeDate) {
      setLocalError(t("common.requiredField"));
      return false;
    }
    if (!description.trim()) {
      setLocalError(t("common.requiredField"));
      return false;
    }
    // The server requires an amount greater than zero. Checking it here
    // keeps the message on the field the operator typed, instead of a
    // server error that names a column they have never seen.
    if (!amount || Number(amount) <= 0) {
      setLocalError(t("common.requiredField"));
      return false;
    }
    // A cash entry with no drawer is refused by the server, so it is
    // caught here where the drawer is visible.
    if (isCash && !sessionId) {
      setLocalError(t("finance.income.registerSessionHint"));
      return false;
    }

    setLocalError(null);

    const failure = await action.run(() =>
      createIncome({
        income_date: incomeDate,
        source,
        description: description.trim(),
        amount,
        payment_method_id: paymentMethodId || null,
        reference_type: referenceType.trim() || null,
        cash_register_session_id: isCash ? sessionId || null : null,
        notes: notes.trim() || null,
      }),
    );
    if (failure) return false;

    onSaved?.();
    return true;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.income.add")}
      size="lg"
      submitLabel={action.busy ? t("common.loading") : t("finance.income.create")}
      onSubmit={handleSubmit}
      submitDisabled={action.busy}
    >
      <ErrorNote message={localError ?? action.error?.message ?? null} />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("finance.income.source")}
          value={source}
          onChange={(event) => setSource(event.target.value as IncomeSource)}
          options={INCOME_SOURCES.map((value) => ({
            value,
            label: t(`finance.income.source.${value}`),
          }))}
        />
        <TextField
          label={t("common.date")}
          type="date"
          value={incomeDate}
          onChange={(event) => setIncomeDate(event.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("finance.income.amount")}
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0.00"
        />
        <SelectField
          label={t("finance.income.method")}
          value={paymentMethodId}
          onChange={(event) => setPaymentMethodId(event.target.value)}
          options={tenders.map((tender) => ({
            value: tender.id,
            label: tender.name,
          }))}
          placeholder={t("finance.income.noMethod")}
        />
      </div>

      {isCash ? (
        <SelectField
          label={t("finance.income.registerSession")}
          value={sessionId}
          onChange={(event) => setSessionId(event.target.value)}
          options={sessions.map((session) => ({
            value: session.id,
            label: session.label,
          }))}
          placeholder={t("finance.cashRegister.selectRegister")}
        />
      ) : null}

      <TextAreaField
        label={t("finance.income.description")}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t("finance.income.description")}
        rows={3}
      />

      <TextField
        label={t("finance.income.referenceType")}
        value={referenceType}
        onChange={(event) => setReferenceType(event.target.value)}
        placeholder={t("finance.income.referenceTypePlaceholder")}
        maxLength={30}
      />

      <TextAreaField
        label={t("common.notes")}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={2}
      />
    </Modal>
  );
}

type IncomeDialogProps = {
  incomeId: string;
  onClose: () => void;
  /** Called after a successful cancellation. */
  onSaved?: () => void;
};

/** The read-only view of one income entry. */
export function IncomeDetailModal({ incomeId, onClose }: IncomeDialogProps) {
  const { t, locale } = useMessages();

  const income = useDetail<IncomeEntry>(
    () => getIncome(incomeId),
    [incomeId],
  );

  // The server never populates `payment_method_code` on an income entry,
  // so the row carries only the id. The tenders are fetched to resolve
  // it — a method shown as "None" would be wrong, not merely unhelpful.
  const tenders = useTenders();

  const methodName =
    tenders.find((tender) => tender.id === income.data?.payment_method_id)
      ?.name ?? null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.income.view")}
      size="md"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={income.loading}
        error={income.error}
        empty={!income.data}
        hasRows={Boolean(income.data)}
        emptyMessage={t("common.loadingError")}
        onRetry={income.reload}
      >
        {income.data ? (
          <dl className="divide-y divide-line-soft">
            <DetailRow label={t("finance.income.number")}>
              {income.data.income_number}
            </DetailRow>
            <DetailRow label={t("common.status")}>
              <StatusBadge
                tone={income.data.status === "cancelled" ? "neutral" : "positive"}
              >
                {income.data.status === "cancelled"
                  ? t("finance.income.cancelled")
                  : t("common.posted")}
              </StatusBadge>
            </DetailRow>
            <DetailRow label={t("common.date")}>
              {formatDate(income.data.income_date, locale)}
            </DetailRow>
            <DetailRow label={t("finance.income.source")}>
              {t(`finance.income.source.${income.data.source}`)}
            </DetailRow>
            <DetailRow label={t("finance.income.description")}>
              {income.data.description}
            </DetailRow>
            <DetailRow label={t("finance.income.amount")}>
              <span className="tabular-nums">
                {formatCurrency(income.data.amount, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.income.method")}>
              {methodName ?? t("common.none")}
            </DetailRow>
            <DetailRow label={t("finance.income.referenceType")}>
              {income.data.reference_type ?? t("common.none")}
            </DetailRow>
            <DetailRow label={t("finance.income.createdBy")}>
              {income.data.created_by}
            </DetailRow>
            {income.data.notes ? (
              <DetailRow label={t("common.notes")}>
                {income.data.notes}
              </DetailRow>
            ) : null}
          </dl>
        ) : null}
      </ResourceState>
    </Modal>
  );
}

/**
 * The cancel dialog.
 *
 * A reason is required — the server enforces `min_length=1` and stores it
 * on the row, so a cancellation without one would leave no record of why
 * the money was reversed.
 */
export function CancelIncomeModal({
  incomeId,
  onClose,
  onSaved,
}: IncomeDialogProps) {
  const { t } = useMessages();

  const action = useAction();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(): Promise<boolean> {
    if (!reason.trim()) {
      setLocalError(t("finance.income.cancelReasonRequired"));
      return false;
    }

    setLocalError(null);

    const failure = await action.run(() =>
      cancelIncome(incomeId, { reason: reason.trim() }),
    );
    if (failure) return false;

    onSaved?.();
    return true;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.income.cancelTitle")}
      size="md"
      submitLabel={
        action.busy ? t("common.loading") : t("finance.income.cancelConfirm")
      }
      onSubmit={handleSubmit}
      submitDisabled={action.busy}
    >
      <ErrorNote message={localError ?? action.error?.message ?? null} />

      <p className="text-[12.5px] text-body">
        {t("finance.income.cancelHelp")}
      </p>

      <TextAreaField
        label={t("finance.income.cancelledReason")}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={3}
        data-autofocus
      />
    </Modal>
  );
}
