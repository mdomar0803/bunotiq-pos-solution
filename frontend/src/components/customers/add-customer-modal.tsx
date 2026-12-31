"use client";

/**
 * The add-customer dialog.
 *
 * **The customer code is never sent.** The server mints `CUS-{NNNN}`
 * from the `customer` sequence, so the field is not in the form at all —
 * a client that could set a code could collide with another customer's.
 *
 * The group list comes from the API, so a group added or renamed on
 * another screen is selectable here on the next open.
 *
 * The form is a **separate component keyed by the dialog's open state**,
 * so a fresh mount starts from empty fields and refetches the groups.
 */

import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createCustomer,
  listCustomerGroups,
  type CustomerGroup,
} from "@/lib/api/customers";

type CustomerFormHandle = {
  save: () => Promise<void>;
};

type AddCustomerModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the customer is created, so the list can reload. */
  onSaved?: () => void;
};

export function AddCustomerModal({
  open,
  onClose,
  onSaved,
}: AddCustomerModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<CustomerFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("customers.modal.title")}
      size="md"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("customers.modal.save")}
    >
      <CustomerFields
        key={key}
        ref={editor}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const CustomerFields = forwardRef<
  CustomerFormHandle,
  {
    onSaved?: () => void;
    onClose: () => void;
  }
>(function CustomerFields({ onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [groupId, setGroupId] = useState("");
  const [notes, setNotes] = useState("");

  const groups = useResource<CustomerGroup[]>(
    () => listCustomerGroups(),
    [],
  );

  const groupOptions = useMemo(
    () =>
      (groups.data ?? []).map((group) => ({
        value: group.id,
        label: group.name,
      })),
    [groups.data],
  );

  async function save() {
    const failure = await run(() =>
      createCustomer({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        customer_group_id: groupId || null,
        notes: notes.trim() || null,
      }),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <p className="mb-4 text-[12px] text-muted-foreground">
        {t("customers.modal.subtitle")}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("customers.name")}
          placeholder={t("customers.modal.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          data-autofocus
        />
        <TextField
          label={t("common.phone")}
          placeholder={t("common.phone")}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("common.email")}
          type="email"
          placeholder={t("common.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <SelectField
          label={t("customers.group")}
          placeholder={t("customers.noGroup")}
          value={groupId}
          onChange={(event) => setGroupId(event.target.value)}
          options={groupOptions}
        />
      </div>

      <div className="mt-4">
        <TextAreaField
          label={t("common.notes")}
          placeholder={t("common.notes")}
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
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
