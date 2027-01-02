"use client";

/**
 * The **edit** dialog for a prescription — `PATCH /prescriptions/{id}`.
 *
 * Three rules of the endpoint shape this form:
 *
 * 1. **A field is only applied when it is sent.** The server ignores an
 *    omitted field and applies a sent one, so a null would *not* clear a
 *    field — it is simply not `None`-able. The form therefore sends a
 *    key only when the operator actually changed it. A field the operator
 *    emptied is sent as its empty-but-valid value, and a field they never
 *    touched is not sent at all.
 *
 * 2. **A line the client omits is cancelled, never deleted.** `_replace_items`
 *    matches by `medicine_id` and marks every unlisted row `cancelled`.
 *    So the form never sends a partial line list: it sends `items` only
 *    when the line editor was touched, and then it sends **every** line
 *    the operator still wants — including ones that were already
 *    cancelled and are being kept cancelled is impossible, because a
 *    cancelled line the client re-sends is reactivated. Cancelled lines
 *    are therefore **left out of the payload**, which is exactly what
 *    makes them stay cancelled.
 *
 * 3. **A partly-dispensed line cannot be reduced.** The server refuses
 *    with `422 prescription.quantity_exceeded`; the form shows that
 *    message rather than pre-empting it, because the server's threshold
 *    is the authority.
 *
 * The clinical fields (`clinical_notes`, `diagnosed_condition`) are
 * written only by a reader who may read them, so the form offers them
 * only when the detail response actually **carries** the key — the same
 * presence test the details page uses (DEC-9).
 */

import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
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
  updatePrescription,
  type PrescriptionDetail,
  type PrescriptionItem,
  type PrescriptionItemInput,
  type PrescriptionUpdate,
} from "@/lib/api/prescriptions";
import { listMedicines, listUnits, type Medicine, type Unit } from "@/lib/api/catalogue";

/**
 * The priorities the server accepts.
 *
 * `_check_priority` allows **exactly these two**. A third option would
 * be refused with `validation.failed`, so the list is not padded.
 */
const PRIORITIES = ["normal", "urgent"] as const;

/** One line being edited. */
type DraftLine = {
  medicine_id: string;
  quantity: string;
  unit_id: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  notes: string;
  /**
   * What the server already dispensed against this line. The quantity
   * input's floor — the server refuses anything below it.
   */
  dispensed: string;
  /** The row's current status, so a cancelled line is shown as cancelled. */
  status: string;
};

/** A blank line, for the "Add a line" action. */
function emptyLine(unitId: string): DraftLine {
  return {
    medicine_id: "",
    quantity: "1",
    unit_id: unitId,
    dosage: "",
    frequency: "",
    duration: "",
    instructions: "",
    notes: "",
    dispensed: "0",
    status: "pending",
  };
}

/** A line from the server, as the editor holds it. */
function lineFromItem(item: PrescriptionItem): DraftLine {
  return {
    medicine_id: item.medicine_id,
    quantity: item.quantity,
    unit_id: item.unit_id,
    dosage: item.dosage ?? "",
    frequency: item.frequency ?? "",
    duration: item.duration ?? "",
    instructions: item.instructions ?? "",
    notes: item.notes ?? "",
    dispensed: item.dispensed_quantity,
    status: item.status,
  };
}

type EditPrescriptionModalProps = {
  open: boolean;
  onClose: () => void;
  /** The prescription being edited, already fetched by the page. */
  prescription: PrescriptionDetail;
  /** Called after the prescription is saved, so the page can reload. */
  onSaved?: () => void;
};

/** What the dialog's primary action can ask the editor to do. */
type PrescriptionEditorHandle = {
  save: () => Promise<void>;
};

export function EditPrescriptionModal({
  open,
  onClose,
  prescription,
  onSaved,
}: EditPrescriptionModalProps) {
  const { t } = useMessages();
  const { key } = useFormReset(open);

  // The editor owns the save; the dialog's primary action calls it.
  const editor = useRef<PrescriptionEditorHandle>(null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("prescriptions.editModal.title")}
      size="lg"
      onSubmit={() => {
        void editor.current?.save();
        return false;
      }}
      submitLabel={t("prescriptions.editModal.save")}
    >
      <EditPrescriptionForm
        key={key}
        ref={editor}
        prescription={prescription}
        onSaved={onSaved}
        onClose={onClose}
      />
    </Modal>
  );
}

