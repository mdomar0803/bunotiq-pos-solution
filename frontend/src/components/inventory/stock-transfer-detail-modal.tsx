"use client";

/**
 * One stock transfer, in full — `GET /stock-transfers/{id}`.
 *
 * A transfer has two acts: dispatch removes the quantity from the source,
 * receive puts the same quantity into the destination. The dialog fetches
 * the record, offers the next act while the status allows it and the
 * caller holds `stock.transfer`, and reloads both the dialog and the list
 * after a successful move.
 */

import { Truck } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail } from "@/hooks/use-resource";
import {
  dispatchStockTransfer,
  getStockTransfer,
  receiveStockTransfer,
  type StockTransfer,
} from "@/lib/api/stock";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";

type StockTransferDetailModalProps = {
  transferId: string;
  canAct: boolean;
  onClose: () => void;
  /** Called after a successful dispatch or receive so the list can reload. */
  onChanged?: () => void;
};

export function StockTransferDetailModal({
  transferId,
  canAct,
  onClose,
  onChanged,
}: StockTransferDetailModalProps) {
  const { t, locale } = useMessages();

  const transfer = useDetail<StockTransfer>(
    () => getStockTransfer(transferId),
    [transferId],
  );
  const { busy, error, run } = useAction();

  const data = transfer.data;
  const canDispatch = Boolean(data) && data?.status === "draft" && canAct;
  const canReceive =
    Boolean(data) &&
    (data?.status === "dispatched" || data?.status === "in_transit") &&
    canAct;

  async function move(act: "dispatch" | "receive") {
    if (!data) return;
    const failure = await run(() =>
      act === "dispatch"
        ? dispatchStockTransfer(data.id)
        : receiveStockTransfer(data.id),
    );
    if (failure) return;
    onChanged?.();
    transfer.reload();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inventory.transfers.detail.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={transfer.loading}
        error={transfer.error}
        empty={!transfer.loading && !transfer.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={transfer.reload}
      >
        {data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-faint">
                {data.transfer_number}
              </span>
              <StatusBadge tone={statusTone(data.status)}>
                {translatedCode(
                  t,
                  "inventory.stockDocuments.status",
                  data.status,
                )}
              </StatusBadge>
            </div>

            {error ? (
              <p
                className="rounded-md border border-negative/25 bg-negative/[0.04] px-3 py-2 text-[12.5px] text-negative"
                role="alert"
              >
                {error.message}
              </p>
            ) : null}

            {canDispatch || canReceive ? (
              <div className="flex flex-wrap items-center gap-2">
                {canDispatch ? (
                  <ActionButton
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void move("dispatch")}
                  >
                    <Truck className="size-3.5" strokeWidth={2} />
                    {t("inventory.stockDocuments.dispatch")}
                  </ActionButton>
                ) : null}
                {canReceive ? (
                  <ActionButton
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void move("receive")}
                  >
                    {t("inventory.stockDocuments.receive")}
                  </ActionButton>
                ) : null}
              </div>
            ) : null}

            <DetailCard title={t("inventory.stockDocuments.detail.summary")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField
                  label={t("inventory.stockDocuments.fromLocation")}
                  value={data.from_location_name ?? "—"}
                />
                <InfoField
                  label={t("inventory.stockDocuments.toLocation")}
                  value={data.to_location_name ?? "—"}
                />
                <InfoField
                  label={t("common.date")}
                  value={formatDate(data.transfer_date, locale)}
                />
                <InfoField
                  label={t("inventory.transfers.detail.dispatchedAt")}
                  value={
                    data.dispatched_at
                      ? formatDateTime(data.dispatched_at, locale)
                      : "—"
                  }
                />
                <InfoField
                  label={t("inventory.transfers.detail.receivedAt")}
                  value={
                    data.received_at
                      ? formatDateTime(data.received_at, locale)
                      : "—"
                  }
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.totalQuantity")}
                  value={formatQuantity(data.total_quantity, locale)}
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.totalValue")}
                  value={formatCurrency(data.total_value, locale)}
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.createdAt")}
                  value={formatDateTime(data.created_at, locale)}
                />
              </dl>

              {data.notes ? (
                <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                  {data.notes}
                </p>
              ) : null}
            </DetailCard>

            <DetailCard title={t("inventory.stockDocuments.lines")}>
              {data.items.length === 0 ? (
                <p className="text-[12.5px] text-faint">
                  {t("inventory.stockDocuments.detail.emptyLines")}
                </p>
              ) : (
                <ul className="divide-y divide-line-soft">
                  {data.items.map((item, index) => (
                    <li
                      key={`${item.medicine_id}-${item.batch_id}-${index}`}
                      className="py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-semibold text-strong">
                            {item.medicine_name ?? item.medicine_id}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] break-all text-faint">
                            {t("inventory.stockDocuments.detail.batchId")}:{" "}
                            {item.batch_id}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-5">
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.stockDocuments.quantity")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(item.quantity, locale)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t(
                                "inventory.transfers.detail.quantityReceived",
                              )}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(
                                item.quantity_received,
                                locale,
                              )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.stockDocuments.detail.unitCost")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatCurrency(item.unit_cost, locale)}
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
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <dl className="mt-4 space-y-2.5 border-t border-line-soft pt-4">
                <SummaryRow
                  label={t("inventory.stockDocuments.detail.totalValue")}
                  value={formatCurrency(data.total_value, locale)}
                  emphasis
                />
              </dl>
            </DetailCard>
          </div>
        ) : null}
      </ResourceState>
    </Modal>
  );
}

/** The badge tone for a transfer's status. */
function statusTone(status: string) {
  switch (status) {
    case "received":
      return "positive" as const;
    case "cancelled":
      return "negative" as const;
    case "draft":
      return "neutral" as const;
    default:
      return "warning" as const;
  }
}

/** Translate a server code, falling back to the code itself when unknown. */
function translatedCode(
  t: (key: string) => string,
  prefix: string,
  code: string,
): string {
  const key = `${prefix}.${code}`;
  const label = t(key);
  return label === key ? code : label;
}
