"use client";

/**
 * The sale-return dialog — `POST /sales/{id}/returns`.
 *
 * A return is priced from the **original sale lines** — the unit
 * price, the discount share and the tax share are the sale's own
 * snapshots, never today's price (ACC-7). The dialog therefore offers
 * no price field at all: the only figures sent are the *intent* —
 * which lines, how many, what happens to the goods, and how much is
 * refunded.
 *
 * **Restock is approved per item.** A stock movement is written only
 * for a restockable item, so a quarantined or disposed-of item changes
 * the money but not the stock.
 *
 * **The `Idempotency-Key` is minted once per mounted form** and reused
 * on every retry, so a double-tap on the save button cannot write a
 * second return.
 *
 * When no sale was given, the dialog first asks which sale is being
 * returned — only a `posted` or `partially_returned` sale can take a
 * return, so those are the only two lists offered.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import { SummaryRow } from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import { newIdempotencyKey } from "@/lib/api/purchasing";
import {
  createSaleReturn,
  getSale,
  listPaymentMethods,
  listSales,
  type PaymentMethod,
  type Sale,
  type SaleItem,
  type SaleListItem,
  type SaleReturnCreateRequest,
  type SaleReturnItemInput,
  type SaleReturnSummary,
} from "@/lib/api/sales";
import {
  SALE_RETURN_DISPOSITIONS,
  SALE_RETURN_REASONS,
} from "@/components/sales/sale-status";
import { purchaseReturnTones } from "@/components/purchases/status-tone";
import { formatCurrency, formatQuantity } from "@/lib/format";

type CreateSaleReturnModalProps = {
  /**
   * The sale to return against, or `null` when the caller does not
   * know it yet — the dialog then asks for one first.
   */
  saleId: string | null;
  onClose: () => void;
  /** Called after the server confirms the return, so lists can reload. */
  onSaved: () => void;
};

export function CreateSaleReturnModal({
  saleId,
  onClose,
  onSaved,
}: CreateSaleReturnModalProps) {
  const { t } = useMessages();
  const [pickedId, setPickedId] = useState<string | null>(saleId);
  const [result, setResult] = useState<SaleReturnSummary | null>(null);
  const editor = useRef<ReturnEditorHandle>(null);

  // The server has confirmed the return. Its own figures are shown —
  // the totals and the refund are the server's, never a copy of what
  // the form sent.
  if (result) {
    return (
      <Modal
        open
        onClose={onClose}
        title={t("salesReturns.modal.title")}
        size="sm"
        showSubmit={false}
        cancelLabel={t("common.close")}
      >
        <ReturnResult result={result} />
      </Modal>
    );
  }

  if (pickedId === null) {
    return <SalePicker onPicked={setPickedId} onClose={onClose} />;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("salesReturns.modal.title")}
      titleIcon={<RotateCcw className="size-[17px]" strokeWidth={1.9} />}
      size="lg"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("salesReturns.save")}
    >
      <ReturnForm
        key={pickedId}
        ref={editor}
        saleId={pickedId}
        onProcessed={(summary) => {
          setResult(summary);
          onSaved();
        }}
      />
    </Modal>
  );
}

/** The sale picker, for the caller that does not know the sale yet. */
function SalePicker({
  onPicked,
  onClose,
}: {
  onPicked: (saleId: string) => void;
  onClose: () => void;
}) {
  const { t } = useMessages();

  // Only a posted or partly returned sale can take a return — the
  // server refuses the rest (`sale.already_posted`), so those are the
  // only two lists asked for.
  const posted = useResource<SaleListItem[]>(
    () => listSales({ status: "posted", page_size: 100 }),
    [],
  );
  const partial = useResource<SaleListItem[]>(
    () => listSales({ status: "partially_returned", page_size: 100 }),
    [],
  );

  const [selected, setSelected] = useState("");

  const loading = posted.loading || partial.loading;
  const error = posted.error ?? partial.error;
  const options = [...(posted.data ?? []), ...(partial.data ?? [])].map(
    (sale) => ({
      value: sale.id,
      label: `${sale.sale_number} — ${
        sale.customer_name ?? t("pos.walkingCustomer")
      }`,
    }),
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("salesReturns.pick.title")}
      titleIcon={<RotateCcw className="size-[17px]" strokeWidth={1.9} />}
      size="sm"
      onSubmit={() => {
        if (selected) onPicked(selected);
        return false;
      }}
      submitLabel={t("salesReturns.pick.continue")}
      submitDisabled={!selected}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={loading}
        error={error}
        empty={!loading && !error && options.length === 0}
        hasRows={options.length > 0}
        emptyMessage={t("salesReturns.pick.empty")}
        onRetry={() => {
          posted.reload();
          partial.reload();
        }}
      >
        <SelectField
          label={t("salesReturns.pick.label")}
          placeholder={t("salesReturns.pick.placeholder")}
          options={options}
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        />
      </ResourceState>
    </Modal>
  );
}

/** What the dialog's primary action can ask the editor to do. */
type ReturnEditorHandle = {
  /** Process the return. */
  save: () => Promise<void>;
};

