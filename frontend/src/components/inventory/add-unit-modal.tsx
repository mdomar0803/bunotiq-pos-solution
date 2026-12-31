"use client";

/**
 * The unit dialog — create and edit.
 *
 * The unit table has a `code`, a `name`, and two flags: `base_unit`
 * (the unit the stock is counted in) and `is_packaging` (a unit that
 * wraps another, like a box of 10 strips). The old dialog asked for a
 * description, which the unit table does not have.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createUnit,
  updateUnit,
  type Unit,
} from "@/lib/api/catalogue";

type UnitFormHandle = {
  save: () => Promise<void>;
};

type AddUnitModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the unit is saved, so the list can reload. */
  onSaved?: () => void;
  /** The unit being edited, or `null` when adding a new one. */
  editing?: Unit | null;
};

export function AddUnitModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddUnitModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<UnitFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("inventory.units.modal.editTitle")
          : t("inventory.units.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <UnitForm
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const UnitForm = forwardRef<
  UnitFormHandle,
  {
    editing: Unit | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function UnitForm({ editing, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [baseUnit, setBaseUnit] = useState(editing?.base_unit ?? false);
  const [packaging, setPackaging] = useState(editing?.is_packaging ?? false);

  async function save() {
    const body = {
      code: code.trim(),
      name: name.trim(),
      base_unit: baseUnit,
      is_packaging: packaging,
    };

    const failure = await run(() =>
      editing ? updateUnit(editing.id, body) : createUnit(body),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <TextField
        label={t("inventory.units.modal.code")}
        placeholder={t("inventory.units.modal.codePlaceholder")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        maxLength={32}
        data-autofocus
      />

      <div className="mt-4">
        <TextField
          label={t("inventory.units.modal.name")}
          placeholder={t("inventory.units.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
        />
      </div>

      <div className="mt-4 space-y-2.5">
        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={baseUnit}
            onChange={(event) => setBaseUnit(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.units.baseUnit")}
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={packaging}
            onChange={(event) => setPackaging(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.units.packaging")}
        </label>
      </div>

      {error ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {error.message}
        </p>
      ) : null}

      {busy ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : null}
    </div>
  );
});
