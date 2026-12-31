"use client";

/**
 * The brand dialog — create and edit.
 *
 * The brand table has a `code`, a `name` and a `country` — and no
 * manufacturer column, because a manufacturer is its own vocabulary.
 * The old dialog asked for a manufacturer, which the server would have
 * refused.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createBrand,
  updateBrand,
  type Brand,
} from "@/lib/api/catalogue";

type BrandFormHandle = {
  save: () => Promise<void>;
};

type AddBrandModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the brand is saved, so the list can reload. */
  onSaved?: () => void;
  /** The brand being edited, or `null` when adding a new one. */
  editing?: Brand | null;
};

export function AddBrandModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddBrandModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<BrandFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("inventory.brands.modal.editTitle")
          : t("inventory.brands.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <BrandForm
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const BrandForm = forwardRef<
  BrandFormHandle,
  {
    editing: Brand | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function BrandForm({ editing, onSaved, onClose }, ref) {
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
      editing ? updateBrand(editing.id, body) : createBrand(body),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <TextField
        label={t("inventory.brands.modal.code")}
        placeholder={t("inventory.brands.modal.codePlaceholder")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        maxLength={32}
        data-autofocus
      />

      <div className="mt-4">
        <TextField
          label={t("inventory.brands.modal.name")}
          placeholder={t("inventory.brands.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
        />
      </div>

      <div className="mt-4">
        <TextField
          label={t("inventory.brands.modal.country")}
          placeholder={t("inventory.brands.modal.countryPlaceholder")}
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
