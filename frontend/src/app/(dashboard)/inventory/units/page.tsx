"use client";

/**
 * The units page.
 *
 * The list comes from `GET /units`, which returns **every** row. The
 * old page carried eight hardcoded units with invented medicine
 * counts; the dropdowns elsewhere offered five of the eight (defect
 * #20).
 *
 * The unit table has no description column and no medicine counter, so
 * the card shows what the server sent — the code and the two flags —
 * and nothing it did not.
 */

import { useMemo, useState } from "react";
import { Boxes, Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Toolbar, SearchField } from "@/components/inventory/toolbar";
import { IconTile } from "@/components/inventory/icon-tile";
import { StatusBadge } from "@/components/inventory/status-badge";
import { RowMenu } from "@/components/inventory/row-menu";
import { AddUnitModal } from "@/components/inventory/add-unit-modal";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import { deleteUnit, listUnits, type Unit } from "@/lib/api/catalogue";

export default function UnitsPage() {
  const { t } = useMessages();
  const { loading: sessionLoading, can } = useSession();
  const canManage = can("inventory.manage_categories");

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Unit | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Unit | null>(null);

  const units = useResource<Unit[] | null>(
    () => (canManage ? listUnits() : Promise.resolve(null)),
    [canManage],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = units.data ?? [];
    if (!term) return all;

    return all.filter(
      (unit) =>
        unit.name.toLowerCase().includes(term) ||
        unit.code.toLowerCase().includes(term),
    );
  }, [units.data, query]);

  async function remove(unit: Unit) {
    await deleteUnit(unit.id);
    units.reload();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("inventory.units.title")}
        description={t("inventory.units.subtitle")}
        actions={
          <ActionButton
            variant="primary"
            onClick={() => {
              setEditing(null);
              setAddOpen(true);
            }}
          >
            <Plus className="size-4" strokeWidth={2.2} />
            {t("inventory.units.add")}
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
              placeholder={t("inventory.units.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              ariaLabel={t("common.search")}
            />
          </Toolbar>

          <ResourceState
            loading={
              units.loading ||
              (canManage && units.data === null && !units.error)
            }
            error={units.error}
            empty={filtered.length === 0}
            hasRows={filtered.length > 0}
            emptyMessage={t("inventory.units.empty")}
            onRetry={units.reload}
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((unit) => (
                <article
                  key={unit.id}
                  className="group rounded-lg border border-line bg-panel p-4 transition-colors duration-200 hover:border-line-strong hover:bg-panel-raised"
                >
                  <div className="flex items-start gap-3">
                    <IconTile icon={Boxes} tone="brand" size="md" />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h2 className="truncate text-[15px] font-semibold tracking-tight text-strong">
                        {unit.name}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-faint">{unit.code}</p>
                    </div>
                    <RowMenu
                      label={unit.name}
                      actions={[
                        {
                          label: t("inventory.edit"),
                          onSelect: () => {
                            setEditing(unit);
                            setAddOpen(true);
                          },
                        },
                        {
                          label: t("inventory.delete"),
                          destructive: true,
                          onSelect: () => setPendingDelete(unit),
                        },
                      ]}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {unit.base_unit ? (
                      <StatusBadge tone="brand">
                        {t("inventory.units.baseUnit")}
                      </StatusBadge>
                    ) : null}
                    {unit.is_packaging ? (
                      <StatusBadge tone="info">
                        {t("inventory.units.packaging")}
                      </StatusBadge>
                    ) : null}
                    {!unit.is_active ? (
                      <StatusBadge tone="neutral">
                        {t("common.inactive")}
                      </StatusBadge>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          </ResourceState>

          <AddUnitModal
            open={addOpen}
            editing={editing}
            onClose={() => {
              setAddOpen(false);
              setEditing(null);
            }}
            onSaved={units.reload}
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
