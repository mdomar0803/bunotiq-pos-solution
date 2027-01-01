"use client";

/**
 * Reset another member's password —
 * `POST /staff/{id}/reset-password`.
 *
 * The dialog is mounted only while a member is chosen, so the typed
 * password lives in component state and is discarded on close. It is
 * never logged or written to browser storage. On success the field is
 * cleared and the server's message is shown; the modal stays open so
 * the operator can read it before closing.
 *
 * The server revokes every session for the member on a reset, which the
 * dialog states before the request is sent.
 */

import { useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { resetStaffPassword, type StaffMember } from "@/lib/api/staff";

type ResetStaffPasswordModalProps = {
  member: StaffMember;
  onClose: () => void;
  onSaved?: () => void;
};

export function ResetStaffPasswordModal({
  member,
  onClose,
  onSaved,
}: ResetStaffPasswordModalProps) {
  const { t } = useMessages();
  const { busy, error, runForResult } = useAction();

  const [password, setPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const done = successMessage !== null;

  async function save(): Promise<boolean> {
    setValidationError(null);

    if (!password) {
      setValidationError(t("common.requiredField"));
      return false;
    }

    const response = await runForResult(() =>
      resetStaffPassword(member.id, {
        new_password: password,
        must_change_password: mustChange,
      }),
    );
    if (!response) return false;

    setPassword("");
    setSuccessMessage(response.message);
    onSaved?.();
    return false;
  }

  const shownError = validationError ?? error?.message ?? null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("staff.resetPassword.title")}
      size="md"
      showSubmit={!done}
      onSubmit={save}
      submitLabel={t("staff.resetPassword.submit")}
      cancelLabel={done ? t("common.close") : t("common.cancel")}
    >
      <div>
        <p className="text-[12.5px] leading-relaxed text-body">
          {t("staff.resetPassword.description", {
            name: member.full_name,
            code: member.staff_code,
          })}
        </p>
        <p className="mt-1.5 text-[12px] text-faint">
          {t("staff.resetPassword.warning")}
        </p>

        {done ? (
          <p
            className="mt-4 rounded-md border border-positive/25 bg-positive/[0.06] px-3 py-2 text-[12.5px] text-positive"
            role="status"
          >
            {successMessage}
          </p>
        ) : (
          <>
            <div className="mt-4">
              <TextField
                label={t("staff.resetPassword.newPassword")}
                type="password"
                autoComplete="new-password"
                placeholder={t("staff.addMember.passwordPlaceholder")}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={256}
                data-autofocus
              />
            </div>

            <label className="mt-3.5 flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
              <input
                type="checkbox"
                checked={mustChange}
                onChange={(event) => setMustChange(event.target.checked)}
                className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
              />
              {t("staff.resetPassword.mustChange")}
            </label>
          </>
        )}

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
