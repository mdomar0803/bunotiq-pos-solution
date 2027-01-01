"use client";

/**
 * One purchase return, in full — `GET /purchase-returns/{id}`.
 *
 * A return does nothing until it is decided: approving restocks and
 * issues the credit together, while rejecting issues no credit and moves
 * no stock. The dialog keeps both decisions available while the return
 * is pending — subject to the permissions the routes require — and asks
 * for a reason before a rejection is sent.
 */

import {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Check, X } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { TextAreaField } from "@/components/inventory/modal-fields";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import { DetailCard, InfoField, SummaryRow } from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail } from "@/hooks/use-resource";
import {
  approvePurchaseReturn,
  getPurchaseReturn,
  rejectPurchaseReturn,
  type PurchaseReturnDetail,
} from "@/lib/api/purchasing";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import {
  dispositionTones,
  purchaseReturnTones,
  reasonCodeTones,
} from "@/components/purchases/status-tone";

type PurchaseReturnDetailModalProps = {
  returnId: string;
  initialMode?: "view" | "reject";
  /** `purchases.process_returns` — approving is gated on it. */
  canApprove: boolean;
  /** `purchases.approve_orders` — rejecting is gated on it. */
  canReject: boolean;
  onClose: () => void;
  /** Called after an approve or reject so the list can reload. */
  onChanged?: () => void;
};

type RejectHandle = { save: () => Promise<void> };

