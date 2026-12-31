"use client";

/**
 * The category dialog — create and edit.
 *
 * **The code is sent, the image is not.** The category table has a
 * `code` column that the server requires and does not mint, and it has
 * no image column at all — the old dialog offered a file picker that
 * went nowhere, which is worse than not offering one.
 *
 * The form is a **separate component keyed by the dialog's open state
 * and the row being edited**, so a fresh mount starts from the right
 * values — blank when adding, the row's own values when editing.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextAreaField, TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createCategory,
  updateCategory,
  type Category,
} from "@/lib/api/catalogue";

type CategoryFormHandle = {
  save: () => Promise<void>;
};

type AddCategoryModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the category is saved, so the list can reload. */
  onSaved?: () => void;
  /** The category being edited, or `null` when adding a new one. */
  editing?: Category | null;
};

export function AddCategoryModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddCategoryModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<CategoryFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("inventory.categories.modal.editTitle")
          : t("inventory.categories.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <CategoryForm
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const CategoryForm = forwardRef<
  CategoryFormHandle,
  {
    editing: Category | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function CategoryForm({ editing, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");

  async function save() {
    const body = {
      code: code.trim(),
      name: name.trim(),
      description: description.trim() || null,
    };

    const failure = await run(() =>
      editing
        ? updateCategory(editing.id, body)
        : createCategory(body),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <TextField
        label={t("inventory.categories.modal.code")}
        placeholder={t("inventory.categories.modal.codePlaceholder")}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        maxLength={32}
        data-autofocus
      />

      <div className="mt-4">
        <TextField
          label={t("inventory.categories.modal.name")}
          placeholder={t("inventory.categories.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
        />
      </div>

      <div className="mt-4">
        <TextAreaField
          label={t("inventory.categories.modal.description")}
          placeholder={t("inventory.categories.modal.descriptionPlaceholder")}
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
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
