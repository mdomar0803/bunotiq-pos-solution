"use client";

/**
 * The register dialogs: session detail, session review, and new register.
 *
 * **Each dialog mounts only while it is open**, and only for a chosen row.
 * The page renders `{viewingId ? <RegisterSessionDetailModal … /> : null}`,
 * so a dialog that has never been opened spends no request, and a dialog
 * reopened for a different row is a fresh mount — the previous row's typed
 * values cannot leak into it.
 *
 * **The review note is not stored on the session.** The server accepts a
 * `note` and records the review in the audit trail, but `RegisterSession`
 * has no note field, so the note never comes back on the row. The dialog
 * says the note is kept with the audit record rather than claiming it will
 * appear here.
 *
 * **A new register cannot be saved yet.** `POST /cash-registers` builds a
 * `CashRegister` with a `created_by` the model does not have, and the
 * table's `code` column is `NOT NULL` with no default and a unique index,
 * while the request schema has no `code`. Every attempt fails server-side.
 * The dialog therefore collects the fields and, on failure, says plainly
 * that a new register cannot be saved — it does not pretend the create
 * worked, and it does not hide the control, so the gap stays visible
 * until the backend is fixed.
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
  createCashRegister,
  getRegisterSession,
  reviewRegisterSession,
  type RegisterSession,
} from "@/lib/api/finance";
import { listLocations } from "@/lib/api/stock";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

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

/** The label a session's status wears. */
function sessionStatusLabel(
  t: (key: string) => string,
  status: string,
): string {
  if (status === "open") return t("finance.cashRegister.open");
  if (status === "closed") return t("finance.cashRegister.closed");
  if (status === "reviewed") return t("finance.cashRegister.reviewed");
  return status;
}

type SessionDialogProps = {
  sessionId: string;
  onClose: () => void;
  /** Called after a successful review. */
  onSaved?: () => void;
};

