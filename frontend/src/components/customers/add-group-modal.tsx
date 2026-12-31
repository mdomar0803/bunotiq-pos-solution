"use client";

/**
 * The customer-group dialog — create and edit.
 *
 * The **code** is sent on create, because a group's code is its own
 * business identifier — the customer code is the one the server mints.
 * On edit the code is fixed: `CustomerGroupUpdate` does not carry one.
 * The discount and the ceiling are **percentage numbers**: `10.0000` is
 * 10%, not 0.1. Sending `0.1` would mean a tenth of a percent.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  createCustomerGroup,
  updateCustomerGroup,
  type CustomerGroup,
} from "@/lib/api/customers";

type GroupFormHandle = {
  save: () => Promise<void>;
};

type AddGroupModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called after the group is saved, so the list can reload. */
  onSaved?: () => void;
  /** The group being edited, or `null` when adding a new one. */
  editing?: CustomerGroup | null;
};

export function AddGroupModal({
  open,
  onClose,
  onSaved,
  editing = null,
}: AddGroupModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<GroupFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editing
          ? t("customerGroups.modal.editTitle")
          : t("customerGroups.modal.title")
      }
      size="sm"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("customerGroups.modal.save")}
    >
      <GroupFields
        key={`${key}:${editing?.id ?? "new"}`}
        ref={editor}
        editing={editing}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const GroupFields = forwardRef<
  GroupFormHandle,
  {
    editing: CustomerGroup | null;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function GroupFields({ editing, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [discount, setDiscount] = useState(editing?.discount_percent ?? "");
  const [maxDiscount, setMaxDiscount] = useState(
    editing?.max_discount_percent ?? "",
  );
  const [creditLimit, setCreditLimit] = useState(editing?.credit_limit ?? "");

  async function save() {
    const body = {
      name: name.trim(),
      discount_percent: discount.trim() || "0",
      max_discount_percent: maxDiscount.trim() || "0",
      credit_limit: creditLimit.trim() || "0",
    };

    const failure = await run(() =>
      editing
        ? updateCustomerGroup(editing.id, body)
        : createCustomerGroup({
            code: code.trim().toUpperCase(),
            ...body,
          }),
    );

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            label={t("customerGroups.code")}
            placeholder="STAFF"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            disabled={Boolean(editing)}
            data-autofocus={editing ? undefined : true}
          />
          {editing ? (
            <p className="mt-1.5 text-[11.5px] text-muted-foreground">
              {t("customerGroups.modal.codeReadOnly")}
            </p>
          ) : null}
        </div>
        <TextField
          label={t("customerGroups.name")}
          placeholder={t("customerGroups.name")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          data-autofocus={editing ? true : undefined}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("customerGroups.discount")}
          type="text"
          inputMode="decimal"
          placeholder="0.0000"
          value={discount}
          onChange={(event) => setDiscount(event.target.value)}
        />
        <TextField
          label={t("customerGroups.maxDiscount")}
          type="text"
          inputMode="decimal"
          placeholder="0.0000"
          value={maxDiscount}
          onChange={(event) => setMaxDiscount(event.target.value)}
        />
      </div>

      <p className="mt-2 text-[11.5px] text-muted-foreground">
        {t("customerGroups.modal.maxDiscountHint")}
      </p>

      <div className="mt-4">
        <TextField
          label={t("customerGroups.creditLimit")}
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={creditLimit}
          onChange={(event) => setCreditLimit(event.target.value)}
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