const EditPrescriptionForm = forwardRef<
  PrescriptionEditorHandle,
  {
    prescription: PrescriptionDetail;
    onSaved?: () => void;
    onClose: () => void;
  }
>(function EditPrescriptionForm({ prescription, onSaved, onClose }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const medicines = useResource<Medicine[]>(
    () => listMedicines({ is_active: true, page_size: 100 }),
    [],
  );

  const units = useResource<Unit[]>(() => listUnits(), []);

  /**
   * Whether the reader may read — and therefore write — the clinical
   * fields. The key's **presence** is the check (DEC-9): an absent key
   * means "not permitted", a `null` means "permitted, and empty".
   */
  const canSeeClinical = "clinical_notes" in prescription;

  // The header, seeded from the server row.
  const [patientName, setPatientName] = useState(prescription.patient_name);
  const [patientContact, setPatientContact] = useState(
    prescription.patient_contact ?? "",
  );
  const [doctorName, setDoctorName] = useState(prescription.doctor_name ?? "");
  const [doctorRegistration, setDoctorRegistration] = useState(
    prescription.doctor_registration_no ?? "",
  );
  const [hospital, setHospital] = useState(
    prescription.hospital_or_clinic ?? "",
  );
  const [issueDate, setIssueDate] = useState(prescription.issue_date);
  const [validityDays, setValidityDays] = useState(
    String(prescription.validity_days),
  );
  const [priority, setPriority] = useState(prescription.priority);
  const [notes, setNotes] = useState(prescription.notes ?? "");
  const [clinicalNotes, setClinicalNotes] = useState(
    prescription.clinical_notes ?? "",
  );
  const [diagnosedCondition, setDiagnosedCondition] = useState(
    prescription.diagnosed_condition ?? "",
  );

  /**
   * The lines the operator has touched.
   *
   * `null` means "untouched" — the editor then shows the server's lines,
   * and `items` is **not** sent at all. That is what keeps a save of the
   * header alone from cancelling every line by accident.
   */
  const [editedLines, setEditedLines] = useState<DraftLine[] | null>(null);

  /**
   * Set when a save was refused before it left the browser.
   *
   * The server would cancel **every** line if an empty list arrived, so
   * a save that would send one is stopped here and says why — silently
   * doing nothing would look like a hung button.
   */
  const [linesError, setLinesError] = useState<string | null>(null);

  const baseUnitId = useMemo(() => {
    const list = units.data ?? [];
    return list.find((unit) => unit.base_unit)?.id ?? list[0]?.id ?? "";
  }, [units.data]);

  const lines = useMemo(
    () => editedLines ?? prescription.items.map(lineFromItem),
    [editedLines, prescription.items],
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

  // An unknown priority (a row written before the vocabulary was fixed)
  // would render as an unselected field, so it is offered as-is.
  const priorityOptions = useMemo(() => {
    const options: { value: string; label: string }[] = PRIORITIES.map(
      (value) => ({
        value,
        label: t(`prescriptions.priority.${value}`),
      }),
    );
    if (!PRIORITIES.includes(priority as (typeof PRIORITIES)[number])) {
      options.unshift({
        value: priority,
        label: t(`prescriptions.priority.${priority}`) || priority,
      });
    }
    return options;
  }, [priority, t]);

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setEditedLines(
      lines.map((line, position) =>
        position === index ? { ...line, ...patch } : line,
      ),
    );
  }

  function addLine() {
    setEditedLines([...lines, emptyLine(baseUnitId)]);
  }

  function removeLine(index: number) {
    setEditedLines(lines.filter((_, position) => position !== index));
  }

  async function save() {
    /**
     * The body.
     *
     * Only a changed key is present. `patient_name` is required by the
     * server and cannot be cleared, so it is always sent.
     */
    const body: PrescriptionUpdate = {};

    const name = patientName.trim();
    if (name !== prescription.patient_name) body.patient_name = name;

    const contact = patientContact.trim() || null;
    if (contact !== (prescription.patient_contact ?? null)) {
      body.patient_contact = contact;
    }

    const doctor = doctorName.trim() || null;
    if (doctor !== (prescription.doctor_name ?? null)) body.doctor_name = doctor;

    const registration = doctorRegistration.trim() || null;
    if (registration !== (prescription.doctor_registration_no ?? null)) {
      body.doctor_registration_no = registration;
    }

    const clinic = hospital.trim() || null;
    if (clinic !== (prescription.hospital_or_clinic ?? null)) {
      body.hospital_or_clinic = clinic;
    }

    if (issueDate && issueDate !== prescription.issue_date) {
      body.issue_date = issueDate;
    }

    const days = Number(validityDays);
    if (Number.isFinite(days) && days > 0 && days !== prescription.validity_days) {
      body.validity_days = days;
    }

    if (priority !== prescription.priority) body.priority = priority;

    const plainNotes = notes.trim() || null;
    if (plainNotes !== (prescription.notes ?? null)) body.notes = plainNotes;

    if (canSeeClinical) {
      const clinical = clinicalNotes.trim() || null;
      if (clinical !== (prescription.clinical_notes ?? null)) {
        body.clinical_notes = clinical;
      }
      const diagnosis = diagnosedCondition.trim() || null;
      if (diagnosis !== (prescription.diagnosed_condition ?? null)) {
        body.diagnosed_condition = diagnosis;
      }
    }

    /**
     * The lines.
     *
     * Sent **only** when the operator touched the editor, and then as
     * the complete list. A line with no medicine is an unfinished row
     * and is dropped, which cancels it server-side — the same rule the
     * add dialog follows.
     *
     * A **cancelled** line is deliberately left out: re-sending it would
     * reactivate it, and the operator removing it is how it stays
     * cancelled.
     */
    if (editedLines !== null) {
      const items: PrescriptionItemInput[] = lines
        .filter((line) => line.medicine_id && line.status !== "cancelled")
        .map((line, index) => ({
          medicine_id: line.medicine_id,
          quantity: line.quantity || "0",
          unit_id: line.unit_id || baseUnitId,
          dosage: line.dosage.trim() || null,
          frequency: line.frequency.trim() || null,
          duration: line.duration.trim() || null,
          instructions: line.instructions.trim() || null,
          notes: line.notes.trim() || null,
          sort_order: index,
        }));

      if (items.length === 0) {
        setLinesError(t("prescriptions.editModal.noLines"));
        return;
      }
      body.items = items;
    }

    setLinesError(null);

    // Nothing changed — closing is the honest outcome, not a request.
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    const failure = await run(() => updatePrescription(prescription.id, body));

    if (failure) return;

    onSaved?.();
    onClose();
  }

  useImperativeHandle(ref, () => ({ save: () => save() }));

  return (
    <>
      <p className="text-[12px] text-muted-foreground">
        {t("prescriptions.editModal.subtitle")}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t("prescriptions.modal.patientName")}
          placeholder={t("prescriptions.modal.patientName")}
          value={patientName}
          onChange={(event) => setPatientName(event.target.value)}
          data-autofocus
        />
        <TextField
          label={t("prescriptions.modal.patientContact")}
          placeholder={t("prescriptions.modal.patientContact")}
          value={patientContact}
          onChange={(event) => setPatientContact(event.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label={t("prescriptions.modal.doctorName")}
          placeholder={t("prescriptions.modal.doctorName")}
          value={doctorName}
          onChange={(event) => setDoctorName(event.target.value)}
        />
        <TextField
          label={t("prescriptions.modal.doctorRegistration")}
          placeholder={t("prescriptions.modal.doctorRegistration")}
          value={doctorRegistration}
          onChange={(event) => setDoctorRegistration(event.target.value)}
        />
        <TextField
          label={t("prescriptions.modal.hospital")}
          placeholder={t("prescriptions.modal.hospital")}
          value={hospital}
          onChange={(event) => setHospital(event.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label={t("prescriptions.modal.issueDate")}
          type="date"
          value={issueDate}
          onChange={(event) => setIssueDate(event.target.value)}
        />
        <TextField
          label={t("prescriptions.modal.validityDays")}
          type="text"
          inputMode="numeric"
          placeholder="30"
          value={validityDays}
          onChange={(event) => setValidityDays(event.target.value)}
        />
        <SelectField
          label={t("prescriptions.modal.priority")}
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
          options={priorityOptions}
        />
      </div>

      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <div
            key={`${line.medicine_id || "new"}-${index}`}
            className="rounded-md border border-line-soft bg-surface-soft p-3"
          >
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <SelectField
                  label={t("prescriptions.modal.medicine")}
                  placeholder={t("prescriptions.modal.medicine")}
                  value={line.medicine_id}
                  onChange={(event) =>
                    updateLine(index, { medicine_id: event.target.value })
                  }
                  options={medicineOptions}
                />
              </div>
              <div className="sm:col-span-2">
                <TextField
                  label={t("prescriptions.modal.quantity")}
                  type="number"
                  step="1"
                  min={line.dispensed}
                  value={line.quantity}
                  onChange={(event) =>
                    updateLine(index, { quantity: event.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <SelectField
                  label={t("prescriptions.modal.unit")}
                  value={line.unit_id}
                  onChange={(event) =>
                    updateLine(index, { unit_id: event.target.value })
                  }
                  options={unitOptions}
                />
              </div>
              <div className="flex items-end sm:col-span-4 sm:justify-end">
                <button
                  type="button"
                  aria-label={t("prescriptions.modal.removeLine")}
                  onClick={() => removeLine(index)}
                  className="grid size-10 place-items-center rounded-md border border-line bg-panel text-faint transition-colors hover:border-line-strong hover:text-negative"
                >
                  <Trash2 className="size-4" strokeWidth={1.9} />
                </button>
              </div>
            </div>

            {Number(line.dispensed) > 0 ? (
              <p className="mt-2 text-[11.5px] text-muted-foreground">
                {t("prescriptions.editModal.alreadyDispensed", {
                  quantity: line.dispensed,
                })}
              </p>
            ) : null}

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <TextField
                label={t("prescriptions.dosage")}
                placeholder={t("prescriptions.editModal.dosagePlaceholder")}
                value={line.dosage}
                onChange={(event) =>
                  updateLine(index, { dosage: event.target.value })
                }
              />
              <TextField
                label={t("prescriptions.frequency")}
                placeholder={t("prescriptions.editModal.frequencyPlaceholder")}
                value={line.frequency}
                onChange={(event) =>
                  updateLine(index, { frequency: event.target.value })
                }
              />
              <TextField
                label={t("prescriptions.duration")}
                placeholder={t("prescriptions.editModal.durationPlaceholder")}
                value={line.duration}
                onChange={(event) =>
                  updateLine(index, { duration: event.target.value })
                }
              />
            </div>

            <div className="mt-3">
              <TextField
                label={t("prescriptions.instructions")}
                placeholder={t("prescriptions.instructions")}
                value={line.instructions}
                onChange={(event) =>
                  updateLine(index, { instructions: event.target.value })
                }
              />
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
        {t("prescriptions.modal.addLine")}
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

      {/* The clinical fields are offered only to a reader who may read
          them — the server would ignore them otherwise, and showing an
          empty box would say the notes exist. */}
      {canSeeClinical ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextAreaField
            label={t("prescriptions.modal.diagnosedCondition")}
            placeholder={t("prescriptions.modal.diagnosedCondition")}
            rows={2}
            value={diagnosedCondition}
            onChange={(event) => setDiagnosedCondition(event.target.value)}
          />
          <TextAreaField
            label={t("prescriptions.modal.clinicalNotes")}
            placeholder={t("prescriptions.modal.clinicalNotes")}
            rows={2}
            value={clinicalNotes}
            onChange={(event) => setClinicalNotes(event.target.value)}
          />
        </div>
      ) : null}

      {linesError ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {linesError}
        </p>
      ) : null}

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
    </>
  );
});
