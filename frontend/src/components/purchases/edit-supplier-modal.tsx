"use client";

/**
 * Edit one supplier.
 *
 * The dialog **fetches** the record through `GET /suppliers/{id}` when it
 * opens, rather than trusting the list row: the row is a summary and may
 * be stale. Saving sends only the fields that changed through
 * `PATCH /suppliers/{id}`, then refreshes the list.
 *
 * The supplier code is not editable — it is minted once by the server.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import { TextField } from "@/components/inventory/modal-fields";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail } from "@/hooks/use-resource";
import {
  getSupplier,
  updateSupplier,
  type SupplierDetail,
  type SupplierUpdate,
} from "@/lib/api/purchasing";

type SupplierFormHandle = {
  save: () => Promise<void>;
};

type EditSupplierModalProps = {
  supplierId: string;
  onClose: () => void;
  /** Called after the supplier is saved, so the list can reload. */
  onSaved?: () => void;
};

export function EditSupplierModal({
  supplierId,
  onClose,
  onSaved,
}: EditSupplierModalProps) {
  const { t } = useMessages();
  const editor = useRef<SupplierFormHandle>(null);

  const supplier = useDetail<SupplierDetail>(
    () => getSupplier(supplierId),
    [supplierId],
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("suppliers.edit.title")}
      size="md"
      showSubmit={Boolean(supplier.data)}
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("suppliers.modal.save")}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={supplier.loading}
        error={supplier.error}
        empty={!supplier.loading && !supplier.error && !supplier.data}
        hasRows={Boolean(supplier.data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={supplier.reload}
      >
        {supplier.data ? (
          <SupplierEditForm
            key={supplier.data.id}
            ref={editor}
            supplier={supplier.data}
            onSaved={onSaved}
            onClose={onClose}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const SupplierEditForm = forwardRef<
  SupplierFormHandle,
  {
    supplier: SupplierDetail;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function SupplierEditForm({ supplier, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [name, setName] = useState(supplier.name);
  const [legalName, setLegalName] = useState(supplier.legal_name ?? "");
  const [contactPerson, setContactPerson] = useState(
    supplier.contact_person ?? "",
  );
  const [phone, setPhone] = useState(supplier.phone ?? "");
  const [email, setEmail] = useState(supplier.email ?? "");
  const [address, setAddress] = useState(supplier.address ?? "");
  const [licenseNumber, setLicenseNumber] = useState(
    supplier.license_number ?? "",
  );
  const [paymentTerms, setPaymentTerms] = useState(
    String(supplier.payment_terms_days),
  );
  const [creditLimit, setCreditLimit] = useState(supplier.credit_limit);
  const [isActive, setIsActive] = useState(supplier.is_active);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function save() {
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError(t("common.requiredField"));
      return;
    }

    const body: SupplierUpdate = {};

    if (trimmedName !== supplier.name) body.name = trimmedName;

    const nextLegalName = legalName.trim() || null;
    if (nextLegalName !== supplier.legal_name) body.legal_name = nextLegalName;

    const nextContactPerson = contactPerson.trim() || null;
    if (nextContactPerson !== supplier.contact_person) {
      body.contact_person = nextContactPerson;
    }

    const nextPhone = phone.trim() || null;
    if (nextPhone !== supplier.phone) body.phone = nextPhone;

    const nextEmail = email.trim() || null;
    if (nextEmail !== supplier.email) body.email = nextEmail;

    const nextAddress = address.trim() || null;
    if (nextAddress !== supplier.address) body.address = nextAddress;

    const nextLicense = licenseNumber.trim() || null;
    if (nextLicense !== supplier.license_number) {
      body.license_number = nextLicense;
    }

    const nextPaymentTerms = Number(paymentTerms) || 0;
    if (nextPaymentTerms !== supplier.payment_terms_days) {
      body.payment_terms_days = nextPaymentTerms;
    }

    const nextCreditLimit = creditLimit.trim() || "0";
    if (nextCreditLimit !== supplier.credit_limit) {
      body.credit_limit = nextCreditLimit;
    }

    if (isActive !== supplier.is_active) body.is_active = isActive;

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    const failure = await run(() => updateSupplier(supplier.id, body));
    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <span className="font-mono text-[11.5px] text-faint">
          {supplier.supplier_code}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("suppliers.name")}
          placeholder={t("suppliers.name")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          data-autofocus
        />
        <TextField
          label={t("suppliers.legalName")}
          placeholder={t("suppliers.legalName")}
          value={legalName}
          onChange={(event) => setLegalName(event.target.value)}
          maxLength={200}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("suppliers.contactPerson")}
          placeholder={t("suppliers.contactPerson")}
          value={contactPerson}
          onChange={(event) => setContactPerson(event.target.value)}
          maxLength={200}
        />
        <TextField
          label={t("common.phone")}
          placeholder={t("common.phone")}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          maxLength={30}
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
        <TextField
          label={t("suppliers.licenseNumber")}
          placeholder={t("suppliers.licenseNumber")}
          value={licenseNumber}
          onChange={(event) => setLicenseNumber(event.target.value)}
          maxLength={100}
        />
      </div>

      <div className="mt-4">
        <TextField
          label={t("common.address")}
          placeholder={t("common.address")}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("suppliers.paymentTerms")}
          type="text"
          inputMode="numeric"
          placeholder="0"
          value={paymentTerms}
          onChange={(event) => setPaymentTerms(event.target.value)}
        />
        <TextField
          label={t("suppliers.creditLimit")}
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          value={creditLimit}
          onChange={(event) => setCreditLimit(event.target.value)}
        />
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
        />
        {t("suppliers.active")}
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
  );
});
