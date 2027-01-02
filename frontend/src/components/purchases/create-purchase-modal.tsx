"use client";

/**
 * The create-purchase dialog.
 *
 * A purchase starts as a **draft**. The client never sends a total,
 * paid amount or payment status — the server computes all three from the
 * lines when the purchase is posted.
 *
 * The `Idempotency-Key` is minted once per form attempt. A retry of the
 * same attempt reuses it, so a request that succeeded but timed out on
 * the way back cannot create a second purchase; closing and reopening
 * the dialog mints a fresh key.
 */

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Plus, Trash2 } from "lucide-react";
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
  createPurchase,
  listPurchaseOrders,
  listSuppliers,
  newIdempotencyKey,
  type PurchaseLineCreate,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api/purchasing";
import {
  listMedicines,
  listUnits,
  type Medicine,
  type Unit,
} from "@/lib/api/catalogue";

type CreatePurchaseModalProps = {
  open: boolean;
  onClose: () => void;
  /** Called with the created purchase id so the list can reload and open it. */
  onSaved?: (purchaseId: string) => void;
};

type DraftLine = {
  medicine_id: string;
  quantity: string;
  unit_price: string;
  unit_id: string;
  batch_number: string;
  expiry_date: string;
};

function emptyLine(unitId: string): DraftLine {
  return {
    medicine_id: "",
    quantity: "1",
    unit_price: "0",
    unit_id: unitId,
    batch_number: "",
    expiry_date: "",
  };
}

type PurchaseFormHandle = {
  save: () => Promise<void>;
};

export function CreatePurchaseModal({
  open,
  onClose,
  onSaved,
}: CreatePurchaseModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);
  const editor = useRef<PurchaseFormHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("purchases.modal.title")}
      size="lg"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("purchases.modal.save")}
    >
      <PurchaseForm
        key={key}
        ref={editor}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const PurchaseForm = forwardRef<
  PurchaseFormHandle,
  {
    onSaved?: (purchaseId: string) => void;
    onClose: () => void;
  }
