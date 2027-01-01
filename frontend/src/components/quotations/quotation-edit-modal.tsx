"use client";

/**
 * Edit a draft quotation — `PATCH /quotations/{id}`.
 *
 * The dialog **fetches** the quotation through `GET /quotations/{id}`
 * when it opens rather than trusting the list row, because the row has
 * no lines and the saved values are the server's snapshots.
 *
 * Only a draft is editable; the server refuses anything else with
 * `quotation.not_editable`. The form therefore hides Save when the
 * fetched record has already left `draft`.
 *
 * The PATCH body carries only the fields that changed. The customer is
 * not editable on an existing quotation — the server's update schema
 * has no `customer_id` — so it is shown read-only. A validity date that
 * is already set cannot be cleared through the PATCH schema (a null is
 * ignored by the server), so the form stops a clear with a message
 * rather than pretending it saved.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Modal } from "@/components/inventory/modal";
import {
  TextAreaField,
  TextField,
} from "@/components/inventory/modal-fields";
import { ResourceState } from "@/components/ui/resource-state";
import {
  QuotationLines,
  lineIsComplete,
  type QuotationLine,
} from "@/components/quotations/quotation-lines";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useDetail } from "@/hooks/use-resource";
import {
  getQuotation,
  updateQuotation,
  type Quotation,
  type QuotationItem,
  type QuotationItemInput,
  type QuotationUpdate,
} from "@/lib/api/quotations";

type QuotationEditHandle = {
  save: () => Promise<boolean>;
};

type QuotationEditModalProps = {
  quotationId: string;
  onClose: () => void;
  /** Called after the quotation is saved, so the list can reload. */
  onSaved?: (quotation: Quotation) => void;
};

