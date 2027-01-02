"use client";

/**
 * One purchase, in full — `GET /purchases/{id}`.
 *
 * A purchase carries **two independent status axes** (F-45): the payment
 * status and the goods-receipt status. Both are shown separately, never
 * collapsed into one badge.
 *
 * A draft can be edited through `PATCH /purchases/{id}` and posted
 * through `POST /purchases/{id}/post`. Posting freezes the server's
 * totals and applies any payments recorded in the same request; the
 * dialog reloads the purchase and the list after either change.
 */

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
  getPurchase,
  postPurchase,
  updatePurchase,
  type PurchaseDetail,
  type PurchaseLineCreate,
  type PurchasePaymentCreate,
} from "@/lib/api/purchasing";
import {
  listMedicines,
  listUnits,
  type Medicine,
  type Unit,
} from "@/lib/api/catalogue";
import { listPaymentMethods, type PaymentMethod } from "@/lib/api/sales";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQuantity,
} from "@/lib/format";
import {
  goodsReceiptStatusTones,
  paymentStatusTones,
  purchaseTones,
} from "@/components/purchases/status-tone";

type PurchaseDetailModalProps = {
  purchaseId: string;
  canManage: boolean;
  onClose: () => void;
  /** Called after an edit or post so the list can reload. */
  onChanged?: () => void;
};

type EditHandle = { save: () => Promise<void> };
type PostHandle = { save: () => Promise<void> };

