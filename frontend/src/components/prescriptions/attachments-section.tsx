"use client";

/**
 * The attachments of one prescription — list, upload, delete.
 *
 * **The PHI rule governs this section.** An attachment is a scan of a
 * patient's prescription: nothing here may outlive the screen. So the
 * content is never fetched into a blob, never written to storage and
 * never cached — the preview points the browser straight at
 * `attachmentContentUrl(id)`, and the server answers with
 * `Cache-Control: no-store, private`. Deleting closes the preview
 * before the request goes out, so a deleted scan cannot linger on
 * screen.
 *
 * The upload is a plain `FormData` POST. The server refuses a type
 * outside its allow-list and anything over 10 MB, so the picker is
 * constrained to what will be accepted and the server's reason is shown
 * when it refuses anyway — the server's allow-list is the authority.
 */

import { useRef, useState } from "react";
import { FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { DetailCard } from "@/components/prescriptions/detail-card";
import { AttachmentPreviewModal } from "@/components/prescriptions/attachment-preview-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useList } from "@/hooks/use-resource";
import {
  deleteAttachment,
  listAttachments,
  uploadAttachment,
  type AttachmentSummary,
} from "@/lib/api/prescriptions";
import { formatDateTime } from "@/lib/format";

/** A file's size, for the row. */
function formatFileSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mb)} MB`;
}

/** Whether the browser can show this type inline. */
function isPreviewable(contentType: string): boolean {
  return (
    contentType === "image/jpeg" ||
    contentType === "image/png" ||
    contentType === "image/webp" ||
    contentType === "application/pdf"
  );
}

type AttachmentsSectionProps = {
  prescriptionId: string;
  /** Whether the caller may upload and delete — `prescriptions.attach`. */
  canAttach: boolean;
};

export function AttachmentsSection({
  prescriptionId,
  canAttach,
}: AttachmentsSectionProps) {
  const { t, locale } = useMessages();

  const attachments = useList<AttachmentSummary[]>(
    () =>
      prescriptionId ? listAttachments(prescriptionId) : Promise.resolve([]),
    [prescriptionId],
  );

  const upload = useAction();
  const [preview, setPreview] = useState<AttachmentSummary | null>(null);
  const [deleting, setDeleting] = useState<AttachmentSummary | null>(null);
  const [description, setDescription] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const rows = attachments.data ?? [];

  async function onFileChosen(file: File | undefined) {
    if (!file) return;

    const failure = await upload.run(() =>
      uploadAttachment(prescriptionId, file, description.trim() || undefined),
    );

    // A failure keeps the reason on screen and the list untouched.
    if (failure) return;

    setDescription("");
    if (picker.current) picker.current.value = "";
    attachments.reload();
  }

  async function confirmDelete() {
    if (!deleting) return;
    await deleteAttachment(deleting.id);
    // The preview is closed before the request goes out, so a deleted
    // scan cannot stay on screen.
    setPreview(null);
    attachments.reload();
  }

  return (
    <>
      <DetailCard title={t("prescriptions.attachments.title")} icon={Paperclip}>
        {canAttach ? (
          <div className="mb-4 space-y-3 rounded-md border border-line-soft bg-surface-soft p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="attachment-description"
                  className="mb-1.5 block text-[11.5px] font-medium text-body"
                >
                  {t("prescriptions.attachments.description")}
                </label>
                <input
                  id="attachment-description"
                  className="h-10 w-full rounded-md border border-line bg-surface-input px-3 text-[13px] text-foreground transition-colors placeholder:text-faint focus:border-brand-strong/50 focus:bg-panel focus:ring-2 focus:ring-brand/12 focus:outline-none"
                  placeholder={t("prescriptions.attachments.description")}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>

              <input
                ref={picker}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={(event) => void onFileChosen(event.target.files?.[0])}
              />
              <ActionButton
                variant="secondary"
                disabled={upload.busy}
                onClick={() => picker.current?.click()}
              >
                <Upload className="size-3.5" strokeWidth={2} />
                {t("prescriptions.attachments.upload")}
              </ActionButton>
            </div>

            <p className="text-[11.5px] text-muted-foreground">
              {t("prescriptions.attachments.hint")}
            </p>

            {upload.error ? (
              <p className="text-[12px] text-negative" role="alert">
                {upload.error.message}
              </p>
            ) : null}

            {upload.busy ? (
              <p className="text-[12px] text-muted-foreground">
                {t("prescriptions.attachments.uploading")}
              </p>
            ) : null}
          </div>
        ) : null}

        <ResourceState
          loading={attachments.loading}
          error={attachments.error}
          empty={!attachments.loading && !attachments.error && rows.length === 0}
          hasRows={rows.length > 0}
          emptyMessage={t("prescriptions.attachments.empty")}
          onRetry={attachments.reload}
        >
          <ul className="divide-y divide-line-soft">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[13.5px] font-semibold text-strong">
                    <FileText
                      className="size-4 shrink-0 text-faint"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    {row.file_name}
                  </p>
                  <p className="mt-1 text-[12.5px] text-faint">
                    {[
                      formatFileSize(row.file_size, locale),
                      formatDateTime(row.created_at, locale),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {row.description ? (
                    <p className="mt-1 text-[12.5px] text-muted-foreground">
                      {row.description}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {isPreviewable(row.content_type) ? (
                    <ActionButton
                      variant="outline"
                      size="sm"
                      onClick={() => setPreview(row)}
                    >
                      {t("prescriptions.attachments.view")}
                    </ActionButton>
                  ) : null}

                  {canAttach ? (
                    <button
                      type="button"
                      aria-label={t("prescriptions.attachments.delete")}
                      onClick={() => setDeleting(row)}
                      className="grid size-9 place-items-center rounded-md border border-line bg-panel text-faint transition-colors hover:border-line-strong hover:text-negative"
                    >
                      <Trash2 className="size-4" strokeWidth={1.9} />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </ResourceState>
      </DetailCard>

      {preview ? (
        <AttachmentPreviewModal
          attachment={preview}
          onClose={() => setPreview(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        name={deleting?.file_name ?? ""}
        title={t("prescriptions.attachments.delete")}
        confirmLabel={t("prescriptions.attachments.delete")}
        onConfirm={confirmDelete}
      />
    </>
  );
}
