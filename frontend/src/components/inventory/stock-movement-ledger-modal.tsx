"use client";

/**
 * The movement ledger for one batch — `GET /stock/{batch_id}/movements`.
 *
 * The ledger is **append-only** and newest first. Every row carries the
 * balance before and after, so the history reconstructs without reference
 * to the projection. The page keeps the page size in state and pages with
 * previous/next, because the endpoint answers a plain list rather than a
 * total.
 */

import { useState } from "react";
import { Modal } from "@/components/inventory/modal";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import {
  listBatchMovements,
  type StockMovement,
} from "@/lib/api/stock";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { cn } from "@/lib/utils";

const PAGE_SIZES = [25, 50, 100, 200] as const;

type StockMovementLedgerModalProps = {
  batchId: string;
  batchNumber?: string;
  onClose: () => void;
};

export function StockMovementLedgerModal({
  batchId,
  batchNumber,
  onClose,
}: StockMovementLedgerModalProps) {
  const { t, locale } = useMessages();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const movements = useResource<StockMovement[]>(
    () => listBatchMovements(batchId, { page, page_size: pageSize }),
    [batchId, page, pageSize],
  );

  const rows = movements.data ?? [];

  const columns: TableColumn<StockMovement>[] = [
    {
      header: t("inventory.movements.date"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {formatDateTime(row.occurred_at, locale)}
        </span>
      ),
    },
    {
      header: t("inventory.movements.type"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {translatedCode(
            t,
            "inventory.movements.type",
            row.movement_type,
          )}
        </span>
      ),
    },
    {
      header: t("inventory.movements.change"),
      align: "right",
      cell: (row) => {
        const delta = Number(row.quantity_delta);
        return (
          <span
            className={cn(
              "text-[13px] font-semibold whitespace-nowrap tabular-nums",
              delta < 0 ? "text-negative" : "text-positive",
            )}
          >
            {delta > 0 ? "+" : ""}
            {formatQuantity(row.quantity_delta, locale)}
          </span>
        );
      },
    },
    {
      header: t("inventory.movements.before"),
      align: "right",
      cell: (row) => (
        <span className="text-[13px] whitespace-nowrap text-body tabular-nums">
          {formatQuantity(row.quantity_before, locale)}
        </span>
      ),
    },
    {
      header: t("inventory.movements.after"),
      align: "right",
      cell: (row) => (
        <span className="text-[13px] font-semibold whitespace-nowrap text-strong tabular-nums">
          {formatQuantity(row.quantity_after, locale)}
        </span>
      ),
    },
    {
      header: t("inventory.movements.reference"),
      cell: (row) => (
        <div className="min-w-0">
          {row.reference_number ? (
            <p className="font-mono text-[11.5px] whitespace-nowrap text-body">
              {row.reference_number}
            </p>
          ) : null}
          <p
            className={cn(
              "text-[11.5px] whitespace-nowrap text-faint",
              row.reference_number && "mt-0.5",
            )}
          >
            {translatedCode(
              t,
              "inventory.movements.referenceType",
              row.reference_type,
            )}
          </p>
        </div>
      ),
    },
    {
      header: t("inventory.movements.note"),
      cell: (row) => (
        <span className="block max-w-[220px] text-[12px] whitespace-normal text-body">
          {row.notes ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inventory.movements.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <div className="space-y-4">
        {batchNumber ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] text-faint">
              {t("inventory.movements.batch")}
            </span>
            <span className="font-mono text-[12px] text-body">
              {batchNumber}
            </span>
          </div>
        ) : null}

        <p className="text-[12px] text-muted-foreground">
          {t("inventory.movements.subtitle")}
        </p>

        <ResourceState
          loading={movements.loading && rows.length === 0}
          error={movements.error}
          empty={rows.length === 0 && page === 1}
          hasRows={rows.length > 0}
          emptyMessage={t("inventory.movements.empty")}
          onRetry={movements.reload}
        >
          <div className="space-y-3">
            <DataTable
              columns={columns}
              rows={rows}
              getRowKey={(row) => row.id}
              minWidth="min-w-[980px]"
              emptyMessage={t("inventory.movements.empty")}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="movement-ledger-page-size"
                  className="text-[11.5px] text-faint"
                >
                  {t("inventory.movements.pageSize")}
                </label>
                <select
                  id="movement-ledger-page-size"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="h-9 cursor-pointer rounded-md border border-line bg-surface-input px-2 text-[12.5px] text-strong focus:border-brand-strong/50 focus:ring-2 focus:ring-brand/12 focus:outline-none"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <ActionButton
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || movements.loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  {t("inventory.movements.previous")}
                </ActionButton>
                <span className="text-[12px] whitespace-nowrap text-faint">
                  {t("inventory.movements.pageLabel", { page })}
                </span>
                <ActionButton
                  variant="outline"
                  size="sm"
                  disabled={rows.length < pageSize || movements.loading}
                  onClick={() => setPage((current) => current + 1)}
                >
                  {t("inventory.movements.next")}
                </ActionButton>
              </div>
            </div>
          </div>
        </ResourceState>
      </div>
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
