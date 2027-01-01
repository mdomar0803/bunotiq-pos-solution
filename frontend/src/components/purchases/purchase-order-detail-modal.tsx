"use client";

/**
 * One purchase order, in full — `GET /purchase-orders/{id}`.
 *
 * The modal fetches the record when it opens instead of reading the list
 * row, because the row is a summary. A draft can be edited here through
 * `PATCH /purchase-orders/{id}`; the lines are replaced as a set, which
 * is what the server's update contract defines.
 *
 * Submit, approve and cancel are the same lifecycle actions the list
 * offers. Their availability mirrors the server's status guards and the
 * permissions the routes require.
 */

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail, useResource } from "@/hooks/use-resource";
import {
  approvePurchaseOrder,
  cancelPurchaseOrder,
  getPurchaseOrder,
  submitPurchaseOrder,
  updatePurchaseOrder,
  type PurchaseOrderDetail,
  type PurchaseOrderLineCreate,
} from "@/lib/api/purchasing";
import {
  listMedicines,
  listUnits,
  type Medicine,
  type Unit,
} from "@/lib/api/catalogue";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import { purchaseOrderTones } from "@/components/purchases/status-tone";

type PurchaseOrderDetailModalProps = {
  orderId: string;
  canEdit: boolean;
  canApprove: boolean;
  onClose: () => void;
  /** Called after a lifecycle action or edit so the list can reload. */
  onChanged?: () => void;
};

type OrderEditHandle = {
  save: () => Promise<void>;
};

