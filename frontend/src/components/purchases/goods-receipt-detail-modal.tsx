"use client";

/**
 * One goods receipt, in full — `GET /goods-receipts/{id}`.
 *
 * The three document numbers stay separate: the receipt's own
 * `grn_number`, the purchase order's `po_number` and the purchase's
 * `purchase_number`. A receipt with no order shows an em dash, never the
 * purchase number.
 *
 * Posting stays available while the receipt is a draft. A successful
 * post reloads both the dialog and the list so the status and lines
 * reflect the batches that were just created.
 */

import { PackageCheck } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ResourceState } from "@/components/ui/resource-state";
import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail } from "@/hooks/use-resource";
import {
  getGoodsReceipt,
  postGoodsReceipt,
  type GoodsReceiptDetail,
} from "@/lib/api/purchasing";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import { goodsReceiptTones } from "@/components/purchases/status-tone";

type GoodsReceiptDetailModalProps = {
  receiptId: string;
  canPost: boolean;
  onClose: () => void;
  /** Called after a successful post so the list can reload. */
  onChanged?: () => void;
};

export function GoodsReceiptDetailModal({
  receiptId,
  canPost,
  onClose,
  onChanged,
}: GoodsReceiptDetailModalProps) {
  const { t, locale } = useMessages();
  const receipt = useDetail<GoodsReceiptDetail>(
    () => getGoodsReceipt(receiptId),
    [receiptId],
  );
  const { busy, error, run } = useAction();

  const data = receipt.data;
  const showPost = Boolean(data) && data?.status === "draft" && canPost;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("goodsReceipts.detail.title")}
      size="lg"
      showSubmit={showPost}
      submitLabel={t("goodsReceipts.post")}
      submitIcon={<PackageCheck className="size-4" strokeWidth={2.1} />}
      submitDisabled={busy}
      cancelLabel={t("common.close")}
      onSubmit={async () => {
        if (!data) return false;

        const failure = await run(() => postGoodsReceipt(data.id));
        if (!failure) {
          onChanged?.();
          receipt.reload();
        }
        return false;
      }}
    >
      <ResourceState
        loading={receipt.loading}
        error={receipt.error}
        empty={!receipt.loading && !receipt.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={receipt.reload}
      >
        {data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-faint">
                {data.grn_number}
              </span>
              <StatusBadge tone={goodsReceiptTones[data.status] ?? "neutral"}>
                {t(`goodsReceipts.status.${data.status}`) || data.status}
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

            <DetailCard title={t("goodsReceipts.detail.summary")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField
                  label={t("goodsReceipts.supplier")}
                  value={data.supplier_name}
                />
                <InfoField
                  label={t("goodsReceipts.poNumber")}
                  value={data.po_number ?? "—"}
                />
                <InfoField
                  label={t("goodsReceipts.purchaseNumber")}
                  value={data.purchase_number ?? "—"}
                />
                <InfoField
                  label={t("goodsReceipts.receiptDate")}
                  value={formatDate(data.receipt_date, locale)}
                />
                <InfoField
                  label={t("goodsReceipts.postedAt")}
                  value={
                    data.posted_at
                      ? formatDateTime(data.posted_at, locale)
                      : "—"
                  }
                />
                <InfoField
                  label={t("goodsReceipts.itemCount")}
                  value={formatQuantity(data.item_count, locale)}
                />
              </dl>

              {data.notes ? (
                <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                  {data.notes}
                </p>
              ) : null}
            </DetailCard>

            <DetailCard title={t("goodsReceipts.detail.lines")}>
              <ul className="divide-y divide-line-soft">
                {data.items.map((item) => (
                  <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-strong">
                          {item.medicine_name}
                        </p>
                        <p className="mt-0.5 text-[12px] text-faint">
                          {t("goodsReceipts.batchNumber")}: {item.batch_number}
                          {" · "}
                          {t("goodsReceipts.expiryDate")}:{" "}
                          {formatDate(item.expiry_date, locale)}
                        </p>
                        {item.notes ? (
                          <p className="mt-0.5 text-[12px] whitespace-pre-wrap text-faint">
                            {item.notes}
                          </p>
                        ) : null}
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
                            {t("goodsReceipts.rejectionQuantity")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.rejection_quantity, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("goodsReceipts.netQuantity")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.net_quantity, locale)}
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
                    </div>
                  </li>
                ))}
              </ul>

              <dl className="mt-4 space-y-2.5 border-t border-line-soft pt-4">
                <SummaryRow
                  label={t("goodsReceipts.total")}
                  value={formatCurrency(data.total_amount, locale)}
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
