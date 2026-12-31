"use client";

/**
 * The edit-medicine dialog.
 *
 * The form is populated from `GET /medicines/{medicine_id}`, not from
 * the list row: the list omits `default_purchase_price`, `tax_rule_id`
 * and the timestamps. Only the fields that actually changed are sent to
 * `PATCH /medicines/{medicine_id}`, and the medicine code is never part
 * of the payload — it is the identifier the stock ledger refers to.
 */

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextField,
} from "@/components/inventory/modal-fields";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import {
  getMedicine,
  listBrands,
  listCategories,
  listManufacturers,
  listMedicineForms,
  listUnits,
  updateMedicine,
  type Brand,
  type Category,
  type Manufacturer,
  type MedicineDetail,
  type MedicineForm,
  type MedicineUpdate,
  type Unit,
} from "@/lib/api/catalogue";

type MedicineFormHandle = {
  save: () => Promise<void>;
};

type EditMedicineModalProps = {
  medicineId: string;
  onClose: () => void;
  /** Called after the medicine is saved, so the list can reload. */
  onSaved?: () => void;
};

export function EditMedicineModal({
  medicineId,
  onClose,
  onSaved,
}: EditMedicineModalProps) {
  const { t } = useMessages();
  const editor = useRef<MedicineFormHandle>(null);

  const medicine = useResource<MedicineDetail>(
    () => getMedicine(medicineId),
    [medicineId],
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("inventory.medicines.modal.editTitle")}
      size="lg"
      showSubmit={Boolean(medicine.data)}
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("common.save")}
    >
      <ResourceState
        loading={medicine.loading}
        error={medicine.error}
        empty={!medicine.data}
        hasRows={Boolean(medicine.data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={medicine.reload}
      >
        {medicine.data ? (
          <EditMedicineForm
            key={medicine.data.id}
            ref={editor}
            medicine={medicine.data}
            onSaved={onSaved}
            onClose={onClose}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const EditMedicineForm = forwardRef<
  MedicineFormHandle,
  {
    medicine: MedicineDetail;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function EditMedicineForm({ medicine, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [name, setName] = useState(medicine.name);
  const [genericName, setGenericName] = useState(medicine.generic_name ?? "");
  const [strength, setStrength] = useState(medicine.strength ?? "");
  const [formId, setFormId] = useState(medicine.form?.id ?? "");
  const [brandId, setBrandId] = useState(medicine.brand?.id ?? "");
  const [categoryId, setCategoryId] = useState(medicine.category?.id ?? "");
  const [manufacturerId, setManufacturerId] = useState(
    medicine.manufacturer?.id ?? "",
  );
  const [baseUnitId, setBaseUnitId] = useState(medicine.base_unit?.id ?? "");
  const [saleUnitId, setSaleUnitId] = useState(medicine.sale_unit?.id ?? "");
  const [packSize, setPackSize] = useState(medicine.pack_size);
  const [purchasePrice, setPurchasePrice] = useState(
    medicine.default_purchase_price,
  );
  const [sellingPrice, setSellingPrice] = useState(
    medicine.default_selling_price,
  );
  const [mrp, setMrp] = useState(medicine.default_mrp);
  const [reorderLevel, setReorderLevel] = useState(medicine.reorder_level);
  const [requiresPrescription, setRequiresPrescription] = useState(
    medicine.requires_prescription,
  );
  const [isControlled, setIsControlled] = useState(medicine.is_controlled);
  const [isNarcotic, setIsNarcotic] = useState(medicine.is_narcotic);
  const [isActive, setIsActive] = useState(medicine.is_active);

  // Include inactive rows so a medicine that still points at a retired
  // form or unit keeps showing its current choice in the select.
  const categories = useResource<Category[]>(
    () => listCategories({ include_inactive: true }),
    [],
  );
  const brands = useResource<Brand[]>(
    () => listBrands({ include_inactive: true }),
    [],
  );
  const forms = useResource<MedicineForm[]>(
    () => listMedicineForms({ include_inactive: true }),
    [],
  );
  const manufacturers = useResource<Manufacturer[]>(
    () => listManufacturers({ include_inactive: true }),
    [],
  );
  const units = useResource<Unit[]>(
    () => listUnits({ include_inactive: true }),
    [],
  );

  const formOptions = useMemo(
    () => (forms.data ?? []).map((form) => ({ value: form.id, label: form.name })),
    [forms.data],
  );
  const categoryOptions = useMemo(
    () =>
      (categories.data ?? []).map((category) => ({
        value: category.id,
        label: category.name,
      })),
    [categories.data],
  );
  const brandOptions = useMemo(
    () => (brands.data ?? []).map((brand) => ({ value: brand.id, label: brand.name })),
    [brands.data],
  );
  const manufacturerOptions = useMemo(
    () =>
      (manufacturers.data ?? []).map((manufacturer) => ({
        value: manufacturer.id,
        label: manufacturer.name,
      })),
    [manufacturers.data],
  );
  const unitOptions = useMemo(
    () => (units.data ?? []).map((unit) => ({ value: unit.id, label: unit.name })),
    [units.data],
  );

  async function save() {
    const body: MedicineUpdate = {};

    if (name.trim() !== medicine.name) body.name = name.trim();

    const nextGeneric = genericName.trim() || null;
    if (nextGeneric !== (medicine.generic_name ?? null)) {
      body.generic_name = nextGeneric;
    }

    const nextStrength = strength.trim() || null;
    if (nextStrength !== (medicine.strength ?? null)) {
      body.strength = nextStrength;
    }

    const nextForm = formId || null;
    if (nextForm !== (medicine.form?.id ?? null)) body.form_id = nextForm;

    const nextBrand = brandId || null;
    if (nextBrand !== (medicine.brand?.id ?? null)) body.brand_id = nextBrand;

    const nextCategory = categoryId || null;
    if (nextCategory !== (medicine.category?.id ?? null)) {
      body.category_id = nextCategory;
    }

    const nextManufacturer = manufacturerId || null;
    if (nextManufacturer !== (medicine.manufacturer?.id ?? null)) {
      body.manufacturer_id = nextManufacturer;
    }

    if (baseUnitId !== (medicine.base_unit?.id ?? "")) {
      body.base_unit_id = baseUnitId;
    }

    if (saleUnitId !== (medicine.sale_unit?.id ?? "")) {
      body.sale_unit_id = saleUnitId;
    }

    if (packSize.trim() !== medicine.pack_size) {
      body.pack_size = packSize.trim();
    }

    if (requiresPrescription !== medicine.requires_prescription) {
      body.requires_prescription = requiresPrescription;
    }

    if (isControlled !== medicine.is_controlled) {
      body.is_controlled = isControlled;
    }

    if (isNarcotic !== medicine.is_narcotic) {
      body.is_narcotic = isNarcotic;
    }

    const nextPurchase = purchasePrice.trim() || "0";
    if (nextPurchase !== medicine.default_purchase_price) {
      body.default_purchase_price = nextPurchase;
    }

    const nextSelling = sellingPrice.trim() || "0";
    if (nextSelling !== medicine.default_selling_price) {
      body.default_selling_price = nextSelling;
    }

    const nextMrp = mrp.trim() || "0";
    if (nextMrp !== medicine.default_mrp) {
      body.default_mrp = nextMrp;
    }

    const nextReorder = reorderLevel.trim() || "0";
    if (nextReorder !== medicine.reorder_level) {
      body.reorder_level = nextReorder;
    }

    if (isActive !== medicine.is_active) body.is_active = isActive;

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    const failure = await run(() => updateMedicine(medicine.id, body));
    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <div>
      <p className="mb-4 text-[12px] text-muted-foreground">
        {t("inventory.medicines.modal.editSubtitle")}{" "}
        <span className="font-mono text-[11.5px] text-faint">
          {medicine.medicine_code}
        </span>
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("inventory.medicines.modal.name")}
          placeholder={t("inventory.medicines.modal.name")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          data-autofocus
        />
        <TextField
          label={t("inventory.medicines.modal.generic")}
          placeholder={t("inventory.medicines.modal.generic")}
          value={genericName}
          onChange={(event) => setGenericName(event.target.value)}
          maxLength={200}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("inventory.medicines.modal.strength")}
          placeholder={t("inventory.medicines.modal.strengthPlaceholder")}
          value={strength}
          onChange={(event) => setStrength(event.target.value)}
          maxLength={64}
        />
        <SelectField
          label={t("inventory.medicines.modal.form")}
          placeholder={t("inventory.medicines.modal.form")}
          value={formId}
          onChange={(event) => setFormId(event.target.value)}
          options={formOptions}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("inventory.medicines.modal.category")}
          placeholder={t("inventory.medicines.modal.category")}
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          options={categoryOptions}
        />
        <SelectField
          label={t("inventory.medicines.modal.brand")}
          placeholder={t("inventory.medicines.modal.brand")}
          value={brandId}
          onChange={(event) => setBrandId(event.target.value)}
          options={brandOptions}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("inventory.medicines.modal.manufacturer")}
          placeholder={t("inventory.medicines.modal.manufacturer")}
          value={manufacturerId}
          onChange={(event) => setManufacturerId(event.target.value)}
          options={manufacturerOptions}
        />
        <TextField
          label={t("inventory.medicines.modal.packSize")}
          placeholder="1"
          value={packSize}
          onChange={(event) => setPackSize(event.target.value)}
          maxLength={32}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("inventory.medicines.modal.baseUnit")}
          placeholder={t("inventory.medicines.modal.baseUnit")}
          value={baseUnitId}
          onChange={(event) => setBaseUnitId(event.target.value)}
          options={unitOptions}
        />
        <SelectField
          label={t("inventory.medicines.modal.saleUnit")}
          placeholder={t("inventory.medicines.modal.saleUnit")}
          value={saleUnitId}
          onChange={(event) => setSaleUnitId(event.target.value)}
          options={unitOptions}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <TextField
          label={t("inventory.medicines.modal.purchasePrice")}
          type="number"
          step="0.01"
          placeholder="0.00"
          value={purchasePrice}
          onChange={(event) => setPurchasePrice(event.target.value)}
        />
        <TextField
          label={t("inventory.medicines.modal.sellingPrice")}
          type="number"
          step="0.01"
          placeholder="0.00"
          value={sellingPrice}
          onChange={(event) => setSellingPrice(event.target.value)}
        />
        <TextField
          label={t("inventory.medicines.modal.mrp")}
          type="number"
          step="0.01"
          placeholder="0.00"
          value={mrp}
          onChange={(event) => setMrp(event.target.value)}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("inventory.medicines.modal.reorderLevel")}
          type="number"
          min="0"
          step="1"
          placeholder="0"
          value={reorderLevel}
          onChange={(event) => setReorderLevel(event.target.value)}
        />
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={requiresPrescription}
            onChange={(event) =>
              setRequiresPrescription(event.target.checked)
            }
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.medicines.modal.requiresPrescription")}
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={isControlled}
            onChange={(event) => setIsControlled(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.medicines.modal.isControlled")}
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={isNarcotic}
            onChange={(event) => setIsNarcotic(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.medicines.modal.isNarcotic")}
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
          />
          {t("inventory.medicines.modal.active")}
        </label>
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
