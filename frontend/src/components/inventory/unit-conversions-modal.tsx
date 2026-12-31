"use client";

/**
 * The unit-conversions dialog for one medicine.
 *
 * Conversions are **per medicine, never global** (api-contracts §3.8):
 * a strip of ten tablets is a conversion on this medicine, not on every
 * medicine in the shop. The list is fetched when the dialog opens and
 * re-read after every add or remove.
 */

import { useMemo, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextField,
} from "@/components/inventory/modal-fields";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ResourceState } from "@/components/ui/resource-state";
import { ActionButton } from "@/components/ui/action-button";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import { isWholeQuantity } from "@/lib/validators";
import {
  createUnitConversion,
  deleteUnitConversion,
  listUnitConversions,
  listUnits,
  type Medicine,
  type Unit,
  type UnitConversion,
} from "@/lib/api/catalogue";

type UnitConversionsModalProps = {
  medicine: Medicine;
  /** Whether the caller may add or remove conversions. */
  canEdit: boolean;
  onClose: () => void;
};

export function UnitConversionsModal({
  medicine,
  canEdit,
  onClose,
}: UnitConversionsModalProps) {
  const { t } = useMessages();

  const conversions = useResource<UnitConversion[]>(
    () => listUnitConversions(medicine.id),
    [medicine.id],
  );
  const units = useResource<Unit[]>(
    () => listUnits({ include_inactive: true }),
    [],
  );

  const [pendingDelete, setPendingDelete] = useState<UnitConversion | null>(
    null,
  );
  const [fromUnitId, setFromUnitId] = useState("");
  const [toUnitId, setToUnitId] = useState("");
  const [factor, setFactor] = useState("");
  const [isPurchaseUnit, setIsPurchaseUnit] = useState(false);
  const [isSaleUnit, setIsSaleUnit] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, runForResult } = useAction();

  const unitOptions = useMemo(
    () =>
      (units.data ?? []).map((unit) => ({
        value: unit.id,
        label: unit.name,
      })),
    [units.data],
  );

  const columns: TableColumn<UnitConversion>[] = [
    {
      header: t("inventory.medicines.conversionsFromUnit"),
      cell: (conversion) => (
        <span className="text-[12.5px] whitespace-nowrap text-strong">
          {conversion.from_unit?.name ?? "—"}
        </span>
      ),
    },
    {
      header: t("inventory.medicines.conversionsToUnit"),
      cell: (conversion) => (
        <span className="text-[12.5px] whitespace-nowrap text-strong">
          {conversion.to_unit?.name ?? "—"}
        </span>
      ),
    },
    {
      header: t("inventory.medicines.conversionsFactor"),
      align: "right",
      cell: (conversion) => (
        <span className="text-[12.5px] font-semibold whitespace-nowrap text-strong tabular-nums">
          {conversion.factor}
        </span>
      ),
    },
    {
      header: t("inventory.medicines.conversionsPurchaseUnit"),
      align: "center",
      cell: (conversion) => (
        <StatusBadge tone={conversion.is_purchase_unit ? "positive" : "neutral"}>
          {conversion.is_purchase_unit ? t("common.yes") : t("common.no")}
        </StatusBadge>
      ),
    },
    {
      header: t("inventory.medicines.conversionsSaleUnit"),
      align: "center",
      cell: (conversion) => (
        <StatusBadge tone={conversion.is_sale_unit ? "positive" : "neutral"}>
          {conversion.is_sale_unit ? t("common.yes") : t("common.no")}
        </StatusBadge>
      ),
    },
    ...(canEdit
      ? [
          {
            header: t("common.actions"),
            align: "right" as const,
            cell: (conversion: UnitConversion) => (
              <button
                type="button"
                onClick={() => setPendingDelete(conversion)}
                className="rounded-sm px-2 py-1 text-[12px] font-medium text-negative transition-colors hover:bg-negative/10"
              >
                {t("inventory.delete")}
              </button>
            ),
          },
        ]
      : []),
  ];

  async function addConversion() {
    setValidationError(null);

    const validFactor =
      isWholeQuantity(factor) && /[1-9]/.test(factor);

    if (
      !fromUnitId ||
      !toUnitId ||
      fromUnitId === toUnitId ||
      !validFactor
    ) {
      setValidationError(t("inventory.medicines.conversionsInvalid"));
      return;
    }

    const result = await runForResult(() =>
      createUnitConversion(medicine.id, {
        from_unit_id: fromUnitId,
        to_unit_id: toUnitId,
        factor: factor.trim(),
        is_purchase_unit: isPurchaseUnit,
        is_sale_unit: isSaleUnit,
      }),
    );

    if (!result) return;

    setFromUnitId("");
    setToUnitId("");
    setFactor("");
    setIsPurchaseUnit(false);
    setIsSaleUnit(false);
    conversions.reload();
  }

  async function removeConversion(conversion: UnitConversion) {
    await deleteUnitConversion(conversion.id);
    conversions.reload();
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={t("inventory.medicines.conversions")}
        size="lg"
        showSubmit={false}
        onSubmit={() => false}
        cancelLabel={t("common.close")}
      >
        <div>
          <p className="text-[12px] text-muted-foreground">
            {t("inventory.medicines.conversionsSubtitle", {
              name: medicine.name,
            })}
          </p>

          <div className="mt-4">
            <ResourceState
              loading={conversions.loading}
              error={conversions.error}
              empty={(conversions.data ?? []).length === 0}
              hasRows={(conversions.data ?? []).length > 0}
              emptyMessage={t("inventory.medicines.conversionsEmpty")}
              onRetry={conversions.reload}
            >
              <DataTable
                columns={columns}
                rows={conversions.data ?? []}
                getRowKey={(conversion) => conversion.id}
                minWidth="min-w-[560px]"
                emptyMessage={t("inventory.medicines.conversionsEmpty")}
              />
            </ResourceState>
          </div>

          {canEdit ? (
            <div className="mt-5 rounded-lg border border-line bg-surface-soft p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label={t("inventory.medicines.conversionsFromUnit")}
                  placeholder={t("inventory.medicines.conversionsFromUnit")}
                  value={fromUnitId}
                  onChange={(event) => setFromUnitId(event.target.value)}
                  options={unitOptions}
                />
                <SelectField
                  label={t("inventory.medicines.conversionsToUnit")}
                  placeholder={t("inventory.medicines.conversionsToUnit")}
                  value={toUnitId}
                  onChange={(event) => setToUnitId(event.target.value)}
                  options={unitOptions}
                />
              </div>

              <div className="mt-4 sm:w-1/2">
                <TextField
                  label={t("inventory.medicines.conversionsFactor")}
                  type="number"
                  min="1"
                  step="1"
                  placeholder={t(
                    "inventory.medicines.conversionsFactorPlaceholder",
                  )}
                  value={factor}
                  onChange={(event) => setFactor(event.target.value)}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5">
                <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
                  <input
                    type="checkbox"
                    checked={isPurchaseUnit}
                    onChange={(event) =>
                      setIsPurchaseUnit(event.target.checked)
                    }
                    className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
                  />
                  {t("inventory.medicines.conversionsPurchaseUnit")}
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
                  <input
                    type="checkbox"
                    checked={isSaleUnit}
                    onChange={(event) => setIsSaleUnit(event.target.checked)}
                    className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
                  />
                  {t("inventory.medicines.conversionsSaleUnit")}
                </label>
              </div>

              {units.error ? (
                <p className="mt-3 text-[12px] text-negative" role="alert">
                  {units.error.message}
                </p>
              ) : null}

              {validationError || error ? (
                <p className="mt-3 text-[12px] text-negative" role="alert">
                  {validationError ?? error?.message}
                </p>
              ) : null}

              <div className="mt-4">
                <ActionButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void addConversion()}
                >
                  {t("inventory.medicines.conversionsAdd")}
                </ActionButton>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={t("inventory.medicines.conversionsRemoveTitle")}
        name={
          pendingDelete
            ? `${pendingDelete.from_unit?.name ?? "—"} → ${pendingDelete.to_unit?.name ?? "—"}`
            : ""
        }
        onConfirm={async () => {
          if (!pendingDelete) return;
          await removeConversion(pendingDelete);
        }}
      />
    </>
  );
}
