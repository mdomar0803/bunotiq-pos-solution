"use client";

/**
 * The manufacturer dialog — create and edit.
 *
 * A manufacturer is a vocabulary of its own: a `code`, a `name` and a
 * `country`. It is not a brand — a brand can be made by a different
 * company — so the two are kept separate.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createManufacturer,
  updateManufacturer,
  type Manufacturer,
} from "@/lib/api/catalogue";

type ManufacturerFormHandle = {
  save: () => Promise<void>;
};

type AddManufacturerModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the manufacturer is saved, so the list can reload. */
  onSaved?: () => void;
  /** The manufacturer being edited, or `null` when adding a new one. */
  editing?: Manufacturer | null;
};

export function AddManufacturerModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddManufacturerModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<ManufacturerFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("inventory.manufacturers.modal.editTitle")
          : t("inventory.manufacturers.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <ManufacturerForm
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const ManufacturerForm = forwardRef<
  ManufacturerFormHandle,
  {
    editing: Manufacturer | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function ManufacturerForm({ editing, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [country, setCountry] = useState(editing?.country ?? "");

  async function save() {
    const body = {
      code: code.trim(),
      name: name.trim(),
      country: country.trim() || null,
    };

    const failure = await run(() =>
      editing
        ? updateManufacturer(editing.id, body)
        : createManufacturer(body),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <TextField
        label={t("inventory.manufacturers.modal.code")}
        placeholder={t("inventory.manufacturers.modal.codePlaceholder")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        maxLength={32}
        data-autofocus
      />

      <div className="mt-4">
        <TextField
          label={t("inventory.manufacturers.modal.name")}
          placeholder={t("inventory.manufacturers.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
        />
      </div>

      <div className="mt-4">
        <TextField
          label={t("inventory.manufacturers.modal.country")}
          placeholder={t("inventory.manufacturers.modal.countryPlaceholder")}
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          maxLength={80}
        />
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