>(function PurchaseForm({ onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, runForResult } = useAction();
  // Minted once per mounted form attempt so a retry is exactly-once.
  const [idempotencyKey] = useState(() => newIdempotencyKey());

  const suppliers = useResource<Supplier[]>(
    () => listSuppliers({ is_active: true, page_size: 100 }),
    [],
  );
  const medicines = useResource<Medicine[]>(
    () => listMedicines({ is_active: true, page_size: 100 }),
    [],
  );
  const units = useResource<Unit[]>(() => listUnits(), []);
  const purchaseOrders = useResource<PurchaseOrder[]>(
    () => listPurchaseOrders({ status: "approved", page_size: 100 }),
    [],
  );

  const [supplierId, setSupplierId] = useState("");
  const [purchaseOrderId, setPurchaseOrderId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [notes, setNotes] = useState("");
  const [editedLines, setEditedLines] = useState<DraftLine[] | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const baseUnitId = useMemo(() => {
    const list = units.data ?? [];
    return list.find((unit) => unit.base_unit)?.id ?? list[0]?.id ?? "";
  }, [units.data]);

  const lines = useMemo(
    () => editedLines ?? (baseUnitId ? [emptyLine(baseUnitId)] : []),
    [editedLines, baseUnitId],
  );

  const medicineOptions = (medicines.data ?? []).map((medicine) => ({
    value: medicine.id,
    label: `${medicine.name}${
      medicine.strength ? ` — ${medicine.strength}` : ""
    }`,
  }));

  const unitOptions = (units.data ?? []).map((unit) => ({
    value: unit.id,
    label: unit.name,
  }));

  const purchaseOrderOptions = (purchaseOrders.data ?? [])
    .filter((order) => !supplierId || order.supplier_id === supplierId)
    .map((order) => ({
      value: order.id,
      label: `${order.po_number} — ${order.supplier_name}`,
    }));

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setEditedLines(
      lines.map((line, position) =>
        position === index ? { ...line, ...patch } : line,
      ),
    );
  }

  function pickMedicine(index: number, medicineId: string) {
    const medicine = (medicines.data ?? []).find(
      (item) => item.id === medicineId,
    );
    updateLine(index, {
      medicine_id: medicineId,
      unit_price: medicine?.default_selling_price ?? "0",
    });
  }

  function addLine() {
    setEditedLines([...lines, emptyLine(baseUnitId)]);
  }

  function removeLine(index: number) {
    setEditedLines(
      lines.length === 1
        ? lines
        : lines.filter((_, position) => position !== index),
    );
  }

  async function save() {
    setValidationError(null);

    if (!supplierId) {
      setValidationError(t("purchases.modal.validation.supplier"));
      return;
    }

    if (lines.length === 0 || lines.some((line) => !line.medicine_id)) {
      setValidationError(t("purchases.modal.validation.lines"));
      return;
    }

    const items: PurchaseLineCreate[] = lines.map((line) => ({
      medicine_id: line.medicine_id,
      quantity: line.quantity || "0",
      unit_price: line.unit_price || "0",
      unit_id: line.unit_id || null,
      batch_number: line.batch_number.trim() || null,
      expiry_date: line.expiry_date || null,
    }));

    const result = await runForResult(() =>
      createPurchase(
        {
          supplier_id: supplierId,
          purchase_order_id: purchaseOrderId || null,
          purchase_date: purchaseDate || null,
          notes: notes.trim() || null,
          items,
        },
        idempotencyKey,
      ),
    );
    if (!result) return;

    onSaved?.(result.data.id);
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t("purchases.modal.supplier")}
          placeholder={t("purchases.modal.supplier")}
          value={supplierId}
          onChange={(event) => {
            setSupplierId(event.target.value);
            setPurchaseOrderId("");
          }}
          options={(suppliers.data ?? []).map((supplier) => ({
            value: supplier.id,
            label: supplier.name,
          }))}
        />
        <SelectField
          label={t("purchases.modal.purchaseOrder")}
          placeholder={t("purchases.modal.purchaseOrder")}
          value={purchaseOrderId}
          onChange={(event) => {
            const value = event.target.value;
            setPurchaseOrderId(value);
            const order = (purchaseOrders.data ?? []).find(
              (item) => item.id === value,
            );
            if (order) setSupplierId(order.supplier_id);
          }}
          options={purchaseOrderOptions}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("purchases.modal.purchaseDate")}
          type="date"
          value={purchaseDate}
          onChange={(event) => setPurchaseDate(event.target.value)}
        />
      </div>

      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <div
            key={index}
            className="rounded-md border border-line-soft bg-surface-soft p-3"
          >
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <SelectField
                  label={t("purchaseOrders.modal.medicine")}
                  placeholder={t("purchaseOrders.modal.medicine")}
                  value={line.medicine_id}
                  onChange={(event) =>
                    pickMedicine(index, event.target.value)
                  }
                  options={medicineOptions}
                />
              </div>
              <div className="sm:col-span-2">
                <TextField
                  label={t("purchaseOrders.modal.quantity")}
                  type="number"
                  step="1"
                  min="0"
                  value={line.quantity}
                  onChange={(event) =>
                    updateLine(index, { quantity: event.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <TextField
                  label={t("purchaseOrders.modal.unitPrice")}
                  type="text"
                  inputMode="decimal"
                  value={line.unit_price}
                  onChange={(event) =>
                    updateLine(index, { unit_price: event.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <SelectField
                  label={t("purchaseOrders.modal.unit")}
                  placeholder={t("purchaseOrders.modal.unit")}
                  value={line.unit_id}
                  onChange={(event) =>
                    updateLine(index, { unit_id: event.target.value })
                  }
                  options={unitOptions}
                />
              </div>
              <div className="flex items-end sm:col-span-1">
                <button
                  type="button"
                  aria-label={t("purchases.modal.removeLine")}
                  onClick={() => removeLine(index)}
                  className="grid size-10 place-items-center rounded-md border border-line bg-panel text-faint transition-colors hover:border-line-strong hover:text-negative"
                >
                  <Trash2 className="size-4" strokeWidth={1.9} />
                </button>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <TextField
                  label={t("goodsReceipts.batchNumber")}
                  placeholder={t("purchases.modal.batchPlaceholder")}
                  value={line.batch_number}
                  onChange={(event) =>
                    updateLine(index, { batch_number: event.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-4">
                <TextField
                  label={t("goodsReceipts.expiryDate")}
                  type="date"
                  value={line.expiry_date}
                  onChange={(event) =>
                    updateLine(index, { expiry_date: event.target.value })
                  }
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addLine}
        className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-strong transition-opacity hover:opacity-80"
      >
        <Plus className="size-3.5" strokeWidth={2.2} />
        {t("purchases.modal.addLine")}
      </button>

      <div className="mt-4">
        <TextAreaField
          label={t("common.notes")}
          placeholder={t("common.notes")}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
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
    </>
  );
});