/** One line's draft, as the counter edits it. */
type DraftLine = {
  include: boolean;
  quantity: string;
  restock: string;
  disposition: string;
};

function freshDraft(): DraftLine {
  return {
    include: false,
    quantity: "1",
    restock: "1",
    disposition: "return_to_stock",
  };
}

/**
 * The return's line editor.
 *
 * A **separate component** so the dialog can remount it: the `key` on
 * it changes with the sale, and a fresh mount starts from the initial
 * state with a **fresh idempotency key** — a return against a
 * different sale is a different logical operation.
 */
const ReturnForm = forwardRef<
  ReturnEditorHandle,
  {
    saleId: string;
    onProcessed: (result: SaleReturnSummary) => void;
  }
>(function ReturnForm({ saleId, onProcessed }, ref) {
  const { t, locale } = useMessages();
  const { busy, error, runForResult } = useAction();
  // Minted once per mounted form attempt so retries are exactly-once.
  const [idempotencyKey] = useState(() => newIdempotencyKey());

  const sale = useResource<Sale>(() => getSale(saleId), [saleId]);
  const methods = useResource<PaymentMethod[]>(() => listPaymentMethods(), []);

  const [drafts, setDrafts] = useState<Record<string, DraftLine>>({});
  const [reasonCode, setReasonCode] = useState<string>(
    SALE_RETURN_REASONS[0],
  );
  const [note, setNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("0.00");
  const [refundMethodId, setRefundMethodId] = useState("");
  const [cashApproved, setCashApproved] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const reasonOptions = SALE_RETURN_REASONS.map((code) => ({
    value: code,
    label: t(`salesReturns.reason.${code}`),
  }));

  const methodOptions = [
    { value: "", label: t("salesReturns.modal.refundMethodNone") },
    ...(methods.data ?? []).map((method) => ({
      value: method.id,
      label: method.name,
    })),
  ];

  const refundMethod =
    (methods.data ?? []).find((method) => method.id === refundMethodId) ??
    null;

  function draftFor(itemId: string): DraftLine {
    return drafts[itemId] ?? freshDraft();
  }

  function setDraft(itemId: string, patch: Partial<DraftLine>) {
    setDrafts((current) => ({
      ...current,
      [itemId]: { ...freshDraft(), ...current[itemId], ...patch },
    }));
  }

  async function save() {
    setValidationError(null);

    const data = sale.data;
    if (!data) return;

    const items: SaleReturnItemInput[] = [];
    for (const item of data.items) {
      const draft = draftFor(item.id);
      if (!draft.include) continue;

      // A quantity is a whole number of units, never more than the
      // line sold. The server checks it again — this only keeps the
      // refusal off the wire.
      const quantity = Math.floor(Number(draft.quantity));
      if (
        !Number.isFinite(quantity) ||
        quantity < 1 ||
        quantity > Number(item.quantity)
      ) {
        setValidationError(t("salesReturns.modal.validation.quantity"));
        return;
      }

      const restock =
        draft.disposition === "return_to_stock"
          ? Math.floor(Number(draft.restock))
          : 0;
      if (!Number.isFinite(restock) || restock < 0 || restock > quantity) {
        setValidationError(t("salesReturns.modal.validation.restock"));
        return;
      }

      items.push({
        sale_item_id: item.id,
        quantity: String(quantity),
        restock_quantity: String(restock),
        disposition: draft.disposition,
      });
    }

    if (items.length === 0) {
      setValidationError(t("salesReturns.modal.validation.lines"));
      return;
    }

    // A cash refund needs explicit approval (DEC-18). The server
    // refuses it without the flag — this says so in the shop's words.
    if (refundMethod?.is_cash && !cashApproved) {
      setValidationError(t("salesReturns.modal.validation.cashApproval"));
      return;
    }

    const body: SaleReturnCreateRequest = {
      reason_code: reasonCode,
      reason_note: note.trim() || null,
      // The return-level summary of the per-item restock decisions.
      restock_approved: items.some(
        (line) => Number(line.restock_quantity) > 0,
      ),
      items,
      refund_amount: refundAmount.trim() || "0.00",
      refund_method_id: refundMethod ? refundMethod.id : null,
      cash_refund_approved: cashApproved,
    };

    const outcome = await runForResult(() =>
      createSaleReturn(saleId, body, idempotencyKey),
    );
    if (!outcome) return;

    onProcessed(outcome.data);
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <ResourceState
      loading={sale.loading}
      error={sale.error}
      empty={!sale.loading && !sale.error && !sale.data}
      hasRows={Boolean(sale.data)}
      emptyMessage={t("sales.detail.empty")}
      onRetry={sale.reload}
    >
      {sale.data ? (
        <div className="space-y-4">
          <dl className="space-y-2 rounded-lg border border-line bg-surface-soft p-3.5">
            <SummaryRow
              label={t("sales.invoice")}
              value={sale.data.sale_number}
            />
            <SummaryRow
              label={t("common.customer")}
              value={sale.data.customer?.name ?? t("pos.walkingCustomer")}
            />
            <SummaryRow
              label={t("common.grandTotal")}
              value={formatCurrency(sale.data.grand_total, locale)}
            />
            <SummaryRow
              label={t("common.paid")}
              value={formatCurrency(sale.data.paid_amount, locale)}
            />
          </dl>

          <div className="space-y-3">
            {sale.data.items.map((item) => (
              <ReturnLine
                key={item.id}
                item={item}
                draft={draftFor(item.id)}
                onChange={(patch) => setDraft(item.id, patch)}
              />
            ))}
          </div>

          <SelectField
            label={t("salesReturns.modal.reason")}
            options={reasonOptions}
            value={reasonCode}
            onChange={(event) => setReasonCode(event.target.value)}
          />

          <TextAreaField
            label={t("salesReturns.modal.reasonNote")}
            placeholder={t("salesReturns.modal.reasonNote")}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t("salesReturns.modal.refundAmount")}
              type="text"
              inputMode="decimal"
              value={refundAmount}
              onChange={(event) => setRefundAmount(event.target.value)}
            />
            <SelectField
              label={t("salesReturns.modal.refundMethod")}
              options={methodOptions}
              value={refundMethodId}
              onChange={(event) => setRefundMethodId(event.target.value)}
            />
          </div>

          {refundMethod?.is_cash ? (
            <label className="flex cursor-pointer items-center gap-2.5 text-[12.5px] font-medium text-body">
              <input
                type="checkbox"
                checked={cashApproved}
                onChange={(event) => setCashApproved(event.target.checked)}
                className="size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
              />
              {t("salesReturns.modal.cashRefundApproved")}
            </label>
          ) : null}

          {methods.error ? (
            <div className="flex items-center gap-2">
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

          {shownError ? (
            <p className="text-[12px] text-negative" role="alert">
              {shownError}
            </p>
          ) : null}

          {busy ? (
            <p className="mt-3 text-[12px] text-muted-foreground">
              {t("common.loading")}
            </p>
          ) : null}
        </div>
      ) : null}
    </ResourceState>
  );
});

/** One sale line, with its return draft. */
function ReturnLine({
  item,
  draft,
  onChange,
}: {
  item: SaleItem;
  draft: DraftLine;
  onChange: (patch: Partial<DraftLine>) => void;
}) {
  const { t, locale } = useMessages();

  const dispositionOptions = SALE_RETURN_DISPOSITIONS.map((code) => ({
    value: code,
    label: t(`salesReturns.disposition.${code}`),
  }));

  return (
    <div className="rounded-md border border-line-soft bg-surface-soft p-3">
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={draft.include}
          onChange={(event) => onChange({ include: event.target.checked })}
          className="mt-0.5 size-4 shrink-0 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong"
        />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-strong">
            {item.medicine_name}
          </span>
          <span className="mt-0.5 block font-mono text-[10.5px] text-faint">
            {item.batch_number} · {item.unit.name} ·{" "}
            {t("common.quantity")}: {formatQuantity(item.quantity, locale)}
          </span>
        </span>
      </label>

      {draft.include ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextField
            label={t("salesReturns.modal.quantity")}
            type="number"
            step="1"
            min="1"
            max={item.quantity}
            value={draft.quantity}
            onChange={(event) => onChange({ quantity: event.target.value })}
          />
          <SelectField
            label={t("salesReturns.modal.disposition")}
            options={dispositionOptions}
            value={draft.disposition}
            onChange={(event) =>
              onChange({
                disposition: event.target.value,
                // Only a restocked line can put goods back on the
                // shelf; the other two write nothing to the stock.
                restock:
                  event.target.value === "return_to_stock"
                    ? draft.restock
                    : "0",
              })
            }
          />
          {draft.disposition === "return_to_stock" ? (
            <TextField
              label={t("salesReturns.modal.restockQuantity")}
              type="number"
              step="1"
              min="0"
              max={draft.quantity}
              value={draft.restock}
              onChange={(event) => onChange({ restock: event.target.value })}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The server's own record of the return, after it is confirmed. */
function ReturnResult({ result }: { result: SaleReturnSummary }) {
  const { t, locale } = useMessages();

  return (
    <div className="space-y-4">
      <p className="text-[13px] font-medium text-positive">
        {t("salesReturns.success")}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[13px] font-semibold text-strong">
          {result.return_number}
        </span>
        <StatusBadge tone={purchaseReturnTones[result.status] ?? "neutral"}>
          {t(`purchaseReturns.status.${result.status}`) || result.status}
        </StatusBadge>
      </div>

      <dl className="space-y-2 rounded-lg border border-line bg-surface-soft p-3.5">
        <SummaryRow
          label={t("salesReturns.summary.total")}
          value={formatCurrency(result.total_amount, locale)}
        />
        <SummaryRow
          label={t("salesReturns.summary.refund")}
          value={formatCurrency(result.refund_amount, locale)}
        />
        <SummaryRow
          label={t("salesReturns.summary.lines")}
          value={formatQuantity(String(result.items.length), locale)}
        />
      </dl>
    </div>
  );
}
