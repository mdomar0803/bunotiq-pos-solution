"use client";

/**
 * One prescription, in full.
 *
 * **The PHI rule (DEC-9) drives what this page renders.** The four
 * protected fields — `patient_age`, `patient_gender`,
 * `clinical_notes` and `diagnosed_condition` — are **absent** from the
 * response when the reader lacks `prescriptions.clinical_notes.view`.
 * Absent, not null. So the page checks for the **key's presence**:
 *
 * ```typescript
 * const canSeeClinical = "clinical_notes" in prescription;
 * ```
 *
 * When the key is absent, the page renders **nothing** for those
 * fields — not a dash, not "hidden", not a locked icon. A dash would
 * tell the reader "there is no note" when the truth is "there is a
 * note and you may not read it". The page says nothing at all.
 *
 * When the key is present, it may still be `null` — the reader may see
 * the notes and there are none. Both cases render.
 */

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Pencil,
  Pill,
  Stethoscope,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { StatusBadge, type StatusTone } from "@/components/inventory/status-badge";
import {
  DetailCard,
  InfoField,
  SummaryRow,
} from "@/components/prescriptions/detail-card";
import { AttachmentsSection } from "@/components/prescriptions/attachments-section";
import { DispensePrescriptionModal } from "@/components/prescriptions/dispense-prescription-modal";
import { DispensingsSection } from "@/components/prescriptions/dispensings-section";
import { EditPrescriptionModal } from "@/components/prescriptions/edit-prescription-modal";
import { PrintPreviewModal } from "@/components/prescriptions/print-preview-modal";
import { ResourceState } from "@/components/ui/resource-state";
import { usePermission } from "@/components/auth/session-provider";
import { useMessages } from "@/components/i18n/message-provider";
import { useDetail } from "@/hooks/use-resource";
import {
  getPrescription,
  printPrescription,
  type PrescriptionDetail,
  type PrescriptionPrintPayload,
} from "@/lib/api/prescriptions";
import { formatDate, formatQuantity } from "@/lib/format";

/**
 * The statuses a prescription may still be edited in.
 *
 * `update_prescription` refuses anything else with
 * `409 prescription.already_dispensed` — a dispensed, cancelled or
 * expired prescription is a record of what happened, not a draft. The
 * button is hidden rather than offered and refused, but the server's
 * rule is the one that counts.
 */
const EDITABLE_STATUSES = ["received", "partially_dispensed"];

/** The tone a prescription status wears. */
function toneForStatus(status: string): StatusTone {
  switch (status) {
    case "received":
      return "info";
    case "partially_dispensed":
      return "warning";
    case "dispensed":
      return "positive";
    case "cancelled":
      return "negative";
    default:
      return "neutral";
  }
}

/** The tone a line's status wears. */
function toneForLineStatus(status: string): StatusTone {
  switch (status) {
    case "dispensed":
      return "positive";
    case "partially_dispensed":
      return "warning";
    case "cancelled":
      return "negative";
    default:
      return "info";
  }
}

/**
 * The page.
 *
 * The prescription's id travels in the query string (`?id=…`), so the
 * body reads it with `useSearchParams`. Next.js cannot prerender a page
 * that reads the query string without a **suspense boundary** — the
 * server does not know the query at build time — so the body is
 * suspended here and the shell renders around it.
 */
export default function PrescriptionDetailsPage() {
  return (
    <Suspense fallback={<ResourceState loading />}>
      <PrescriptionDetails />
    </Suspense>
  );
}

