"use client";

/**
 * The expenses page.
 *
 * The list comes from `GET /expenses`. The **category filter is the
 * server's** — the category is a closed vocabulary, so the server
 * groups and filters on exactly the values the report can group by.
 *
 * **The totals are the server's.** The summary cards show the sums of
 * the rows on screen, which is what the staff member is looking at; the
 * report's own figures live in the reports section, over a stated
 * window.
 */

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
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
import { StatusBadge, type StatusTone } from "@/components/inventory/status-badge";
import { SummaryCard } from "@/components/inventory/summary-card";
import { Pagination } from "@/components/inventory/pagination";
import { RowMenu, type RowMenuAction } from "@/components/inventory/row-menu";
import { MethodCell } from "@/components/finance/method-cell";
import { AddExpenseModal } from "@/components/finance/add-expense-modal";
import {
  CancelExpenseModal,
  EditExpenseModal,
  ExpenseDetailModal,
} from "@/components/finance/expense-modals";
import { ResourceState } from "@/components/ui/resource-state";
import { useSession } from "@/components/auth/session-provider";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import { useCsvExport } from "@/hooks/use-csv-export";
import {
  EXPENSE_CATEGORIES,
  exportExpensesCsv,
  listExpenses,
  type Expense,
  type ExpenseCategory,
} from "@/lib/api/finance";
import { formatCurrency, formatDate } from "@/lib/format";

const pageSize = 10;

/** The tone a category's badge wears. */
const categoryTones: Record<ExpenseCategory, StatusTone> = {
  rent: "positive",
  utilities: "info",
  salary: "positive",
  transport: "warning",
  maintenance: "warning",
  supplies: "brand",
  other: "neutral",
};

