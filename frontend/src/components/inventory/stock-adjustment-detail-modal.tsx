"use client";

/**
 * One stock adjustment, in full — `GET /stock-adjustments/{id}`.
 *
 * The adjustment is posted on creation and its quantity is signed by the
 * server. The dialog fetches the record rather than reading the list row,
 * because the row is a summary and the lines are the substance.
 */

import { Modal } from "@/components/inventory/modal";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ResourceState } from "@/components/ui/resource-state";
import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useDetail } from "@/hooks/use-resource";
import {
  getStockAdjustment,
  type StockAdjustment,
} from "@/lib/api/stock";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type StockAdjustmentDetailModalProps = {
  adjustmentId: string;
  onClose: () => void;
};

export function StockAdjustmentDetailModal({
  adjustmentId,
  onClose,
}: StockAdjustmentDetailModalProps) {
  const { t, locale } = useMessages();

  const adjustment = useDetail<StockAdjustment>(
    () => getStockAdjustment(adjustmentId),
    [adjustmentId],
  );
  const data = adjustment.data;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inventory.adjustments.detail.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={adjustment.loading}
        error={adjustment.error}
        empty={!adjustment.loading && !adjustment.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={adjustment.reload}
      >
        {data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-faint">
                {data.adjustment_number}
              </span>
              <StatusBadge
                tone={data.status === "posted" ? "positive" : "neutral"}
              >
                {translatedCode(
                  t,
                  "inventory.stockDocuments.status",
                  data.status,
                )}
              </StatusBadge>
            </div>

            <DetailCard title={t("inventory.stockDocuments.detail.summary")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField
                  label={t("inventory.stockDocuments.type")}
                  value={translatedCode(
                    t,
                    "inventory.stockDocuments.type",
                    data.adjustment_type,
                  )}
                />
                <InfoField
                  label={t("inventory.stockDocuments.reason")}
                  value={translatedCode(
                    t,
                    "inventory.stockDocuments.reason",
                    data.reason_code,
                  )}
                />
                <InfoField
                  label={t("inventory.stock.location")}
                  value={data.location_name ?? "—"}
                />
                <InfoField
                  label={t("common.date")}
                  value={formatDate(data.business_date, locale)}
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.totalQuantity")}
                  value={
                    <span
                      className={cn(
                        Number(data.total_quantity) < 0 && "text-negative",
                      )}
                    >
                      {formatQuantity(data.total_quantity, locale)}
                    </span>
                  }
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.totalValue")}
                  value={formatCurrency(data.total_value, locale)}
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.createdBy")}
                  value={
                    <span className="font-mono text-[11.5px] break-all">
                      {data.created_by}
                    </span>
                  }
                />
                <InfoField
                  label={t("inventory.stockDocuments.detail.createdAt")}
                  value={formatDateTime(data.created_at, locale)}
                />
                {data.approved_by ? (
                  <InfoField
                    label={t("inventory.stockDocuments.detail.approvedBy")}
                    value={
                      <span className="font-mono text-[11.5px] break-all">
                        {data.approved_by}
                      </span>
                    }
                  />
                ) : null}
              </dl>

              {data.reason_note ? (
                <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                  {data.reason_note}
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
                          {item.reason_note ? (
                            <p className="mt-0.5 text-[12px] whitespace-pre-wrap text-faint">
                              {item.reason_note}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-5">
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.stockDocuments.quantity")}
                            </p>
                            <p
                              className={cn(
                                "text-[13px] font-semibold tabular-nums",
                                Number(item.quantity) < 0
                                  ? "text-negative"
                                  : "text-strong",
                              )}
                            >
                              {formatQuantity(item.quantity, locale)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.adjustments.qtyBefore")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(item.quantity_before, locale)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.adjustments.qtyAfter")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(item.quantity_after, locale)}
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
                              {t("inventory.stockDocuments.detail.lineValue")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatCurrency(item.total_value, locale)}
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
