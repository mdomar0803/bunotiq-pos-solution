"use client";

/**
 * The dosage-form dialog — create and edit.
 *
 * A dosage form carries a `code`, a `name` and `is_unit_dispensed`
 * (whether the form is dispensed as individual units, like a tablet,
 * rather than as a measured amount).
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createMedicineForm,
  updateMedicineForm,
  type MedicineForm,
} from "@/lib/api/catalogue";

type MedicineFormHandle = {
  save: () => Promise<void>;
};

type AddMedicineFormModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the dosage form is saved, so the list can reload. */
  onSaved?: () => void;
  /** The dosage form being edited, or `null` when adding a new one. */
  editing?: MedicineForm | null;
};

export function AddMedicineFormModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddMedicineFormModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<MedicineFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("inventory.medicineForms.modal.editTitle")
          : t("inventory.medicineForms.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <MedicineFormFields
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const MedicineFormFields = forwardRef<
  MedicineFormHandle,
  {
    editing: MedicineForm | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function MedicineFormFields({ editing, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [isUnitDispensed, setIsUnitDispensed] = useState(
    editing?.is_unit_dispensed ?? true,
  );

  async function save() {
    const body = {
      code: code.trim(),
      name: name.trim(),
      is_unit_dispensed: isUnitDispensed,
    };

    const failure = await run(() =>
      editing
        ? updateMedicineForm(editing.id, body)
        : createMedicineForm(body),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <TextField
        label={t("inventory.medicineForms.modal.code")}
        placeholder={t("inventory.medicineForms.modal.codePlaceholder")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        maxLength={32}
        data-autofocus
      />

      <div className="mt-4">
        <TextField
          label={t("inventory.medicineForms.modal.name")}
          placeholder={t("inventory.medicineForms.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
        />
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
        <input
          type="checkbox"
          checked={isUnitDispensed}
          onChange={(event) => setIsUnitDispensed(event.target.checked)}
          className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
        />
        {t("inventory.medicineForms.modal.isUnitDispensed")}
      </label>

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
