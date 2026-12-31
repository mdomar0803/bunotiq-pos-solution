"use client";

/**
 * The dispensing history of one prescription —
 * `GET /prescriptions/{id}/dispensings`.
 *
 * The list endpoint answers with the **same** payload as the single
 * fetch, so a row already carries its lines. The detail modal still
 * calls `GET /dispensings/{id}`: that is the endpoint this phase wires,
 * and reading the record fresh is what shows a dispensing that was
 * reversed in another tab.
 *
 * A dispensing has **no number of its own** — the sale it settled has
 * one, and the payload exposes it as `dispensing_number`. So the row
 * label falls back to the sale number and then to a dash, rather than
 * pretending a document number exists.
 */

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { DetailCard } from "@/components/prescriptions/detail-card";
import { DispensingDetailModal } from "@/components/prescriptions/dispensing-detail-modal";
import { StatusBadge, type StatusTone } from "@/components/inventory/status-badge";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useList } from "@/hooks/use-resource";
import {
  listDispensings,
  type DispensingSummary,
} from "@/lib/api/prescriptions";
import { formatCurrency, formatDateTime, formatQuantity } from "@/lib/format";

/** The tone a dispensing status wears. */
function toneForDispensingStatus(status: string): StatusTone {
  switch (status) {
    case "completed":
      return "positive";
    case "reversed":
      return "negative";
    default:
      return "neutral";
  }
}

type DispensingsSectionProps = {
  prescriptionId: string;
  /** Bumped by the page after a dispense, so the history reloads. */
  reloadKey?: number;
};

export function DispensingsSection({
  prescriptionId,
  reloadKey = 0,
}: DispensingsSectionProps) {
  const { t, locale } = useMessages();
  const [selected, setSelected] = useState<string | null>(null);

  const dispensings = useList<DispensingSummary[]>(
    () => (prescriptionId ? listDispensings(prescriptionId) : Promise.resolve([])),
    [prescriptionId, reloadKey],
  );

  const rows = dispensings.data ?? [];

  return (
    <>
      <DetailCard
        title={t("prescriptions.dispensings.title")}
        icon={ClipboardList}
      >
        <ResourceState
          loading={dispensings.loading}
          error={dispensings.error}
          empty={!dispensings.loading && !dispensings.error && rows.length === 0}
          hasRows={rows.length > 0}
          emptyMessage={t("prescriptions.dispensings.empty")}
          onRetry={dispensings.reload}
        >
          <ul className="divide-y divide-line-soft">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => setSelected(row.id)}
                  className="flex w-full flex-wrap items-start justify-between gap-4 py-3.5 text-left transition-colors first:pt-0 last:pb-0 hover:opacity-80"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-strong">
                      {row.dispensing_number ?? "—"}
                    </p>
                    <p className="mt-1 text-[12.5px] text-faint">
                      {formatDateTime(row.dispensed_at, locale)}
                    </p>
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="text-right">
                      <p className="text-[11.5px] text-faint">
                        {t("prescriptions.dispensings.itemCount")}
                      </p>
                      <p className="text-[13px] font-semibold text-strong tabular-nums">
                        {formatQuantity(row.item_count, locale)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11.5px] text-faint">
                        {t("common.total")}
                      </p>
                      <p className="text-[13px] font-semibold text-strong tabular-nums">
                        {formatCurrency(row.total_amount, locale)}
                      </p>
                    </div>
                    <StatusBadge tone={toneForDispensingStatus(row.status)}>
                      {t(`prescriptions.dispensings.status.${row.status}`) ||
                        row.status}
                    </StatusBadge>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </ResourceState>
      </DetailCard>

      {/* The dialog mounts only for a chosen row, so an unopened dialog
          spends no request and a different row gets a fresh mount. */}
      {selected ? (
        <DispensingDetailModal
          dispensingId={selected}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
