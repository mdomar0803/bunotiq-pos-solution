"use client";

/**
 * One dispensing, in full — `GET /dispensings/{id}`.
 *
 * The modal **fetches** rather than reading the row it was opened from:
 * the row is a summary the list happened to hold, and the point of the
 * detail endpoint is to show what is true now. It mounts only when a row
 * is chosen, so an unopened dialog spends no request.
 *
 * A dispensing is not a document of its own — it is a sale that happened
 * to be against a prescription, so the number shown is the sale's.
 */

import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { StatusBadge, type StatusTone } from "@/components/inventory/status-badge";
import { Modal } from "@/components/inventory/modal";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useDetail } from "@/hooks/use-resource";
import { getDispensing, type DispensingDetail } from "@/lib/api/prescriptions";
import { formatCurrency, formatDateTime, formatQuantity } from "@/lib/format";

/** The tone a dispensing status wears. */
function toneForStatus(status: string): StatusTone {
  switch (status) {
    case "completed":
      return "positive";
    case "reversed":
      return "negative";
    default:
      return "neutral";
  }
}

type DispensingDetailModalProps = {
  dispensingId: string;
  onClose: () => void;
};

export function DispensingDetailModal({
  dispensingId,
  onClose,
}: DispensingDetailModalProps) {
  const { t, locale } = useMessages();

  const dispensing = useDetail<DispensingDetail>(
    () => getDispensing(dispensingId),
    [dispensingId],
  );

  const data = dispensing.data;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("prescriptions.dispensing.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={dispensing.loading}
        error={dispensing.error}
        empty={!dispensing.loading && !dispensing.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("prescriptions.dispensing.empty")}
        onRetry={dispensing.reload}
      >
        {data ? (
          <div className="space-y-4">
            <DetailCard title={t("prescriptions.dispensing.title")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField
                  label={t("prescriptions.dispensing.number")}
                  value={data.dispensing_number ?? "—"}
                />
                <InfoField
                  label={t("prescriptions.dispensing.prescriptionNumber")}
                  value={data.prescription_number ?? "—"}
                />
                <InfoField
                  label={t("prescriptions.dispensing.customer")}
                  value={data.customer_name ?? "—"}
                />
                <InfoField
                  label={t("prescriptions.dispensing.dispensedAt")}
                  value={formatDateTime(data.dispensed_at, locale)}
                />
                <InfoField
                  label={t("prescriptions.dispensing.dispensedBy")}
                  value={data.dispensed_by}
                />
                <InfoField
                  label={t("common.status")}
                  value={
                    <StatusBadge tone={toneForStatus(data.status)}>
                      {t(`prescriptions.dispensings.status.${data.status}`) ||
                        data.status}
                    </StatusBadge>
                  }
                />
              </dl>

              {data.notes ? (
                <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                  {data.notes}
                </p>
              ) : null}
            </DetailCard>

            <DetailCard title={t("prescriptions.dispensing.lines")}>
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
                    </div>

                    <div className="flex items-center gap-5">
                      <div className="text-right">
                        <p className="text-[11.5px] text-faint">
                          {t("prescriptions.modal.quantity")}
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
                  label={t("prescriptions.dispensings.itemCount")}
                  value={formatQuantity(data.item_count, locale)}
                />
                <SummaryRow
                  label={t("common.total")}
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
