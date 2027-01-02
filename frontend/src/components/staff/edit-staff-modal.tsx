"use client";

/**
 * Edit a staff account — `PATCH /staff/{id}`.
 *
 * The dialog **fetches** the member through `GET /staff/{id}` when it
 * opens rather than trusting the list row. Only the fields the schema
 * lets an administrator edit are offered: full name, phone and
 * language. The staff code, email, username and roles are not editable
 * here — roles have their own assignment route.
 *
 * Only changed fields are sent. Clearing the phone sends an empty
 * string because the server ignores a null on this PATCH.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { SelectField, TextField } from "@/components/inventory/modal-fields";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import {
  getStaff,
  updateStaff,
  type StaffDetail,
  type StaffUpdate,
} from "@/lib/api/staff";

type StaffEditHandle = {
  save: () => Promise<boolean>;
};

type EditStaffModalProps = {
  memberId: string;
  onClose: () => void;
  /** Called after the member is saved, so the list can reload. */
  onSaved?: () => void;
};

export function EditStaffModal({
  memberId,
  onClose,
  onSaved,
}: EditStaffModalProps) {
  const { t } = useMessages();
  const editor = useRef<StaffEditHandle>(null);

  const member = useResource<StaffDetail>(() => getStaff(memberId), [memberId]);

  return (
    <Modal
      open
      onClose={onClose}
      title={t("staff.edit.title")}
      size="md"
      showSubmit={Boolean(member.data)}
      onSubmit={() => editor.current?.save() ?? Promise.resolve(false)}
      submitLabel={t("common.save")}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={member.loading}
        error={member.error}
        empty={!member.loading && !member.error && !member.data}
        hasRows={Boolean(member.data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={member.reload}
      >
        {member.data ? (
          <StaffEditForm
            key={member.data.id}
            ref={editor}
            member={member.data}
            onSaved={onSaved}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const StaffEditForm = forwardRef<
  StaffEditHandle,
  {
    member: StaffDetail;
    onSaved?: () => void;
  }
>(function StaffEditForm({ member, onSaved }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [fullName, setFullName] = useState(member.full_name);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [language, setLanguage] = useState(member.language);
  const [validationError, setValidationError] = useState<string | null>(null);

  const languageOptions = [
    { value: "en", label: t("profile.language.en") },
    { value: "bn", label: t("profile.language.bn") },
  ];
  if (!languageOptions.some((option) => option.value === member.language)) {
    languageOptions.push({
      value: member.language,
      label: member.language,
    });
  }

  async function save(): Promise<boolean> {
    setValidationError(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setValidationError(t("common.requiredField"));
      return false;
    }

    const body: StaffUpdate = {};

    if (trimmedName !== member.full_name) body.full_name = trimmedName;

    const nextPhone = phone.trim();
    if (nextPhone !== (member.phone ?? "")) body.phone = nextPhone;

    if (language !== member.language) body.language = language;

    if (Object.keys(body).length === 0) return true;

    const failure = await run(() => updateStaff(member.id, body));
    if (failure) return false;

    onSaved?.();
    return true;
  }

  useImperativeHandle(ref, () => ({ save }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <div className="mb-4 rounded-md border border-line bg-surface-soft px-3 py-2">
        <p className="font-mono text-[11.5px] text-faint">
          {member.staff_code}
        </p>
        <p className="mt-1 text-[12px] text-body">{member.email}</p>
        <p className="mt-1 text-[11.5px] text-faint">
          {t("staff.edit.immutableNote")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("common.name")}
          placeholder={t("staff.addMember.namePlaceholder")}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          maxLength={200}
          data-autofocus
        />
        <TextField
          label={t("common.phone")}
          placeholder={t("staff.edit.phonePlaceholder")}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={30}
        />
      </div>

      <div className="mt-4">
        <SelectField
          label={t("profile.language")}
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          options={languageOptions}
        />
      </div>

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
  );
});