export function PurchaseDetailModal({
  purchaseId,
  canManage,
  onClose,
  onChanged,
}: PurchaseDetailModalProps) {
  const { t, locale } = useMessages();
  const purchase = useDetail<PurchaseDetail>(
    () => getPurchase(purchaseId),
    [purchaseId],
  );
  const editEditor = useRef<EditHandle>(null);
  const postEditor = useRef<PostHandle>(null);

  const [mode, setMode] = useState<"view" | "edit" | "post">("view");
  const data = purchase.data;

  function handleClose() {
    if (mode !== "view") {
      setMode("view");
      return;
    }
    onClose();
  }

  const title =
    mode === "edit"
      ? t("purchases.modal.editTitle")
      : mode === "post"
        ? t("purchases.modal.postTitle")
        : t("purchases.detail.title");

  const submitLabel =
    mode === "edit" ? t("purchases.modal.save") : t("purchases.modal.post");

  return (
    <Modal
      open
      onClose={handleClose}
      title={title}
      size="lg"
      showSubmit={mode !== "view" && Boolean(data)}
      onSubmit={() => {
        if (mode === "edit") void editEditor.current?.save();
        if (mode === "post") void postEditor.current?.save();
        return false;
      }}
      submitLabel={submitLabel}
      cancelLabel={mode === "view" ? t("common.close") : t("common.cancel")}
    >
      <ResourceState
        loading={purchase.loading}
        error={purchase.error}
        empty={!purchase.loading && !purchase.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={purchase.reload}
      >
        {data ? (
          mode === "edit" ? (
            <PurchaseEditForm
              key={`${data.id}-edit`}
              ref={editEditor}
              purchase={data}
              onSaved={() => {
                setMode("view");
                purchase.reload();
                onChanged?.();
              }}
            />
          ) : mode === "post" ? (
            <PurchasePostForm
              key={`${data.id}-post`}
              ref={postEditor}
              purchase={data}
              onPosted={() => {
                setMode("view");
                purchase.reload();
                onChanged?.();
              }}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] text-faint">
                  {data.purchase_number}
                </span>
                <StatusBadge tone={purchaseTones[data.status] ?? "neutral"}>
                  {t(`purchases.status.${data.status}`) || data.status}
                </StatusBadge>
                <StatusBadge
                  tone={paymentStatusTones[data.payment_status] ?? "neutral"}
                >
                  {t(`purchases.paymentStatus.${data.payment_status}`) ||
                    data.payment_status}
                </StatusBadge>
                <StatusBadge
                  tone={
                    goodsReceiptStatusTones[data.goods_receipt_status] ??
                    "neutral"
                  }
                >
                  {t(
                    `purchases.goodsReceiptStatus.${data.goods_receipt_status}`,
                  ) || data.goods_receipt_status}
                </StatusBadge>
              </div>

              {data.status === "draft" && canManage ? (
                <div className="flex flex-wrap items-center gap-2">
                  <ActionButton
                    variant="outline"
                    size="sm"
                    onClick={() => setMode("edit")}
                  >
                    <Pencil className="size-3.5" strokeWidth={1.9} />
                    {t("common.edit")}
                  </ActionButton>
                  <ActionButton
                    variant="soft"
                    size="sm"
                    onClick={() => setMode("post")}
                  >
                    {t("purchases.modal.post")}
                  </ActionButton>
                </div>
              ) : null}

              <DetailCard title={t("purchases.detail.summary")}>
                <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                  <InfoField
                    label={t("purchases.supplier")}
                    value={data.supplier_name}
                  />
                  <InfoField
                    label={t("purchases.purchaseDate")}
                    value={formatDate(data.purchase_date, locale)}
                  />
                  <InfoField
                    label={t("purchases.itemCount")}
                    value={formatQuantity(data.item_count, locale)}
                  />
                  <InfoField
                    label={t("common.createdAt")}
                    value={formatDateTime(data.created_at, locale)}
                  />
                  <InfoField
                    label={t("purchases.detail.postedAt")}
                    value={
                      data.posted_at
                        ? formatDateTime(data.posted_at, locale)
                        : "—"
                    }
                  />
                  <InfoField
                    label={t("purchases.paymentStatus")}
                    value={t(
                      `purchases.paymentStatus.${data.payment_status}`,
                    )}
                  />
                  <InfoField
                    label={t("purchases.goodsReceiptStatus")}
                    value={t(
                      `purchases.goodsReceiptStatus.${data.goods_receipt_status}`,
                    )}
                  />
                </dl>

                {data.notes ? (
                  <p className="mt-4 text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                    {data.notes}
                  </p>
                ) : null}
              </DetailCard>

              <DetailCard title={t("purchases.detail.lines")}>
                <ul className="divide-y divide-line-soft">
                  {data.items.map((item) => (
                    <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-semibold text-strong">
                            {item.medicine_name}
                          </p>
                          {item.batch_number || item.expiry_date ? (
                            <p className="mt-0.5 text-[12px] text-faint">
                              {item.batch_number
                                ? `${t("goodsReceipts.batchNumber")}: ${item.batch_number}`
                                : null}
                              {item.batch_number && item.expiry_date
                                ? " · "
                                : null}
                              {item.expiry_date
                                ? `${t("goodsReceipts.expiryDate")}: ${formatDate(
                                    item.expiry_date,
                                    locale,
                                  )}`
                                : null}
                            </p>
                          ) : null}
                          {item.notes ? (
                            <p className="mt-0.5 text-[12px] whitespace-pre-wrap text-faint">
                              {item.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-5">
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("common.quantity")}
                            </p>
                            <p className="text-[13px] font-semibold text-strong tabular-nums">
                              {formatQuantity(item.quantity, locale)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11.5px] text-faint">
                              {t("purchases.detail.received")}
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
                    label={t("common.discount")}
                    value={formatCurrency(data.discount_total, locale)}
                  />
                  <SummaryRow
                    label={t("common.tax")}
                    value={formatCurrency(data.tax_total, locale)}
                  />
                  <SummaryRow
                    label={t("purchases.total")}
                    value={formatCurrency(data.total_amount, locale)}
                    emphasis
                  />
                  <SummaryRow
                    label={t("purchases.paid")}
                    value={formatCurrency(data.paid_amount, locale)}
                  />
                  <SummaryRow
                    label={t("purchases.balanceDue")}
                    value={formatCurrency(data.balance_due, locale)}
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
  batch_number: string;
  expiry_date: string;
  notes: string;
};

function emptyLine(unitId: string): DraftLine {
  return {
    medicine_id: "",
    quantity: "1",
    unit_price: "0",
    unit_id: unitId,
    batch_number: "",
    expiry_date: "",
    notes: "",
  };
}

const PurchaseEditForm = forwardRef<
  EditHandle,
  {
    purchase: PurchaseDetail;
    onSaved: () => void;
  }
>(function PurchaseEditForm({ purchase, onSaved }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const medicines = useResource<Medicine[]>(
    () => listMedicines({ is_active: true, page_size: 100 }),
    [],
  );
  const units = useResource<Unit[]>(() => listUnits(), []);

  const [purchaseDate, setPurchaseDate] = useState(purchase.purchase_date);
  const [notes, setNotes] = useState(purchase.notes ?? "");
  const [lines, setLines] = useState<DraftLine[]>(() =>
    purchase.items.length > 0
      ? purchase.items.map((item) => ({
          medicine_id: item.medicine_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          unit_id: item.unit_id ?? "",
          batch_number: item.batch_number ?? "",
          expiry_date: item.expiry_date ?? "",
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
    for (const item of purchase.items) {
      if (!map.has(item.medicine_id)) {
        map.set(item.medicine_id, item.medicine_name);
      }
    }
    return Array.from(map, ([value, label]) => ({ value, label }));
  }, [medicines.data, purchase.items]);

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
      notes: line.notes.trim() || null,
    }));

    const failure = await run(() =>
      updatePurchase(purchase.id, {
        purchase_date: purchaseDate || null,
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
          label={t("purchases.modal.supplier")}
          value={purchase.supplier_name}
          disabled
        />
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
    </div>
  );
});

type PaymentDraft = {
  payment_method_id: string;
  amount: string;
  reference_number: string;
};

const PurchasePostForm = forwardRef<
  PostHandle,
  {
    purchase: PurchaseDetail;
    onPosted: () => void;
  }
>(function PurchasePostForm({ purchase, onPosted }, ref) {
  const { t, locale } = useMessages();
  const { busy, error, runForResult } = useAction();
  const methods = useResource<PaymentMethod[]>(
    () => listPaymentMethods(),
    [],
  );

  const [payments, setPayments] = useState<PaymentDraft[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeMethods = (methods.data ?? []).filter((method) => method.is_active);
  const methodOptions = activeMethods.map((method) => ({
    value: method.id,
    label: method.name,
  }));

  function addPayment() {
    setPayments((current) => [
      ...current,
      {
        payment_method_id: "",
        amount: purchase.balance_due,
        reference_number: "",
      },
    ]);
  }

  function updatePayment(index: number, patch: Partial<PaymentDraft>) {
    setPayments((current) =>
      current.map((payment, position) =>
        position === index ? { ...payment, ...patch } : payment,
      ),
    );
  }

  function removePayment(index: number) {
    setPayments((current) =>
      current.filter((_, position) => position !== index),
    );
  }

  async function save() {
    setValidationError(null);

    for (const payment of payments) {
      if (!payment.payment_method_id) {
        setValidationError(t("purchases.modal.validation.paymentMethod"));
        return;
      }
      if (!(Number(payment.amount) > 0)) {
        setValidationError(t("purchases.modal.validation.paymentAmount"));
        return;
      }
    }

    const payload: PurchasePaymentCreate[] = payments.map((payment) => ({
      payment_method_id: payment.payment_method_id,
      amount: payment.amount,
      reference_number: payment.reference_number.trim() || null,
    }));

    const result = await runForResult(() =>
      postPurchase(purchase.id, { payments: payload }),
    );
    if (!result) return;

    onPosted();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        {t("purchases.modal.postConfirm")}
      </p>

      <dl className="mt-4 space-y-2.5 rounded-lg border border-line bg-surface-soft p-3">
        <SummaryRow
          label={t("purchases.total")}
          value={formatCurrency(purchase.total_amount, locale)}
        />
        <SummaryRow
          label={t("purchases.balanceDue")}
          value={formatCurrency(purchase.balance_due, locale)}
          emphasis
        />
      </dl>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[13px] font-semibold text-strong">
            {t("purchases.modal.payments")}
          </h3>
          <ActionButton
            variant="outline"
            size="sm"
            onClick={addPayment}
            disabled={methods.loading || activeMethods.length === 0}
          >
            <Plus className="size-3.5" strokeWidth={2.2} />
            {t("purchases.modal.addPayment")}
          </ActionButton>
        </div>

        {methods.loading ? (
          <p className="mt-2 text-[12px] text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : null}

        {methods.error ? (
          <div className="mt-2 flex items-center gap-2">
            <p className="text-[12px] text-negative" role="alert">
              {t("purchases.modal.paymentMethodsError")}
            </p>
            <ActionButton
              variant="outline"
              size="sm"
              onClick={methods.reload}
            >
              {t("common.retry")}
            </ActionButton>
          </div>
        ) : null}

        {!methods.loading && !methods.error && activeMethods.length === 0 ? (
          <p className="mt-2 text-[12px] text-muted-foreground">
            {t("purchases.modal.noPaymentMethods")}
          </p>
        ) : null}

        {payments.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-muted-foreground">
            {t("purchases.modal.noPayments")}
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {payments.map((payment, index) => (
              <div
                key={index}
                className="rounded-md border border-line-soft bg-surface-soft p-3"
              >
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <SelectField
                      label={t("purchases.modal.paymentMethod")}
                      placeholder={t("purchases.modal.paymentMethod")}
                      value={payment.payment_method_id}
                      onChange={(event) =>
                        updatePayment(index, {
                          payment_method_id: event.target.value,
                        })
                      }
                      options={methodOptions}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <TextField
                      label={t("purchases.modal.paymentAmount")}
                      type="text"
                      inputMode="decimal"
                      value={payment.amount}
                      onChange={(event) =>
                        updatePayment(index, { amount: event.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <TextField
                      label={t("purchases.modal.paymentReference")}
                      value={payment.reference_number}
                      onChange={(event) =>
                        updatePayment(index, {
                          reference_number: event.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="flex items-end sm:col-span-1">
                    <button
                      type="button"
                      aria-label={t("purchases.modal.removePayment")}
                      onClick={() => removePayment(index)}
                      className="grid size-10 place-items-center rounded-md border border-line bg-panel text-faint transition-colors hover:border-line-strong hover:text-negative"
                    >
                      <Trash2 className="size-4" strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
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
