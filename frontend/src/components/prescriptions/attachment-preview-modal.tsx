"use client";

/**
 * One attachment, shown in place — `GET /attachments/{id}/content`.
 *
 * **Nothing here is fetched into the app.** The dialog points the browser
 * straight at `attachmentContentUrl(id)` and lets it render the bytes, so
 * the scan never becomes a blob, never lands in browser storage and never
 * outlives the dialog. The server answers with
 * `Cache-Control: no-store, private`, which is what keeps a scan of a
 * patient's prescription off the disk.
 *
 * **A PDF is not framed.** The API answers every response — these bytes
 * included — with `X-Frame-Options: DENY` and a
 * `frame-ancestors 'none'` policy, because nothing it serves may be
 * embedded as a frame. An `<iframe>` pointing at the URL would therefore
 * be refused by the browser and render an empty box. So a PDF is offered
 * as a link that opens in its own tab, where the server's own
 * `Content-Disposition: inline` decides how it is shown.
 *
 * An image needs no such care: `img-src 'self'` permits the same-origin
 * URL, and the browser draws it without the framing rules applying.
 */

import { ExternalLink } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { useMessages } from "@/components/i18n/message-provider";
import {
  attachmentContentUrl,
  type AttachmentSummary,
} from "@/lib/api/prescriptions";

type AttachmentPreviewModalProps = {
  attachment: AttachmentSummary;
  onClose: () => void;
};

/** Whether the browser can draw this type inline as an image. */
function isImage(contentType: string): boolean {
  return (
    contentType === "image/jpeg" ||
    contentType === "image/png" ||
    contentType === "image/webp"
  );
}

export function AttachmentPreviewModal({
  attachment,
  onClose,
}: AttachmentPreviewModalProps) {
  const { t } = useMessages();
  const src = attachmentContentUrl(attachment.id);

  return (
    <Modal
      open
      onClose={onClose}
      title={attachment.file_name}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
      className="max-w-[820px]"
    >
      {isImage(attachment.content_type) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={attachment.file_name}
          className="max-h-[70vh] w-full rounded-md border border-line-soft object-contain"
        />
      ) : (
        <div className="rounded-md border border-line-soft bg-surface-soft p-6 text-center">
          <p className="text-[13px] text-body">
            {t("prescriptions.attachments.pdfNote")}
          </p>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-strong transition-opacity hover:opacity-80"
          >
            <ExternalLink className="size-3.5" strokeWidth={2} aria-hidden="true" />
            {t("prescriptions.attachments.openInNewTab")}
          </a>
        </div>
      )}

      {attachment.description ? (
        <p className="text-[12.5px] text-muted-foreground">
          {attachment.description}
        </p>
      ) : null}
    </Modal>
  );
}
