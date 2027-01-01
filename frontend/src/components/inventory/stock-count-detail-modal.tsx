"use client";

/**
 * One stock count, in full — `GET /stock-counts/{id}`.
 *
 * Posting snapshots the system's quantity and writes the movements. The
 * dialog fetches the record, offers Post while the status is `draft` or
 * `counting` and the caller holds `stock.count`, and reloads both the
 * dialog and the list after posting.
 *
 * A line whose `counted_quantity` is null was **not counted**, which is
 * not the same as counted as zero. The dialog says so rather than printing
 * a zero.
 */

import { ClipboardCheck } from "lucide-react";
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
  getStockCount,
  postStockCount,
  type StockCount,
} from "@/lib/api/stock";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type StockCountDetailModalProps = {
  countId: string;
  canPost: boolean;
  onClose: () => void;
  /** Called after a successful post so the list can reload. */
  onChanged?: () => void;
};

export function StockCountDetailModal({
  countId,
  canPost,
  onClose,
  onChanged,
}: StockCountDetailModalProps) {
  const { t, locale } = useMessages();

  const count = useDetail<StockCount>(
    () => getStockCount(countId),
    [countId],
  );
  const { busy, error, run } = useAction();

  const data = count.data;
  const showPost =
    Boolean(data) &&
    (data?.status === "draft" || data?.status === "counting") &&
    canPost;

  async function post() {
    if (!data) return;
    const failure = await run(() => postStockCount(data.id));
    if (failure) return;
    onChanged?.();
    count.reload();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inventory.counts.detail.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={count.loading}
        error={count.error}
        empty={!count.loading && !count.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={count.reload}
      >
        {data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-faint">
                {data.count_number}
              </span>
              <StatusBadge tone={countStatusTone(data.status)}>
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

            {showPost ? (
              <div className="flex flex-wrap items-center gap-2">
                <ActionButton
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void post()}
                >
                  <ClipboardCheck className="size-3.5" strokeWidth={2} />
                  {t("inventory.stockDocuments.post")}
                </ActionButton>
              </div>
            ) : null}

            <DetailCard title={t("inventory.stockDocuments.detail.summary")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField
                  label={t("inventory.stock.location")}
                  value={data.location_name ?? "—"}
                />
                <InfoField
                  label={t("common.date")}
                  value={formatDate(data.count_date, locale)}
                />
                <InfoField
                  label={t("inventory.counts.detail.countedBy")}
                  value={
                    data.counted_by ? (
                      <span className="font-mono text-[11.5px] break-all">
                        {data.counted_by}
                      </span>
                    ) : (
                      "—"
                    )
                  }
                />
                <InfoField
                  label={t("inventory.counts.detail.postedBy")}
                  value={
                    data.posted_by ? (
                      <span className="font-mono text-[11.5px] break-all">
                        {data.posted_by}
                      </span>
                    ) : (
                      "—"
                    )
                  }
                />
                <InfoField
                  label={t("inventory.counts.detail.postedAt")}
                  value={
                    data.posted_at
                      ? formatDateTime(data.posted_at, locale)
                      : "—"
                  }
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
                          {item.note ? (
                            <p className="mt-0.5 text-[12px] whitespace-pre-wrap text-faint">
                              {item.note}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-5">
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.counts.detail.expected")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(item.expected_quantity, locale)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.counts.detail.counted")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {item.counted_quantity === null
                                ? t("inventory.counts.detail.notCounted")
                                : formatQuantity(
                                    item.counted_quantity,
                                    locale,
                                  )}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("inventory.counts.detail.variance")}
                            </p>
                            <p
                              className={cn(
                                "text-[13px] font-semibold tabular-nums",
                                varianceTone(item.variance_quantity),
                              )}
                            >
                              {formatQuantity(item.variance_quantity, locale)}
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
                              {t("inventory.counts.varianceValue")}
                            </p>
                            <p
                              className={cn(
                                "text-[13px] font-semibold tabular-nums",
                                varianceTone(item.variance_value),
                              )}
                            >
                              {formatCurrency(item.variance_value, locale)}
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
                  label={t("inventory.counts.varianceQuantity")}
                  value={formatQuantity(
                    data.total_variance_quantity,
                    locale,
                  )}
                />
                <SummaryRow
                  label={t("inventory.counts.varianceValue")}
                  value={formatCurrency(data.total_variance_value, locale)}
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

/** The badge tone for a count's status. */
function countStatusTone(status: string) {
  switch (status) {
    case "posted":
      return "positive" as const;
    case "cancelled":
      return "negative" as const;
    case "draft":
      return "neutral" as const;
    default:
      return "warning" as const;
  }
}

/** The colour for a variance: short is red, over is green, none is plain. */
function varianceTone(value: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount === 0) return "text-body";
  return amount < 0 ? "text-negative" : "text-positive";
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