export function QuotationEditModal({
  quotationId,
  onClose,
  onSaved,
}: QuotationEditModalProps) {
  const { t } = useMessages();
  const editor = useRef<QuotationEditHandle>(null);

  const quotation = useDetail<Quotation>(
    () => getQuotation(quotationId),
    [quotationId],
  );

  const editable = quotation.data?.status === "draft";

  return (
    <Modal
      open
      onClose={onClose}
      title={t("quotations.edit.title")}
      size="lg"
      showSubmit={Boolean(quotation.data) && editable}
      onSubmit={() => editor.current?.save() ?? Promise.resolve(false)}
      submitLabel={t("common.save")}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={quotation.loading}
        error={quotation.error}
        empty={!quotation.loading && !quotation.error && !quotation.data}
        hasRows={Boolean(quotation.data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={quotation.reload}
      >
        {quotation.data ? (
          <QuotationEditForm
            key={quotation.data.id}
            ref={editor}
            quotation={quotation.data}
            onSaved={onSaved}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

function lineFromItem(item: QuotationItem): QuotationLine {
  return {
    key: `quotation-item-${item.id}`,
    medicine_id: item.medicine_id,
    batch_id: item.batch_id ?? "",
    unit_id: item.unit_id,
    quantity: item.quantity,
    discount_percent: item.discount_percent,
    note: item.notes ?? "",
  };
}

function toItemInput(source: {
  medicine_id: string;
  batch_id: string | null;
  quantity: string;
  unit_id: string;
  discount_percent: string;
  notes: string | null;
}): QuotationItemInput {
  return {
    medicine_id: source.medicine_id,
    batch_id: source.batch_id,
    quantity: source.quantity.trim(),
    unit_id: source.unit_id,
    discount_percent: source.discount_percent.trim() || "0.0000",
    notes: source.notes,
  };
}

function inputsFromLines(lines: QuotationLine[]): QuotationItemInput[] {
  return lines.filter(lineIsComplete).map((line) =>
    toItemInput({
      medicine_id: line.medicine_id,
      batch_id: line.batch_id || null,
      quantity: line.quantity,
      unit_id: line.unit_id,
      discount_percent: line.discount_percent,
      notes: line.note.trim() || null,
    }),
  );
}

const QuotationEditForm = forwardRef<
  QuotationEditHandle,
  {
    quotation: Quotation;
    onSaved?: (quotation: Quotation) => void;
  }
>(function QuotationEditForm({ quotation, onSaved }, ref) {
  const { t } = useMessages();
  const { busy, error, runForResult } = useAction();

  const [validUntil, setValidUntil] = useState(quotation.valid_until ?? "");
  const [notes, setNotes] = useState(quotation.notes ?? "");
  const [terms, setTerms] = useState(quotation.terms ?? "");
  const [lines, setLines] = useState<QuotationLine[]>(() =>
    quotation.items.map(lineFromItem),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  async function save(): Promise<boolean> {
    setValidationError(null);

    if (quotation.status !== "draft") {
      setValidationError(t("quotations.edit.notEditable"));
      return false;
    }

    const body: QuotationUpdate = {};

    const nextValidUntil = validUntil.trim();
    const originalValidUntil = quotation.valid_until ?? "";
    if (nextValidUntil !== originalValidUntil) {
      if (!nextValidUntil) {
        setValidationError(t("quotations.edit.validUntilRequired"));
        return false;
      }
      body.valid_until = nextValidUntil;
    }

    const nextNotes = notes.trim();
    if (nextNotes !== (quotation.notes ?? "")) body.notes = nextNotes;

    const nextTerms = terms.trim();
    if (nextTerms !== (quotation.terms ?? "")) body.terms = nextTerms;

    const items = inputsFromLines(lines);
    if (items.length === 0) {
      setValidationError(t("quotations.fillAllFields"));
      return false;
    }

    const originalItems = quotation.items.map((item) =>
      toItemInput({
        medicine_id: item.medicine_id,
        batch_id: item.batch_id,
        quantity: item.quantity,
        unit_id: item.unit_id,
        discount_percent: item.discount_percent,
        notes: item.notes,
      }),
    );

    if (JSON.stringify(items) !== JSON.stringify(originalItems)) {
      body.items = items;
    }

    if (Object.keys(body).length === 0) return true;

    const response = await runForResult(() =>
      updateQuotation(quotation.id, body),
    );
    if (!response) return false;

    onSaved?.(response.data);
    return true;
  }

  useImperativeHandle(ref, () => ({ save }));

  const shownError = validationError ?? error?.message ?? null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[12px] font-semibold text-strong">
          {quotation.quotation_number}
        </span>
        {quotation.status !== "draft" ? (
          <p className="text-[12px] text-negative" role="alert">
            {t("quotations.edit.notEditable")}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1.5 text-[11.5px] font-medium text-body">
            {t("quotations.customer")}
          </p>
          <p className="text-[13px] font-medium text-strong">
            {quotation.customer
              ? `${quotation.customer.name} (${quotation.customer.customer_code})`
              : t("quotations.walkIn")}
          </p>
          <p className="mt-1 text-[11px] text-faint">
            {t("quotations.edit.customerLocked")}
          </p>
        </div>
        <TextField
          label={t("quotations.validUntil")}
          type="date"
          value={validUntil}
          onChange={(event) => setValidUntil(event.target.value)}
        />
      </div>

      <div className="mt-4">
        <TextAreaField
          label={t("common.notes")}
          placeholder={t("quotations.notesPlaceholder")}
          value={notes}
          maxLength={2000}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <div className="mt-4">
        <TextAreaField
          label={t("quotations.terms")}
          placeholder={t("quotations.termsPlaceholder")}
          value={terms}
          maxLength={2000}
          onChange={(event) => setTerms(event.target.value)}
        />
      </div>

      <div className="mt-5">
        <p className="mb-2 text-[12.5px] font-semibold text-strong">
          {t("quotations.lines")}
        </p>
        <QuotationLines lines={lines} onChange={setLines} />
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
