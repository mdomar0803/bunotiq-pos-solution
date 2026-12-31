"use client";

/**
 * The manufacturers page.
 *
 * The list comes from `GET /manufacturers`, which returns **every**
 * active manufacturer — no pagination, no truncation. The medicine
 * form's dropdown reads the same complete list, so a manufacturer added
 * here appears there on the next load.
 */

import { useMemo, useState } from "react";
import { Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Toolbar, SearchField } from "@/components/inventory/toolbar";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { StatusBadge } from "@/components/inventory/status-badge";
import { RowMenu } from "@/components/inventory/row-menu";
import { AddManufacturerModal } from "@/components/inventory/add-manufacturer-modal";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import {
  deleteManufacturer,
  listManufacturers,
  type Manufacturer,
} from "@/lib/api/catalogue";

export default function ManufacturersPage() {
  const { t } = useMessages();
  const { loading: sessionLoading, can } = useSession();
  const canManage = can("inventory.manage_categories");

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Manufacturer | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Manufacturer | null>(
    null,
  );

  const manufacturers = useResource<Manufacturer[] | null>(
    () => (canManage ? listManufacturers() : Promise.resolve(null)),
    [canManage],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = manufacturers.data ?? [];
    if (!term) return all;

    return all.filter(
      (manufacturer) =>
        manufacturer.name.toLowerCase().includes(term) ||
        manufacturer.code.toLowerCase().includes(term) ||
        (manufacturer.country ?? "").toLowerCase().includes(term),
    );
  }, [manufacturers.data, query]);

  const columns: TableColumn<Manufacturer>[] = [
    {
      header: t("inventory.manufacturers.modal.name"),
      cell: (manufacturer) => (
        <span className="text-[13px] font-medium whitespace-nowrap text-strong">
          {manufacturer.name}
        </span>
      ),
    },
    {
      header: t("common.code"),
      cell: (manufacturer) => (
        <span className="font-mono text-[11.5px] whitespace-nowrap text-body">
          {manufacturer.code}
        </span>
      ),
    },
    {
      header: t("inventory.manufacturers.country"),
      cell: (manufacturer) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {manufacturer.country ?? "—"}
        </span>
      ),
    },
    {
      header: t("common.status"),
      align: "center",
      cell: (manufacturer) => (
        <StatusBadge tone={manufacturer.is_active ? "positive" : "neutral"}>
          {manufacturer.is_active ? t("common.active") : t("common.inactive")}
        </StatusBadge>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (manufacturer) => (
        <RowMenu
          label={manufacturer.name}
          actions={[
            {
              label: t("inventory.edit"),
              onSelect: () => {
                setEditing(manufacturer);
                setAddOpen(true);
              },
            },
            {
              label: t("inventory.delete"),
              destructive: true,
              onSelect: () => setPendingDelete(manufacturer),
            },
          ]}
        />
      ),
    },
  ];

  async function remove(manufacturer: Manufacturer) {
    await deleteManufacturer(manufacturer.id);
    manufacturers.reload();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("inventory.manufacturers.title")}
        description={t("inventory.manufacturers.subtitle")}
        actions={
          <ActionButton
            variant="primary"
            onClick={() => {
              setEditing(null);
              setAddOpen(true);
            }}
          >
            <Plus className="size-4" strokeWidth={2.2} />
            {t("inventory.manufacturers.add")}
          </ActionButton>
        }
      />

      {sessionLoading ? (
        <LoadingState />
      ) : !canManage ? (
        <SectionCard className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-surface-soft text-faint">
            <Lock className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-semibold text-strong">
            {t("inventory.permission.title")}
          </h2>
          <p className="max-w-[55ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {t("inventory.permission.description")}
          </p>
        </SectionCard>
      ) : (
        <>
          <Toolbar>
            <SearchField
              placeholder={t("inventory.manufacturers.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              ariaLabel={t("common.search")}
            />
          </Toolbar>

          <ResourceState
            loading={
              manufacturers.loading ||
              (canManage &&
                manufacturers.data === null &&
                !manufacturers.error)
            }
            error={manufacturers.error}
            empty={filtered.length === 0}
            hasRows={filtered.length > 0}
            emptyMessage={t("inventory.manufacturers.empty")}
            onRetry={manufacturers.reload}
          >
            <DataTable
              columns={columns}
              rows={filtered}
              getRowKey={(manufacturer) => manufacturer.id}
              minWidth="min-w-[780px]"
              emptyMessage={t("inventory.manufacturers.empty")}
            />
          </ResourceState>

          <AddManufacturerModal
            open={addOpen}
            editing={editing}
            onClose={() => {
              setAddOpen(false);
              setEditing(null);
            }}
            onSaved={manufacturers.reload}
          />

          <ConfirmDialog
            open={pendingDelete !== null}
            onClose={() => setPendingDelete(null)}
            name={pendingDelete?.name ?? ""}
            onConfirm={async () => {
              if (!pendingDelete) return;
              await remove(pendingDelete);
            }}
          />
        </>
      )}
    </div>
  );
}
