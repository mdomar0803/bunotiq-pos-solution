"use client";

/**
 * The void dialog — `POST /sales/{id}/void`.
 *
 * A void is **not a delete**. The sale is marked `voided`, the stock
 * comes back as reversing `stock_movements` rows, and the sale's own
 * money is never edited — a void unwinds a sale's consequences, it
 * does not rewrite its history (api-contracts §5.5).
 *
 * The reason is **not optional**: the stock comes back and the money
 * goes back, so the void is recorded in the audit trail with its
 * reason.
 *
 * A sale with returns against it cannot be voided
 * (`sale.not_voidable`) — the two operations would disagree about the
 * stock. The server is the authority; this dialog only says the
 * refusal in the shop's own words.
 */

import { useState } from "react";
import { Ban } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { TextAreaField } from "@/components/inventory/modal-fields";
import { SummaryRow } from "@/components/prescriptions/detail-card";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import { getSale, voidSale, type Sale } from "@/lib/api/sales";
import { formatCurrency } from "@/lib/format";

type VoidSaleModalProps = {
  saleId: string;
  onClose: () => void;
  /** Called after the server confirms the void, so the list can reload. */
  onVoided: () => void;
};

export function VoidSaleModal({
  saleId,
  onClose,
  onVoided,
}: VoidSaleModalProps) {
  const { t, locale } = useMessages();
  const sale = useResource<Sale>(() => getSale(saleId), [saleId]);
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState("");

  async function submit(): Promise<boolean> {
    const trimmed = reason.trim();
    // The server refuses an empty reason (`min_length=1`); the button
    // is already disabled for one, this is the belt to its braces.
    if (!trimmed) return false;

    const failure = await run(() => voidSale(saleId, { reason: trimmed }));
    if (failure) return false;

    // Only the server's answer closes the dialog — a void that has
    // not been confirmed is not a void.
    onVoided();
    return true;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("sales.void.title")}
      titleIcon={<Ban className="size-[17px]" strokeWidth={1.9} />}
      size="md"
      onSubmit={() => submit()}
      submitLabel={t("sales.void.confirm")}
      submitDisabled={busy || !reason.trim()}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={sale.loading}
        error={sale.error}
        empty={!sale.loading && !sale.error && !sale.data}
        hasRows={Boolean(sale.data)}
        emptyMessage={t("sales.detail.empty")}
        onRetry={sale.reload}
      >
        {sale.data ? (
          <div className="space-y-4">
            <dl className="space-y-2 rounded-lg border border-line bg-surface-soft p-3.5">
              <SummaryRow
                label={t("sales.invoice")}
                value={sale.data.sale_number}
              />
              <SummaryRow
                label={t("common.grandTotal")}
                value={formatCurrency(sale.data.grand_total, locale)}
              />
              <SummaryRow
                label={t("common.paid")}
                value={formatCurrency(sale.data.paid_amount, locale)}
              />
            </dl>

            <p className="text-[12.5px] leading-relaxed text-muted-foreground">
              {t("sales.void.warning")}
            </p>

            <TextAreaField
              label={t("sales.void.reason")}
              placeholder={t("sales.void.reasonPlaceholder")}
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        ) : null}
      </ResourceState>

      {error ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {error.code === "sale.not_voidable"
            ? t("sales.void.notVoidable")
            : error.message}
        </p>
      ) : null}

      {busy ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : null}
    </Modal>
  );
}
