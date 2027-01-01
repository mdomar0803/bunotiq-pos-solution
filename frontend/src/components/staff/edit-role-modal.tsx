"use client";

/**
 * Edit a role — `PATCH /roles/{id}`.
 *
 * The role **key** is not editable: it is the identifier the frontend
 * and the permission catalogue refer to. Only the name, description and
 * active state are sent, and only the fields that changed.
 *
 * Editing the permission set stays on its own dialog: the server's
 * `PUT /roles/{id}/permissions` replaces the whole set, which is a
 * different operation from renaming the role.
 */

import { useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextAreaField, TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { updateRole, type Role } from "@/lib/api/staff";

type EditRoleModalProps = {
  role: Role;
  onClose: () => void;
  /** Called after the role is saved, so the list can reload. */
  onSaved?: () => void;
};

export function EditRoleModal({ role, onClose, onSaved }: EditRoleModalProps) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [isActive, setIsActive] = useState(role.is_active);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function save(): Promise<boolean> {
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError(t("common.requiredField"));
      return false;
    }

    const body: { name?: string; description?: string | null; is_active?: boolean } =
      {};

    if (trimmedName !== role.name) body.name = trimmedName;

    const nextDescription = description.trim();
    if (nextDescription !== (role.description ?? "")) {
      body.description = nextDescription;
    }

    if (isActive !== role.is_active) body.is_active = isActive;

    if (Object.keys(body).length === 0) return true;

    const failure = await run(() => updateRole(role.id, body));
    if (failure) return false;

    onSaved?.();
    return true;
  }

  const shownError = validationError ?? error?.message ?? null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("staff.roles.edit.title")}
      size="md"
      onSubmit={save}
      submitLabel={t("common.save")}
      cancelLabel={t("common.cancel")}
    >
      <div>
        <div className="mb-4 rounded-md border border-line bg-surface-soft px-3 py-2">
          <p className="font-mono text-[11.5px] text-faint">{role.role_key}</p>
          <p className="mt-1 text-[11.5px] text-body">
            {t("staff.roles.edit.keyHint")}
          </p>
        </div>

        <TextField
          label={t("common.name")}
          placeholder={t("staff.roles.addRole.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          data-autofocus
        />

        <div className="mt-4">
          <TextAreaField
            label={t("common.notes")}
            placeholder={t("staff.roles.addRole.descriptionPlaceholder")}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
          />
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("staff.roles.edit.active")}
        </label>

        {shownError ? (
          <p className="mt-3 text-[12px] text-negative" role="alert">
            {shownError}
          </p>
        ) : null}

        {busy ? (
          <p className="mt-3 text-[12px] text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
