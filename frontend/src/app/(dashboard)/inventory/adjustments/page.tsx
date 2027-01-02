"use client";

/**
 * The stock adjustments page.
 *
 * **The adjustments are the server's.** The old page showed eight fake
 * adjustments with made-up quantities and dates, and its type filter
 * offered four types when the contract fixes **five** — it was missing
 * `restock` (defect #14). Every row here is a document the server
 * posted, and every figure on it is a figure the server computed.
 *
 * **The quantity on the row is signed, and that is the point.** An
 * `addition` of 20 is `+20` and a `damage` of 20 is `-20`, and
 * the page shows the sign — because the direction is the whole point
 * of the row. The client never sends a negative quantity; the server
 * decides the direction from the type.
 *
 * **The type filter is the server's** and offers all five types. The
 * reason code is shown on the row, because an adjustment without a
 * reason is a silent change to a stock figure.
 */

import { useMemo, useState } from "react";
import { Eye, Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import {
  CsvExportBanner,
  CsvExportButton,
} from "@/components/ui/export-button";
import { Toolbar, SearchField, Select } from "@/components/inventory/toolbar";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { StatusBadge } from "@/components/inventory/status-badge";
import { NewAdjustmentModal } from "@/components/inventory/new-adjustment-modal";
import { StockAdjustmentDetailModal } from "@/components/inventory/stock-adjustment-detail-modal";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import { useCsvExport } from "@/hooks/use-csv-export";
import {
  ADJUSTMENT_TYPES,
  exportStockAdjustmentsCsv,
  listStockAdjustments,
  type StockAdjustmentSummary,
} from "@/lib/api/stock";
import { formatCurrency, formatDate, formatQuantity } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function StockAdjustmentsPage() {
  const { t, locale } = useMessages();
  const { loading: sessionLoading, can } = useSession();
  const canView = can("stock.view");
  const canAdjust = can("stock.adjust");

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const adjustments = useResource<StockAdjustmentSummary[]>(
    () =>
      canView
        ? listStockAdjustments({
            adjustment_type: type === "all" ? undefined : type,
            page_size: 100,
          })
        : Promise.resolve([]),
    [canView, type],
  );

  // The export reads the **same filters** as the list on screen, so the
  // download is the list the user is looking at.
  const csv = useCsvExport(
    () =>
      exportStockAdjustmentsCsv({
        adjustment_type: type === "all" ? undefined : type,
      }),
    t("exports.csv.filename", { what: t("inventory.adjustments.title") }),
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = adjustments.data ?? [];
    if (!term) return all;

    return all.filter(
      (row) =>
        row.adjustment_number.toLowerCase().includes(term) ||
        row.location_name?.toLowerCase().includes(term) ||
        row.reason_code.toLowerCase().includes(term),
    );
  }, [adjustments.data, query]);

  const typeOptions = useMemo(
    () => [
      { value: "all", label: t("inventory.stock.allStatus") },
      ...ADJUSTMENT_TYPES.map((value) => ({
        value,
        label: t(`inventory.stockDocuments.type.${value}`),
      })),
    ],
    [t],
  );

  const columns: TableColumn<StockAdjustmentSummary>[] = [
    {
      header: t("inventory.adjustments.adjustmentNo"),
      cell: (row) => (
        <span className="font-mono text-[11.5px] whitespace-nowrap text-body">
          {row.adjustment_number}
        </span>
      ),
    },
    {
      header: t("inventory.stockDocuments.type"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {t(`inventory.stockDocuments.type.${row.adjustment_type}`)}
        </span>
      ),
    },
    {
      header: t("inventory.stock.location"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {row.location_name ?? "—"}
        </span>
      ),
    },
    {
      header: t("inventory.stockDocuments.reason"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {t(`inventory.stockDocuments.reason.${row.reason_code}`)}
        </span>
      ),
    },
    {
      header: t("common.quantity"),
      align: "right",
      cell: (row) => (
        <span
          className={cn(
            "text-[13px] font-semibold whitespace-nowrap tabular-nums",
            Number(row.total_quantity) < 0 ? "text-negative" : "text-strong",
          )}
        >
          {formatQuantity(row.total_quantity, locale)}
        </span>
      ),
    },
    {
      header: t("common.total"),
      align: "right",
      cell: (row) => (
        <span className="text-[13px] whitespace-nowrap text-body tabular-nums">
          {formatCurrency(row.total_value, locale)}
        </span>
      ),
    },
    {
      header: t("common.date"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {formatDate(row.business_date, locale)}
        </span>
      ),
    },
    {
      header: t("common.status"),
      align: "center",
      cell: (row) => (
        <StatusBadge tone={row.status === "posted" ? "positive" : "neutral"}>
          {t(`inventory.stockDocuments.status.${row.status}`)}
        </StatusBadge>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (row) => (
        <div className="flex justify-end">
          <ActionButton
            variant="outline"
            size="sm"
            onClick={() => setViewingId(row.id)}
          >
            <Eye className="size-3.5" strokeWidth={1.9} />
            {t("common.view")}
          </ActionButton>
        </div>
      ),
    },
  ];

  if (sessionLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("inventory.adjustments.title")}
          description={t("inventory.adjustments.subtitle")}
        />
        <LoadingState />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("inventory.adjustments.title")}
          description={t("inventory.adjustments.subtitle")}
        />
        <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-panel px-5 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-surface-soft text-faint">
            <Lock className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-semibold text-strong">
            {t("inventory.stock.permission.title")}
          </h2>
          <p className="max-w-[55ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {t("inventory.stock.permission.description")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("inventory.adjustments.title")}
        description={t("inventory.adjustments.subtitle")}
        actions={
          <>
            <CsvExportButton
              busy={csv.exporting}
              onClick={() => void csv.exportCsv()}
            />
            {canAdjust ? (
              <ActionButton
                variant="primary"
                onClick={() => setModalOpen(true)}
              >
                <Plus className="size-4" strokeWidth={2} />
                {t("inventory.adjustments.new")}
              </ActionButton>
            ) : null}
          </>
        }
      />

      {csv.error ? <CsvExportBanner message={csv.error} /> : null}

      <Toolbar className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchField
          className="flex-1"
          placeholder={t("inventory.adjustments.searchPlaceholder")}
          value={query}
          onChange={setQuery}
          ariaLabel={t("common.search")}
        />
        <Select
          ariaLabel={t("inventory.stockDocuments.type")}
          options={typeOptions}
          value={type}
          onChange={setType}
          className="md:w-[180px]"
        />
      </Toolbar>

      <ResourceState
        loading={adjustments.loading && filtered.length === 0}
        error={adjustments.error}
        empty={filtered.length === 0}
        hasRows={filtered.length > 0}
        emptyMessage={t("inventory.adjustments.empty")}
        onRetry={adjustments.reload}
      >
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          minWidth="min-w-[1120px]"
          emptyMessage={t("inventory.adjustments.empty")}
        />
      </ResourceState>

      {canAdjust ? (
        <NewAdjustmentModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={adjustments.reload}
        />
      ) : null}

      {viewingId ? (
        <StockAdjustmentDetailModal
          adjustmentId={viewingId}
          onClose={() => setViewingId(null)}
        />
      ) : null}
    </div>
  );
}