export default function ExpensesPage() {
  const { t, locale } = useMessages();
  const { can, loading: sessionLoading } = useSession();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);

  // One expense drives all three dialogs, so a row's actions share a
  // single selection. `null` closes them.
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // The server guards every expense route with this permission, so the
  // screen mirrors it: without it the list would 403 on every load.
  const canManage = can("finance.manage_expenses");

  const expenses = useResource(
    () =>
      canManage
        ? listExpenses({
            page,
            page_size: pageSize,
            category:
              category === "all" ? undefined : (category as ExpenseCategory),
            search: query.trim() || undefined,
          })
        : Promise.resolve(null),
    [page, category, query, canManage],
  );

  // The export reads the **same filters** as the expense book on screen,
  // so the download is the list the user is looking at.
  const csv = useCsvExport(
    () =>
      exportExpensesCsv({
        category:
          category === "all" ? undefined : (category as ExpenseCategory),
        search: query.trim() || undefined,
      }),
    t("exports.csv.filename", { what: t("finance.expenses.title") }),
  );

  const rows = expenses.data?.data ?? [];
  const total = expenses.data?.meta.total ?? 0;
  const totalPages = expenses.data?.meta.total_pages ?? 1;

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: t("common.all") },
      ...EXPENSE_CATEGORIES.map((value) => ({
        value,
        label: t(`finance.expenses.category.${value}`),
      })),
    ],
    [t],
  );

  const columns: TableColumn<Expense>[] = [
    {
      header: t("finance.expenses.number"),
      cell: (expense) => (
        <span className="text-[13px] font-semibold whitespace-nowrap text-strong">
          {expense.expense_number}
        </span>
      ),
    },
    {
      header: t("finance.expenses.description"),
      cell: (expense) => (
        <div className="min-w-0">
          <p className="text-[13px] font-medium whitespace-nowrap text-strong">
            {expense.description}
          </p>
          {expense.vendor_name ? (
            <p className="mt-0.5 text-[11.5px] whitespace-nowrap text-faint">
              {expense.vendor_name}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      header: t("finance.expenses.category"),
      cell: (expense) => (
        <StatusBadge tone={categoryTones[expense.category] ?? "neutral"}>
          {t(`finance.expenses.category.${expense.category}`)}
        </StatusBadge>
      ),
    },
    {
      header: t("finance.expenses.amount"),
      align: "right",
      cell: (expense) => (
        <span className="text-[13px] font-semibold whitespace-nowrap text-negative tabular-nums">
          {formatCurrency(expense.amount, locale)}
        </span>
      ),
    },
    {
      header: t("common.method"),
      cell: (expense) => (
        <MethodCell method={expense.payment_method_code} />
      ),
    },
    {
      header: t("common.status"),
      cell: (expense) => (
        <StatusBadge tone={expense.status === "cancelled" ? "neutral" : "positive"}>
          {expense.status === "cancelled"
            ? t("finance.expenses.cancelled")
            : t("common.posted")}
        </StatusBadge>
      ),
    },
    {
      header: t("common.date"),
      cell: (expense) => (
        <span className="text-[12.5px] whitespace-nowrap text-faint">
          {formatDate(expense.expense_date, locale)}
        </span>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (expense) => {
        // A cancelled expense is a closed record: the server refuses both
        // an edit and a second cancellation, so only the view is offered.
        const cancelled = expense.status === "cancelled";

        const actions: RowMenuAction[] = [
          {
            label: t("common.view"),
            onSelect: () => setViewingId(expense.id),
          },
          ...(cancelled
            ? []
            : [
                {
                  label: t("common.edit"),
                  onSelect: () => setEditingId(expense.id),
                },
                {
                  label: t("finance.expenses.cancel"),
                  onSelect: () => setCancellingId(expense.id),
                  destructive: true,
                },
              ]),
        ];

        return (
          <div className="flex justify-end">
            <RowMenu label={expense.expense_number} actions={actions} />
          </div>
        );
      },
    },
  ];

  // The summary is the sum of the rows **on screen** — not the whole
  // table's total. The report's figures, over a stated window, live in
  // the reports section.
  const totalExpenses = rows.reduce(
    (sum, expense) => sum + Number(expense.amount),
    0,
  );
  const categoryCount = new Set(rows.map((item) => item.category)).size;

  // Without the permission the server would refuse every list request, so
  // the screen says so instead of showing a list that cannot load.
  if (!sessionLoading && !canManage) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("finance.expenses.title")}
          description={t("finance.expenses.subtitle")}
        />
        <div className="rounded-lg border border-line bg-panel px-6 py-10 text-center">
          <p className="text-[14px] font-semibold text-strong">
            {t("finance.expenses.permission.title")}
          </p>
          <p className="mt-1 text-[12.5px] text-body">
            {t("finance.expenses.permission.description")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("finance.expenses.title")}
        description={t("finance.expenses.subtitle")}
        actions={
          <>
            <CsvExportButton
              busy={csv.exporting}
              onClick={() => void csv.exportCsv()}
            />
            <ActionButton variant="primary" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" strokeWidth={2.2} />
              {t("finance.expenses.add")}
            </ActionButton>
          </>
        }
      />

      {csv.error ? <CsvExportBanner message={csv.error} /> : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard
          label={t("finance.expenses.total")}
          value={formatCurrency(totalExpenses, locale)}
          valueTone="negative"
        />
        <SummaryCard label={t("finance.expenses.thisMonth")} value={rows.length} />
        <SummaryCard label={t("finance.expenses.categories")} value={categoryCount} />
      </div>

      <Toolbar className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField
          className="flex-1"
          placeholder={t("finance.expenses.searchPlaceholder")}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          ariaLabel={t("common.search")}
        />
        <Select
          ariaLabel={t("finance.expenses.category")}
          options={categoryOptions}
          value={category}
          onChange={(value) => {
            setCategory(value);
            setPage(1);
          }}
          className="sm:w-[170px]"
        />
      </Toolbar>

      <ResourceState
        loading={expenses.loading}
        error={expenses.error}
        empty={rows.length === 0}
        hasRows={rows.length > 0}
        emptyMessage={t("finance.expenses.empty")}
        onRetry={expenses.reload}
      >
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(expense) => expense.id}
          minWidth="min-w-[1080px]"
          emptyMessage={t("finance.expenses.empty")}
          footer={
            <Pagination
              summary={`${page} / ${totalPages} · ${total}`}
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          }
        />
      </ResourceState>

      <AddExpenseModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={expenses.reload}
      />

      {/* A dialog mounts only for a chosen row: a dialog that has never
          been opened spends no request, and a different row gets a fresh
          mount. */}
      {viewingId ? (
        <ExpenseDetailModal
          expenseId={viewingId}
          onClose={() => setViewingId(null)}
        />
      ) : null}

      {editingId ? (
        <EditExpenseModal
          expenseId={editingId}
          onClose={() => setEditingId(null)}
          onSaved={expenses.reload}
        />
      ) : null}

      {cancellingId ? (
        <CancelExpenseModal
          expenseId={cancellingId}
          onClose={() => setCancellingId(null)}
          onSaved={expenses.reload}
        />
      ) : null}
    </div>
  );
}