/** The page's body — the part that knows which prescription to show. */
function PrescriptionDetails() {
  const { t } = useMessages();
  const params = useSearchParams();
  const id = params.get("id") ?? "";

  /**
   * The rights this screen acts on, mirrored from the routes.
   *
   * `PATCH /prescriptions/{id}` is guarded by `prescriptions.create` —
   * the same permission that creates one — and the attachment writes by
   * `prescriptions.attach`. Reading them here hides a button the server
   * would refuse; the server still decides.
   */
  const canEdit = usePermission("prescriptions.create");
  const canAttach = usePermission("prescriptions.attach");

  const [dispenseOpen, setDispenseOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [printPayload, setPrintPayload] = useState<PrescriptionPrintPayload | null>(
    null,
  );
  const [printError, setPrintError] = useState<string | null>(null);

  /**
   * Bumped after a dispense, so the dispensing history reloads.
   *
   * The history is a separate fetch from the prescription, so reloading
   * the prescription alone would leave a new dispensing off the list.
   */
  const [dispenseTick, setDispenseTick] = useState(0);

  const prescription = useDetail<PrescriptionDetail>(
    () =>
      id
        ? getPrescription(id)
        : Promise.reject(new Error("no prescription id")),
    [id],
  );

  const data = prescription.data;

  /**
   * Whether the reader may see the clinical fields.
   *
   * The key's **presence** is the check — not its value. A `null` means
   * "permitted, and there is no note"; an absent key means "not
   * permitted".
   */
  const canSeeClinical = useMemo(
    () => (data ? "clinical_notes" in data : false),
    [data],
  );

  const dispensedCount =
    data?.items.filter((item) => item.status === "dispensed").length ?? 0;
  const pendingItems =
    data?.items.filter(
      (item) => item.status !== "dispensed" && item.status !== "cancelled",
    ) ?? [];

  async function print() {
    if (!id) return;
    try {
      const result = await printPrescription(id);
      setPrintPayload(result.data);
      setPrintError(null);
    } catch (error) {
      setPrintError(
        error instanceof Error ? error.message : t("common.error"),
      );
    }
  }

  if (!id) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("prescriptions.title")}
          description={t("prescriptions.subtitle")}
        />
        <ResourceState empty emptyMessage={t("prescriptions.empty")} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={data?.prescription_number ?? t("prescriptions.title")}
        description={t("prescriptions.subtitle")}
        actions={
          <>
            <Link href="/prescriptions">
              <ActionButton variant="outline">
                <ArrowLeft className="size-4" strokeWidth={1.9} />
                {t("common.back")}
              </ActionButton>
            </Link>
            {/* The server refuses an edit outside the dispensable
                statuses, so the action is not offered there. */}
            {canEdit && data && EDITABLE_STATUSES.includes(data.status) ? (
              <ActionButton variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" strokeWidth={1.9} />
                {t("prescriptions.edit")}
              </ActionButton>
            ) : null}
            <ActionButton variant="secondary" onClick={() => void print()}>
              {t("prescriptions.print")}
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={!data || data.status === "dispensed"}
              onClick={() => setDispenseOpen(true)}
            >
              <Pill className="size-4" strokeWidth={2} />
              {t("prescriptions.dispense")}
            </ActionButton>
          </>
        }
      />

      {printError ? (
        <p className="text-[12px] text-negative" role="alert">
          {printError}
        </p>
      ) : null}

      <ResourceState
        loading={prescription.loading}
        error={prescription.error}
        empty={!prescription.loading && !prescription.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("prescriptions.empty")}
        onRetry={prescription.reload}
      >
        {data ? (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <DetailCard
                title={t("prescriptions.patient")}
                icon={UserRound}
                className="lg:col-span-2"
              >
                <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                  <InfoField
                    label={t("prescriptions.modal.patientName")}
                    value={data.patient_name}
                  />
                  {/* These two render only when the reader may see
                      them. An absent key means the whole field is
                      omitted — no dash, no "hidden". */}
                  {canSeeClinical ? (
                    <InfoField
                      label={t("prescriptions.patientAge")}
                      value={data.patient_age ?? "—"}
                    />
                  ) : null}
                  {canSeeClinical ? (
                    <InfoField
                      label={t("prescriptions.patientGender")}
                      value={data.patient_gender ?? "—"}
                    />
                  ) : null}
                  <InfoField
                    label={t("prescriptions.patientContact")}
                    value={data.patient_contact ?? "—"}
                  />
                  <InfoField
                    label={t("prescriptions.issueDate")}
                    value={formatDate(data.issue_date)}
                  />
                  <InfoField
                    label={t("prescriptions.validUntil")}
                    value={formatDate(data.valid_until)}
                  />
                </dl>
              </DetailCard>

              <DetailCard title={t("prescriptions.status")} icon={Stethoscope}>
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={toneForStatus(data.status)}>
                      {t(`prescriptions.status.${data.status}`) || data.status}
                    </StatusBadge>
                    <StatusBadge
                      tone={
                        data.priority === "critical"
                          ? "negative"
                          : data.priority === "urgent"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {t(`prescriptions.priority.${data.priority}`) ||
                        data.priority}
                    </StatusBadge>
                  </div>

                  <dl className="space-y-2.5">
                    <SummaryRow
                      label={t("prescriptions.itemCount")}
                      value={`${dispensedCount} / ${data.item_count}`}
                    />
                    {pendingItems.length > 0 ? (
                      <SummaryRow
                        label={t("prescriptions.pendingItems")}
                        value={pendingItems.length}
                      />
                    ) : null}
                    <SummaryRow
                      label={t("prescriptions.validityDays")}
                      value={data.validity_days}
                    />
                    {data.doctor_name ? (
                      <SummaryRow
                        label={t("prescriptions.doctor")}
                        value={data.doctor_name}
                      />
                    ) : null}
                    {data.hospital_or_clinic ? (
                      <SummaryRow
                        label={t("prescriptions.modal.hospital")}
                        value={data.hospital_or_clinic}
                      />
                    ) : null}
                  </dl>
                </div>
              </DetailCard>
            </div>

            {/* The clinical notes exist only for a reader who may see
                them. The card itself is absent otherwise — a card
                titled "Clinical notes" with an empty body would tell
                the reader the notes exist. */}
            {canSeeClinical ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <DetailCard title={t("prescriptions.clinicalNotes")}>
                  <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                    {data.clinical_notes ?? "—"}
                  </p>
                </DetailCard>
                <DetailCard title={t("prescriptions.diagnosedCondition")}>
                  <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-body">
                    {data.diagnosed_condition ?? "—"}
                  </p>
                </DetailCard>
              </div>
            ) : null}

            <DetailCard title={t("prescriptions.title")} icon={Pill}>
              <ul className="divide-y divide-line-soft">
                {data.items.map((item) => {
                  const dispensed = Number(item.dispensed_quantity);
                  const ordered = Number(item.quantity);
                  const complete = dispensed >= ordered;

                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-strong">
                          {item.medicine_name}
                        </p>
                        <p className="mt-1 text-[12.5px] text-faint">
                          {[item.dosage, item.frequency, item.duration]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                        {item.instructions ? (
                          <p className="mt-1 text-[12.5px] text-muted-foreground">
                            {item.instructions}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-5">
                        <div className="text-right">
                          <p className="text-[11.5px] text-faint">
                            {t("prescriptions.dispensedQuantity")}
                          </p>
                          <p className="text-[13px] font-semibold text-strong tabular-nums">
                            {formatQuantity(item.dispensed_quantity)}
                            <span className="text-faint">
                              {" / "}
                              {formatQuantity(item.quantity)}
                            </span>
                          </p>
                        </div>
                        <StatusBadge tone={toneForLineStatus(item.status)}>
                          {complete ? (
                            <CheckCircle2 className="size-3" strokeWidth={2.2} />
                          ) : (
                            <Clock className="size-3" strokeWidth={2.2} />
                          )}
                          {t(`prescriptions.status.${item.status}`) ||
                            item.status}
                        </StatusBadge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </DetailCard>

            <DispensingsSection
              prescriptionId={data.id}
              reloadKey={dispenseTick}
            />

            <AttachmentsSection
              prescriptionId={data.id}
              canAttach={canAttach}
            />

            <DispensePrescriptionModal
              open={dispenseOpen}
              onClose={() => setDispenseOpen(false)}
              prescription={data}
              onDispensed={() => {
                prescription.reload();
                setDispenseTick((tick) => tick + 1);
              }}
            />

            {editOpen ? (
              <EditPrescriptionModal
                open={editOpen}
                onClose={() => setEditOpen(false)}
                prescription={data}
                onSaved={prescription.reload}
              />
            ) : null}

            <PrintPreviewModal
              open={printPayload !== null}
              onClose={() => setPrintPayload(null)}
              payload={printPayload}
            />
          </>
        ) : null}
      </ResourceState>
    </div>
  );
}
