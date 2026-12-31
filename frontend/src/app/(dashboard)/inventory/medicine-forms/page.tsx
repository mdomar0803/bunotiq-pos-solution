"use client";

/**
 * The dosage-forms page.
 *
 * The list comes from `GET /medicine-forms`, which returns **every**
 * active form — no pagination, no truncation. The medicine form's
 * dropdown reads the same complete list, so a form added here appears
 * there on the next load.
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
import { AddMedicineFormModal } from "@/components/inventory/add-medicine-form-modal";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import {
  deleteMedicineForm,
  listMedicineForms,
  type MedicineForm,
} from "@/lib/api/catalogue";

export default function MedicineFormsPage() {
  const { t } = useMessages();
  const { loading: sessionLoading, can } = useSession();
  const canManage = can("inventory.manage_categories");

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineForm | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MedicineForm | null>(null);

  const forms = useResource<MedicineForm[] | null>(
    () => (canManage ? listMedicineForms() : Promise.resolve(null)),
    [canManage],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = forms.data ?? [];
    if (!term) return all;

    return all.filter(
      (form) =>
        form.name.toLowerCase().includes(term) ||
        form.code.toLowerCase().includes(term),
    );
  }, [forms.data, query]);

  const columns: TableColumn<MedicineForm>[] = [
    {
      header: t("inventory.medicineForms.modal.name"),
      cell: (form) => (
        <span className="text-[13px] font-medium whitespace-nowrap text-strong">
          {form.name}
        </span>
      ),
    },
    {
      header: t("common.code"),
      cell: (form) => (
        <span className="font-mono text-[11.5px] whitespace-nowrap text-body">
          {form.code}
        </span>
      ),
    },
    {
      header: t("inventory.medicineForms.unitDispensed"),
      align: "center",
      cell: (form) => (
        <StatusBadge tone={form.is_unit_dispensed ? "positive" : "neutral"}>
          {form.is_unit_dispensed ? t("common.yes") : t("common.no")}
        </StatusBadge>
      ),
    },
    {
      header: t("common.status"),
      align: "center",
      cell: (form) => (
        <StatusBadge tone={form.is_active ? "positive" : "neutral"}>
          {form.is_active ? t("common.active") : t("common.inactive")}
        </StatusBadge>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (form) => (
        <RowMenu
          label={form.name}
          actions={[
            {
              label: t("inventory.edit"),
              onSelect: () => {
                setEditing(form);
                setAddOpen(true);
              },
            },
            {
              label: t("inventory.delete"),
              destructive: true,
              onSelect: () => setPendingDelete(form),
            },
          ]}
        />
      ),
    },
  ];

  async function remove(form: MedicineForm) {
    await deleteMedicineForm(form.id);
    forms.reload();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("inventory.medicineForms.title")}
        description={t("inventory.medicineForms.subtitle")}
        actions={
          <ActionButton
            variant="primary"
            onClick={() => {
              setEditing(null);
              setAddOpen(true);
            }}
          >
            <Plus className="size-4" strokeWidth={2.2} />
            {t("inventory.medicineForms.add")}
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
              placeholder={t("inventory.medicineForms.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              ariaLabel={t("common.search")}
            />
          </Toolbar>

          <ResourceState
            loading={
              forms.loading ||
              (canManage && forms.data === null && !forms.error)
            }
            error={forms.error}
            empty={filtered.length === 0}
            hasRows={filtered.length > 0}
            emptyMessage={t("inventory.medicineForms.empty")}
            onRetry={forms.reload}
          >
            <DataTable
              columns={columns}
              rows={filtered}
              getRowKey={(form) => form.id}
              minWidth="min-w-[720px]"
              emptyMessage={t("inventory.medicineForms.empty")}
            />
          </ResourceState>

          <AddMedicineFormModal
            open={addOpen}
            editing={editing}
            onClose={() => {
              setAddOpen(false);
              setEditing(null);
            }}
            onSaved={forms.reload}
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
