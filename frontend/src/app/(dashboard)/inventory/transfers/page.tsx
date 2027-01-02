"use client";

/**
 * The stock transfers page.
 *
 * **A transfer has two acts, and the page shows both.** *Dispatched*
 * means the quantity has left the source shelf and is on a trolley;
 * *received* means it has arrived at the destination. The old page
 * showed five fake transfers with invented staff names and routes
 * between branches that do not exist — and it had no way to move the
 * stock at all.
 *
 * **The total is conserved.** A dispatch takes the quantity out of the
 * source; a receipt puts the same quantity into the destination. The
 * page shows the quantity the server reported, and the server wrote
 * both halves of the pair in one transaction.
 *
 * **A transfer is created in `draft` and moves nothing** until it is
 * dispatched, so the "New transfer" button opens a form rather than
 * moving stock.
 */

import { useMemo, useState } from "react";
import { Eye, Lock, Plus, Truck } from "lucide-react";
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
import { NewTransferModal } from "@/components/inventory/new-transfer-modal";
import { StockTransferDetailModal } from "@/components/inventory/stock-transfer-detail-modal";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import { useCsvExport } from "@/hooks/use-csv-export";
import {
  dispatchStockTransfer,
  exportStockTransfersCsv,
  listStockTransfers,
  receiveStockTransfer,
  type StockTransferSummary,
} from "@/lib/api/stock";
import { formatCurrency, formatDate, formatQuantity } from "@/lib/format";

/** The statuses a transfer can be in. */
const TRANSFER_STATUSES = [
  "draft",
  "dispatched",
  "in_transit",
  "received",
  "cancelled",
] as const;

export default function StockTransfersPage() {
  const { t, locale } = useMessages();
  const { loading: sessionLoading, can } = useSession();
  const canView = can("stock.view");
  const canTransfer = can("stock.transfer");
  const { busy, error, run } = useAction();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const transfers = useResource<StockTransferSummary[]>(
    () =>
      canView
        ? listStockTransfers({
            status: status === "all" ? undefined : status,
            page_size: 100,
          })
        : Promise.resolve([]),
    [canView, status],
  );

  // The export reads the **same filters** as the list on screen, so the
  // download is the list the user is looking at.
  const csv = useCsvExport(
    () =>
      exportStockTransfersCsv({
        status: status === "all" ? undefined : status,
      }),
    t("exports.csv.filename", { what: t("inventory.transfers.title") }),
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = transfers.data ?? [];
    if (!term) return all;

    return all.filter(
      (row) =>
        row.transfer_number.toLowerCase().includes(term) ||
        row.from_location_name?.toLowerCase().includes(term) ||
        row.to_location_name?.toLowerCase().includes(term),
    );
  }, [transfers.data, query]);

  const statusOptions = useMemo(
    () => [
      { value: "all", label: t("inventory.stock.allStatus") },
      ...TRANSFER_STATUSES.map((value) => ({
        value,
        label: t(`inventory.stockDocuments.status.${value}`),
      })),
    ],
    [t],
  );

  async function move(id: string, act: "dispatch" | "receive") {
    await run(() =>
      act === "dispatch"
        ? dispatchStockTransfer(id)
        : receiveStockTransfer(id),
    );
    transfers.reload();
  }

  const columns: TableColumn<StockTransferSummary>[] = [
    {
      header: t("inventory.transfers.transferNo"),
      cell: (row) => (
        <span className="font-mono text-[11.5px] whitespace-nowrap text-body">
          {row.transfer_number}
        </span>
      ),
    },
    {
      header: t("inventory.transfers.route"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {row.from_location_name ?? "—"} → {row.to_location_name ?? "—"}
        </span>
      ),
    },
    {
      header: t("common.quantity"),
      align: "right",
      cell: (row) => (
        <span className="text-[13px] font-semibold whitespace-nowrap text-strong tabular-nums">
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
          {formatDate(row.transfer_date, locale)}
        </span>
      ),
    },
    {
      header: t("common.status"),
      align: "center",
      cell: (row) => (
        <StatusBadge tone={statusTone(row.status)}>
          {t(`inventory.stockDocuments.status.${row.status}`)}
        </StatusBadge>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <ActionButton
            variant="outline"
            size="sm"
            onClick={() => setViewingId(row.id)}
          >
            <Eye className="size-3.5" strokeWidth={1.9} />
            {t("common.view")}
          </ActionButton>
          {canTransfer && row.status === "draft" ? (
            <ActionButton
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void move(row.id, "dispatch")}
            >
              <Truck className="size-3.5" strokeWidth={2} />
              {t("inventory.stockDocuments.dispatch")}
            </ActionButton>
          ) : canTransfer &&
            (row.status === "dispatched" || row.status === "in_transit") ? (
            <ActionButton
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void move(row.id, "receive")}
            >
              {t("inventory.stockDocuments.receive")}
            </ActionButton>
          ) : null}
        </div>
      ),
    },
  ];

  if (sessionLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("inventory.transfers.title")}
          description={t("inventory.transfers.subtitle")}
        />
        <LoadingState />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("inventory.transfers.title")}
          description={t("inventory.transfers.subtitle")}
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
        title={t("inventory.transfers.title")}
        description={t("inventory.transfers.subtitle")}
        actions={
          <>
            <CsvExportButton
              busy={csv.exporting}
              onClick={() => void csv.exportCsv()}
            />
            {canTransfer ? (
              <ActionButton
                variant="primary"
                onClick={() => setModalOpen(true)}
              >
                <Plus className="size-4" strokeWidth={2} />
                {t("inventory.transfers.new")}
              </ActionButton>
            ) : null}
          </>
        }
      />

      {csv.error ? <CsvExportBanner message={csv.error} /> : null}

      <Toolbar className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchField
          className="flex-1"
          placeholder={t("inventory.transfers.searchPlaceholder")}
          value={query}
          onChange={setQuery}
          ariaLabel={t("common.search")}
        />
        <Select
          ariaLabel={t("common.status")}
          options={statusOptions}
          value={status}
          onChange={setStatus}
          className="md:w-[160px]"
        />
      </Toolbar>

      {error ? (
        <p className="text-[12px] text-negative" role="alert">
          {error.message}
        </p>
      ) : null}

      <ResourceState
        loading={transfers.loading && filtered.length === 0}
        error={transfers.error}
        empty={filtered.length === 0}
        hasRows={filtered.length > 0}
        emptyMessage={t("inventory.transfers.empty")}
        onRetry={transfers.reload}
      >
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          minWidth="min-w-[1220px]"
          emptyMessage={t("inventory.transfers.empty")}
        />
      </ResourceState>

      {canTransfer ? (
        <NewTransferModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={transfers.reload}
        />
      ) : null}

      {viewingId ? (
        <StockTransferDetailModal
          transferId={viewingId}
          canAct={canTransfer}
          onClose={() => setViewingId(null)}
          onChanged={transfers.reload}
        />
      ) : null}
    </div>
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