/** The read-only view of one register session. */
export function RegisterSessionDetailModal({
  sessionId,
  onClose,
}: SessionDialogProps) {
  const { t, locale } = useMessages();

  const session = useDetail<RegisterSession>(
    () => getRegisterSession(sessionId),
    [sessionId],
  );

  const row = session.data;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.cashRegister.sessionDetail")}
      size="md"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={session.loading}
        error={session.error}
        empty={!row}
        hasRows={Boolean(row)}
        emptyMessage={t("common.loadingError")}
        onRetry={session.reload}
      >
        {row ? (
          <dl className="divide-y divide-line-soft">
            <DetailRow label={t("finance.cashRegister.selectRegister")}>
              {row.register_name ?? row.cash_register_id}
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.sessionStatus")}>
              <StatusBadge
                tone={row.status === "open" ? "positive" : "neutral"}
              >
                {sessionStatusLabel(t, row.status)}
              </StatusBadge>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.openingBalance")}>
              <span className="tabular-nums">
                {formatCurrency(row.opening_float, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.expectedCash")}>
              <span className="tabular-nums">
                {formatCurrency(row.expected_cash, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.closingCounted")}>
              <span className="tabular-nums">
                {row.closing_counted
                  ? formatCurrency(row.closing_counted, locale)
                  : t("common.none")}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.variance")}>
              <span
                className={cn(
                  "tabular-nums",
                  Number(row.variance_amount) < 0
                    ? "text-negative"
                    : Number(row.variance_amount) > 0
                      ? "text-positive"
                      : "text-strong",
                )}
              >
                {formatCurrency(row.variance_amount, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.totalSales")}>
              <span className="tabular-nums">
                {formatCurrency(row.total_sales_amount, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.totalCashIn")}>
              <span className="tabular-nums">
                {formatCurrency(row.total_cash_in, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.totalCashOut")}>
              <span className="tabular-nums">
                {formatCurrency(row.total_cash_out, locale)}
              </span>
            </DetailRow>
            <DetailRow label={t("finance.cashRegister.openedAt")}>
              {formatDateTime(row.opened_at, locale)}
            </DetailRow>
            {row.closed_at ? (
              <DetailRow label={t("finance.cashRegister.closedAt")}>
                {formatDateTime(row.closed_at, locale)}
              </DetailRow>
            ) : null}
            {row.reviewed_at ? (
              <DetailRow label={t("finance.cashRegister.reviewedAt")}>
                {formatDateTime(row.reviewed_at, locale)}
              </DetailRow>
            ) : null}
            {row.variance_note ? (
              <DetailRow label={t("finance.cashRegister.varianceNote")}>
                {row.variance_note}
              </DetailRow>
            ) : null}
          </dl>
        ) : null}
      </ResourceState>
    </Modal>
  );
}

/**
 * The review dialog.
 *
 * The server refuses an `open` session, so the action is only offered for
 * a closed one. An already-reviewed session is returned as it is, so the
 * call is safe to retry.
 */
export function ReviewRegisterSessionModal({
  sessionId,
  onClose,
  onSaved,
}: SessionDialogProps) {
  const { t } = useMessages();

  const action = useAction();
  const [note, setNote] = useState("");

  async function handleSubmit(): Promise<boolean> {
    const failure = await action.run(() =>
      reviewRegisterSession(sessionId, { note: note.trim() || null }),
    );
    if (failure) return false;

    onSaved?.();
    return true;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("finance.cashRegister.reviewTitle")}
      size="md"
      submitLabel={
        action.busy
          ? t("common.loading")
          : t("finance.cashRegister.reviewConfirm")
      }
      onSubmit={handleSubmit}
      submitDisabled={action.busy}
    >
      <ErrorNote message={action.error?.message ?? null} />

      <p className="text-[12.5px] text-body">
        {t("finance.cashRegister.reviewHelp")}
      </p>

      <TextAreaField
        label={t("finance.cashRegister.reviewNote")}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
        rows={3}
        data-autofocus
      />

      <p className="text-[12px] text-faint">
        {t("finance.cashRegister.reviewNoteHint")}
      </p>
    </Modal>
  );
}

type CreateRegisterModalProps = {
  onClose: () => void;
  /** Called after a register is created. */
  onSaved?: () => void;
};

/**
 * The "new register" dialog.
 *
 * The create is attempted for real — the endpoint is wired and the
 * request matches the schema. When the server refuses it, the dialog
 * reports that a new register cannot be saved and leaves the fields
 * filled, so the operator's input is not thrown away.
 */
export function CreateRegisterModal({
  onClose,
  onSaved,
}: CreateRegisterModalProps) {
  const { t } = useMessages();

  const action = useAction();
  const locations = useResource(
    () =>
      listLocations().then((rows) =>
        rows.map((row) => ({ value: row.id, label: row.name })),
      ),
    [],
  );

  const [name, setName] = useState("");
  const [locationId, setLocationId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(): Promise<boolean> {
    if (!name.trim()) {
      setLocalError(t("common.requiredField"));
      return false;
    }

    setLocalError(null);

    const failure = await action.run(() =>
      createCashRegister({
        name: name.trim(),
        location_id: locationId || null,
        is_active: isActive,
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
      title={t("finance.cashRegister.newTitle")}
      size="md"
      submitLabel={
        action.busy ? t("common.loading") : t("finance.cashRegister.create")
      }
      onSubmit={handleSubmit}
      submitDisabled={action.busy}
    >
      <ErrorNote message={localError ?? action.error?.message ?? null} />

      {/* The backend cannot store a new register yet. Saying so here, next
          to the control, is the honest state — the operator would
          otherwise read a server error as their own mistake. */}
      <p className="rounded-md border border-line bg-surface-soft px-3 py-2 text-[12.5px] text-body">
        {t("finance.cashRegister.createBlocked")}
      </p>

      <TextField
        label={t("finance.cashRegister.name")}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("finance.cashRegister.namePlaceholder")}
        maxLength={120}
      />

      <SelectField
        label={t("common.location")}
        value={locationId}
        onChange={(event) => setLocationId(event.target.value)}
        options={locations.data ?? []}
        placeholder={t("finance.cashRegister.locationPlaceholder")}
      />

      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 rounded-sm border-line-strong accent-[color:var(--color-primary)]"
        />
        <span className="min-w-0">
          <span className="block text-[12.5px] font-medium text-strong">
            {t("common.active")}
          </span>
          <span className="block text-[11.5px] text-faint">
            {t("finance.cashRegister.activeHint")}
          </span>
        </span>
      </label>
    </Modal>
  );
}