export function PurchaseReturnDetailModal({
  returnId,
  initialMode = "view",
  canApprove,
  canReject,
  onClose,
  onChanged,
}: PurchaseReturnDetailModalProps) {
  const { t, locale } = useMessages();
  const detail = useDetail<PurchaseReturnDetail>(
    () => getPurchaseReturn(returnId),
    [returnId],
  );
  const action = useAction();
  const rejectEditor = useRef<RejectHandle>(null);

  const [mode, setMode] = useState<"view" | "reject">(initialMode);
  const [cameFromView, setCameFromView] = useState(false);

  const data = detail.data;

  async function approve() {
    if (!data) return;
    const failure = await action.run(() =>
      approvePurchaseReturn(data.id),
    );
    if (failure) return;
    onChanged?.();
    detail.reload();
  }

  function handleClose() {
    if (mode === "reject" && cameFromView) {
      setCameFromView(false);
      setMode("view");
      return;
    }
    onClose();
  }

  function handleRejected() {
    onChanged?.();
    if (cameFromView) {
      setCameFromView(false);
      setMode("view");
      detail.reload();
    } else {
      onClose();
    }
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={
        mode === "reject"
          ? t("purchaseReturns.modal.reject")
          : t("purchaseReturns.detail.title")
      }
      size="lg"
      showSubmit={mode === "reject" && Boolean(data)}
      onSubmit={() => {
        void rejectEditor.current?.save();
        return false;
      }}
      submitLabel={t("purchaseReturns.modal.reject")}
      cancelLabel={
        mode === "reject" ? t("common.cancel") : t("common.close")
      }
    >
      <ResourceState
        loading={detail.loading}
        error={detail.error}
        empty={!detail.loading && !detail.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={detail.reload}
      >
        {data ? (
          mode === "reject" ? (
            <ReturnRejectForm
              key={`${data.id}-reject`}
              ref={rejectEditor}
              returnId={data.id}
              onRejected={handleRejected}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] text-faint">
                  {data.return_number}
                </span>
                <StatusBadge
                  tone={purchaseReturnTones[data.status] ?? "neutral"}
                >
                  {t(`purchaseReturns.status.${data.status}`) || data.status}
                </StatusBadge>
              </div>

              {action.error ? (
                <p
                  className="rounded-md border border-negative/25 bg-negative/[0.04] px-3 py-2 text-[12.5px] text-negative"
                  role="alert"
                >
                  {action.error.message}
                </p>
              ) : null}

              {data.status === "pending" && (canApprove || canReject) ? (
                <div className="flex flex-wrap items-center gap-2">
                  {canApprove ? (
                    <ActionButton
                      variant="primary"
                      size="sm"
                      disabled={action.busy}
                      onClick={() => void approve()}
                    >
                      <Check className="size-3.5" strokeWidth={2.2} />
                      {t("purchaseReturns.approve")}
                    </ActionButton>
                  ) : null}
                  {canReject ? (
                    <ActionButton
                      variant="outline"
                      size="sm"
                      disabled={action.busy}
                      onClick={() => {
                        setCameFromView(true);
                        setMode("reject");
                      }}
                    >
                      <X className="size-3.5" strokeWidth={2.1} />
                      {t("purchaseReturns.reject")}
                    </ActionButton>
                  ) : null}
                </div>
              ) : null}

              <DetailCard title={t("purchaseReturns.detail.summary")}>
                <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                  <InfoField
                    label={t("purchaseReturns.purchase")}
                    value={data.purchase_number ?? "—"}
                  />
                  <InfoField
                    label={t("purchaseReturns.supplier")}
                    value={data.supplier_name}
                  />
                  <InfoField
                    label={t("purchaseReturns.detail.returnDate")}
                    value={formatDate(data.return_date, locale)}
                  />
                  <InfoField
                    label={t("purchaseReturns.reason")}
                    value={
                      <StatusBadge
                        tone={reasonCodeTones[data.reason_code] ?? "neutral"}
                      >
                        {t(`purchaseReturns.reason.${data.reason_code}`) ||
                          data.reason_code}
                      </StatusBadge>
                    }
                  />
                  <InfoField
                    label={t("purchaseReturns.creditIssuedAt")}
                    value={
                      data.credit_issued_at
                        ? formatDateTime(data.credit_issued_at, locale)
                        : "—"
                    }
                  />
                  <InfoField
                    label={t("purchaseReturns.detail.approvedAt")}
                    value={
                      data.approved_at
                        ? formatDateTime(data.approved_at, locale)
                        : "—"
                    }
                  />
                  <InfoField
                    label={t("common.createdAt")}
                    value={formatDateTime(data.created_at, locale)}
                  />
                </dl>

                {data.rejection_reason ? (
                  <div className="mt-4 rounded-md border border-negative/25 bg-negative/[0.04] px-3 py-2">
                    <p className="text-[11.5px] font-medium text-faint">
                      {t("purchaseReturns.detail.rejectionReason")}
                    </p>
                    <p className="mt-1 text-[12.5px] whitespace-pre-wrap text-body">
                      {data.rejection_reason}
                    </p>
                  </div>
                ) : null}

                {data.notes ? (
                  <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                    {data.notes}
                  </p>
                ) : null}
              </DetailCard>

              <DetailCard title={t("purchaseReturns.detail.lines")}>
                <ul className="divide-y divide-line-soft">
                  {data.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-strong">
                          {item.medicine_name}
                        </p>
                        {item.notes ? (
                          <p className="mt-0.5 text-[12px] whitespace-pre-wrap text-faint">
                            {item.notes}
                          </p>
                        ) : null}
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={
                              dispositionTones[item.disposition] ?? "neutral"
                            }
                          >
                            {t(
                              `purchaseReturns.disposition.${item.disposition}`,
                            ) || item.disposition}
                          </StatusBadge>
                          {Number(item.restock_quantity) > 0 ? (
                            <span className="text-[11.5px] text-faint">
                              {t("purchaseReturns.detail.restocked")}:{" "}
                              {formatQuantity(item.restock_quantity, locale)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-5">
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.quantity")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.quantity, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.unitPrice")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatCurrency(item.unit_price, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.lineTotal")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatCurrency(item.line_total, locale)}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 space-y-2.5 border-t border-line-soft pt-4">
                  <SummaryRow
                    label={t("purchaseReturns.itemCount")}
                    value={formatQuantity(data.item_count, locale)}
                  />
                  <SummaryRow
                    label={t("purchaseReturns.total")}
                    value={formatCurrency(data.total_amount, locale)}
                    emphasis
                  />
                </dl>
              </DetailCard>
            </div>
          )
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const ReturnRejectForm = forwardRef<
  RejectHandle,
  {
    returnId: string;
    onRejected: () => void;
  }
>(function ReturnRejectForm({ returnId, onRejected }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function save() {
    setValidationError(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError(t("purchaseReturns.modal.rejectReasonRequired"));
      return;
    }

    const failure = await run(() =>
      rejectPurchaseReturn(returnId, trimmed),
    );
    if (failure) return;

    onRejected();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        {t("purchaseReturns.modal.rejectConfirm")}
      </p>

      <div className="mt-4">
        <TextAreaField
          label={t("purchaseReturns.modal.rejectReason")}
          placeholder={t("purchaseReturns.modal.rejectReason")}
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
          data-autofocus
        />
      </div>

      {shownError ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {shownError}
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
