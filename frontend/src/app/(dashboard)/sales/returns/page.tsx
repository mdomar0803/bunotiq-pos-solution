"use client";

/**
 * The sales-returns page.
 *
 * **The list is the audit trail.** A return is written against a sale,
 * and the row the server wrote is the record of it. The audit trail is
 * append-only, so what is shown here is what happened. The figures live
 * in `after_data`; the reason the counter chose lives in the audit row's
 * own `reason` column.
 *
 * **There is no status column, and no status filter.** The
 * `sale_returns` table permits the same four codes a purchase return
 * does, but `process_return` is the only writer and it always writes
 * `completed` — no route moves a sale return again. The audit row does
 * not carry a `status` at all, so a status filter could only ever match
 * the constant it defaults to, and the other three options would return
 * an empty list that looks like data loss. The reason code is filtered
 * instead, because that is a field the row actually carries.
 *
 * **Reading the trail needs `audit_logs.view`, creating a return needs
 * `sales.process_returns`.** A cashier holds the second and not the
 * first, so the page shows a notice rather than a failed request.
 *
 * **A return is also created here.** "New return" opens the return
 * dialog, which asks for the sale and sends one `Idempotency-Key` per
 * attempt; the trail reloads only after the server confirms.
 */

import { useMemo, useState } from "react";
import { Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Toolbar, SearchField, Select } from "@/components/inventory/toolbar";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { StatusBadge } from "@/components/inventory/status-badge";
import { CustomerStat } from "@/components/customers/customer-stat";
import { reasonCodeTones } from "@/components/purchases/status-tone";
import { CreateSaleReturnModal } from "@/components/sales/create-sale-return-modal";
import { SALE_RETURN_REASONS } from "@/components/sales/sale-status";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { useSession } from "@/components/auth/session-provider";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import { listAuditLogs, type AuditLog } from "@/lib/api/audit";
import { formatCurrency, formatDateTime } from "@/lib/format";

export default function SalesReturnsPage() {
  const { t, locale } = useMessages();
  const { loading: sessionLoading, can } = useSession();

  const [query, setQuery] = useState("");
  const [reason, setReason] = useState("all");
  const [addOpen, setAddOpen] = useState(false);

  // The server re-checks this on the write; this only decides whether
  // the button is drawn at all.
  const canProcess = can("sales.process_returns");

  // **Two different permissions, and the trail needs the stricter one.**
  // Creating a return is `sales.process_returns`, but the trail below
  // reads the audit log, which `audit_logs.view` guards — a cashier
  // holds the first and not the second. Fetching without it would only
  // earn a `403` and render a failure that reads like a broken page, so
  // the fetch is skipped and a notice is shown instead.
  const canViewTrail = can("audit_logs.view");

  const trail = useResource<AuditLog[] | null>(
    () =>
      canViewTrail
        ? listAuditLogs({ action: "sale.returned", limit: 200 })
        : Promise.resolve(null),
    [canViewTrail],
  );

  const all = useMemo(() => trail.data ?? [], [trail.data]);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();

    return all.filter((row) => {
      // A sale return has **no workflow**: `process_return` writes it
      // `completed` and there is no route that moves it again, so the
      // audit row carries no `status` to filter on. The reason the
      // counter gave is the one field a trail can honestly filter by.
      const rowReason = String(row.reason ?? "");
      if (reason !== "all" && rowReason !== reason) return false;
      if (!term) return true;

      const number = String(row.after_data?.return_number ?? "");

      return (
        number.toLowerCase().includes(term) ||
        rowReason.toLowerCase().includes(term) ||
        String(row.actor_role ?? "").toLowerCase().includes(term)
      );
    });
  }, [all, query, reason]);

  const totalRefunded = all.reduce(
    (sum, row) => sum + Number(row.after_data?.refund_amount ?? 0),
    0,
  );

  const columns: TableColumn<AuditLog>[] = [
    {
      header: t("purchaseReturns.number"),
      cell: (row) => {
        const number = row.after_data?.return_number;
        return (
          <span className="text-[13px] font-semibold whitespace-nowrap text-strong">
            {typeof number === "string" ? number : "—"}
          </span>
        );
      },
    },
    {
      header: t("purchaseReturns.reason"),
      align: "center",
      cell: (row) => {
        // The reason lives in the audit row's own `reason` column —
        // the counter's code, or the note they typed. A code the
        // return dialog offers wears its label and its tone; anything
        // else is shown exactly as it was recorded.
        const reason = row.reason ?? "";
        const known = (
          SALE_RETURN_REASONS as readonly string[]
        ).includes(reason);
        return (
          <StatusBadge
            tone={
              known ? (reasonCodeTones[reason] ?? "neutral") : "neutral"
            }
          >
            {known
              ? t(`salesReturns.reason.${reason}`)
              : reason || "—"}
          </StatusBadge>
        );
      },
    },
    {
      header: t("purchaseReturns.total"),
      align: "right",
      cell: (row) => (
        <span className="text-[13px] font-semibold whitespace-nowrap text-strong tabular-nums">
          {formatCurrency(String(row.after_data?.refund_amount ?? "0"), locale)}
        </span>
      ),
    },
    {
      header: t("prescriptions.history.actor"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-faint">
          {row.actor_role ?? "—"}
        </span>
      ),
    },
    {
      header: t("common.date"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-faint">
          {formatDateTime(row.occurred_at, locale)}
        </span>
      ),
    },
  ];

  // The filter is the **reason code the counter picked**, because that
  // is the one field a sale return's audit row actually carries. The
  // server accepts free text too, so a note the counter typed shows as
  // itself rather than being dropped from the list.
  const reasonOptions = [
    { value: "all", label: t("common.all") },
    ...SALE_RETURN_REASONS.map((value) => ({
      value,
      label: t(`salesReturns.reason.${value}`),
    })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("salesReturns.title")}
        description={t("salesReturns.subtitle")}
        actions={
          canProcess ? (
            <ActionButton variant="primary" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" strokeWidth={2.2} />
              {t("salesReturns.add")}
            </ActionButton>
          ) : null
        }
      />

      {sessionLoading ? (
        <LoadingState />
      ) : !canViewTrail ? (
        <SectionCard className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-surface-soft text-faint">
            <Lock className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-semibold text-strong">
            {t("audit.permission.title")}
          </h2>
          <p className="max-w-[55ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {t("audit.permission.description")}
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CustomerStat
              label={t("common.total")}
              value={all.length}
              tone="positive"
            />
            <CustomerStat
              label={t("purchaseReturns.total")}
              value={formatCurrency(totalRefunded, locale)}
              tone="brand"
            />
          </div>

          <Toolbar className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchField
              className="flex-1"
              placeholder={t("salesReturns.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              ariaLabel={t("common.search")}
            />
            <Select
              ariaLabel={t("purchaseReturns.reason")}
              options={reasonOptions}
              value={reason}
              onChange={setReason}
              className="sm:w-[190px]"
            />
          </Toolbar>

          <ResourceState
            loading={trail.loading}
            error={trail.error}
            empty={rows.length === 0}
            hasRows={rows.length > 0}
            emptyMessage={t("salesReturns.empty")}
            onRetry={trail.reload}
          >
            <DataTable
              columns={columns}
              rows={rows}
              getRowKey={(row) => row.id}
              minWidth="min-w-[960px]"
              emptyMessage={t("salesReturns.empty")}
            />
          </ResourceState>
        </>
      )}

      {addOpen ? (
        <CreateSaleReturnModal
          saleId={null}
          onClose={() => setAddOpen(false)}
          onSaved={trail.reload}
        />
      ) : null}
    </div>
  );
}