export function PurchaseOrderDetailModal({
  orderId,
  canEdit,
  canApprove,
  onClose,
  onChanged,
}: PurchaseOrderDetailModalProps) {
  const { t, locale } = useMessages();
  const order = useDetail<PurchaseOrderDetail>(
    () => getPurchaseOrder(orderId),
    [orderId],
  );
  const action = useAction();
  const editor = useRef<OrderEditHandle>(null);

  const [mode, setMode] = useState<"view" | "edit">("view");
  const data = order.data;

  async function runLifecycle(call: () => Promise<unknown>) {
    const failure = await action.run(call);
    if (failure) return;
    onChanged?.();
    order.reload();
  }

  function handleClose() {
    if (mode === "edit") {
      setMode("view");
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      onClose={handleClose}
      title={
        mode === "edit"
          ? t("purchaseOrders.modal.editTitle")
          : t("purchaseOrders.detail.title")
      }
      size="lg"
      showSubmit={mode === "edit" && Boolean(data)}
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("purchaseOrders.modal.save")}
      cancelLabel={mode === "edit" ? t("common.cancel") : t("common.close")}
    >
      <ResourceState
        loading={order.loading}
        error={order.error}
        empty={!order.loading && !order.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={order.reload}
      >
        {data ? (
          mode === "edit" ? (
            <OrderEditForm
              key={`${data.id}-edit`}
              ref={editor}
              order={data}
              onSaved={() => {
                setMode("view");
                order.reload();
                onChanged?.();
              }}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] text-faint">
                  {data.po_number}
                </span>
                <StatusBadge tone={purchaseOrderTones[data.status] ?? "neutral"}>
                  {t(`purchaseOrders.status.${data.status}`) || data.status}
                </StatusBadge>
              </div>

              {action.error ? (
                <p
                  className="rounded-md border border-negative/25 bg-negative/[0.04] px-3 py-2 text-[12.5px] text-negative"
                  role="alert"
                >
                  {action.error.message}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {data.status === "draft" && canEdit ? (
                  <ActionButton
                    variant="outline"
                    size="sm"
                    disabled={action.busy}
                    onClick={() => setMode("edit")}
                  >
                    <Pencil className="size-3.5" strokeWidth={1.9} />
                    {t("common.edit")}
                  </ActionButton>
                ) : null}

                {data.status === "draft" && canEdit ? (
                  <ActionButton
                    variant="soft"
                    size="sm"
                    disabled={action.busy}
                    onClick={() =>
                      void runLifecycle(() => submitPurchaseOrder(data.id))
                    }
                  >
                    <Send className="size-3.5" strokeWidth={2.1} />
                    {t("purchaseOrders.submit")}
                  </ActionButton>
                ) : null}

                {data.status === "pending_approval" && canApprove ? (
                  <ActionButton
                    variant="primary"
                    size="sm"
                    disabled={action.busy}
                    onClick={() =>
                      void runLifecycle(() => approvePurchaseOrder(data.id))
                    }
                  >
                    <Check className="size-3.5" strokeWidth={2.2} />
                    {t("purchaseOrders.approve")}
                  </ActionButton>
                ) : null}

                {(data.status === "draft" ||
                  data.status === "pending_approval" ||
                  data.status === "approved") &&
                canApprove ? (
                  <ActionButton
                    variant="outline"
                    size="sm"
                    disabled={action.busy}
                    onClick={() =>
                      void runLifecycle(() => cancelPurchaseOrder(data.id))
                    }
                  >
                    <X className="size-3.5" strokeWidth={2.1} />
                    {t("purchaseOrders.cancel")}
                  </ActionButton>
                ) : null}
              </div>

              <DetailCard title={t("purchaseOrders.detail.summary")}>
                <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                  <InfoField
                    label={t("purchaseOrders.supplier")}
                    value={data.supplier_name}
                  />
                  <InfoField
                    label={t("purchaseOrders.expectedDelivery")}
                    value={
                      data.expected_delivery_date
                        ? formatDate(data.expected_delivery_date, locale)
                        : "—"
                    }
                  />
                  <InfoField
                    label={t("purchaseOrders.itemCount")}
                    value={formatQuantity(data.item_count, locale)}
                  />
                  <InfoField
                    label={t("common.createdAt")}
                    value={formatDateTime(data.created_at, locale)}
                  />
                  <InfoField
                    label={t("purchaseOrders.approvedAt")}
                    value={
                      data.approved_at
                        ? formatDateTime(data.approved_at, locale)
                        : "—"
                    }
                  />
                </dl>

                {data.notes ? (
                  <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                    {data.notes}
                  </p>
                ) : null}
              </DetailCard>

              <DetailCard title={t("purchaseOrders.detail.lines")}>
                <ul className="divide-y divide-line-soft">
                  {data.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-strong">
                          {item.medicine_name}
                        </p>
                        {item.notes ? (
                          <p className="mt-0.5 text-[12px] text-faint">
                            {item.notes}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-5">
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("purchaseOrders.modal.quantity")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.quantity, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("purchaseOrders.detail.received")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.received_quantity, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.unitPrice")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatCurrency(item.unit_price, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.tax")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatCurrency(item.tax_amount, locale)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("common.lineTotal")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatCurrency(item.line_total, locale)}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 space-y-2.5 border-t border-line-soft pt-4">
                  <SummaryRow
                    label={t("common.subtotal")}
                    value={formatCurrency(data.subtotal, locale)}
                  />
                  <SummaryRow
                    label={t("common.tax")}
                    value={formatCurrency(data.tax_total, locale)}
                  />
                  <SummaryRow
                    label={t("purchaseOrders.total")}
                    value={formatCurrency(data.total_amount, locale)}
                    emphasis
                  />
                </dl>
              </DetailCard>
            </div>
          )
        ) : null}
      </ResourceState>
    </Modal>
  );
}

type DraftLine = {
  medicine_id: string;
  quantity: string;
  unit_price: string;
  unit_id: string;
  notes: string;
};

function emptyLine(unitId: string): DraftLine {
  return {
    medicine_id: "",
    quantity: "1",
    unit_price: "0",
    unit_id: unitId,
    notes: "",
  };
}

const OrderEditForm = forwardRef<
  OrderEditHandle,
  {
    order: PurchaseOrderDetail;
    onSaved: () => void;
  }
>(function OrderEditForm({ order, onSaved }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const medicines = useResource<Medicine[]>(
    () => listMedicines({ is_active: true, page_size: 100 }),
    [],
  );
  const units = useResource<Unit[]>(() => listUnits(), []);

  const [expectedDelivery, setExpectedDelivery] = useState(
    order.expected_delivery_date ?? "",
  );
  const [notes, setNotes] = useState(order.notes ?? "");
  const [lines, setLines] = useState<DraftLine[]>(() =>
    order.items.length > 0
      ? order.items.map((item) => ({
          medicine_id: item.medicine_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          unit_id: item.unit_id ?? "",
          notes: item.notes ?? "",
        }))
      : [emptyLine("")],
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const baseUnitId = useMemo(() => {
    const list = units.data ?? [];
    return list.find((unit) => unit.base_unit)?.id ?? list[0]?.id ?? "";
  }, [units.data]);

  const medicineOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const medicine of medicines.data ?? []) {
      map.set(
        medicine.id,
        `${medicine.name}${
          medicine.strength ? ` — ${medicine.strength}` : ""
        }`,
      );
    }
    for (const item of order.items) {
      if (!map.has(item.medicine_id)) {
        map.set(item.medicine_id, item.medicine_name);
      }
    }
    return Array.from(map, ([value, label]) => ({ value, label }));
  }, [medicines.data, order.items]);

  const unitOptions = useMemo(
    () =>
      (units.data ?? []).map((unit) => ({
        value: unit.id,
        label: unit.name,
      })),
    [units.data],
  );

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line, position) =>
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
    setLines((current) => [...current, emptyLine(baseUnitId)]);
  }

  function removeLine(index: number) {
    setLines((current) =>
      current.length === 1
        ? current
        : current.filter((_, position) => position !== index),
    );
  }

  async function save() {
    setValidationError(null);

    if (lines.length === 0 || lines.some((line) => !line.medicine_id)) {
      setValidationError(t("purchaseOrders.modal.validation.lines"));
      return;
    }

    const items: PurchaseOrderLineCreate[] = lines.map((line) => ({
      medicine_id: line.medicine_id,
      quantity: line.quantity || "0",
      unit_price: line.unit_price || "0",
      unit_id: line.unit_id || null,
      notes: line.notes.trim() || null,
    }));

    const failure = await run(() =>
      updatePurchaseOrder(order.id, {
        expected_delivery_date: expectedDelivery || null,
        notes: notes.trim(),
        items,
      }),
    );
    if (failure) return;

    onSaved();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("purchaseOrders.modal.supplier")}
          value={order.supplier_name}
          disabled
        />
        <TextField
          label={t("purchaseOrders.modal.expectedDelivery")}
          type="date"
          value={expectedDelivery}
          onChange={(event) => setExpectedDelivery(event.target.value)}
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
                  aria-label={t("purchaseOrders.modal.removeLine")}
                  onClick={() => removeLine(index)}
                  className="grid size-10 place-items-center rounded-md border border-line bg-panel text-faint transition-colors hover:border-line-strong hover:text-negative"
                >
                  <Trash2 className="size-4" strokeWidth={1.9} />
                </button>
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
        {t("purchaseOrders.modal.addLine")}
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
    </div>
  );
});
