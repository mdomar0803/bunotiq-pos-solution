"use client";

/**
 * The list pages' export button and its error banner.
 *
 * **The export downloads the list's CSV.** The CSV carries the same
 * figures as the JSON the screen reads — a different rendering, not a
 * different calculation — so the download is the list the user is
 * looking at. The hook that drives it is `useCsvExport`; the button only
 * renders the busy state, and the page renders the banner so the error
 * sits in the page's own flow.
 */

import { Download, Loader2, TriangleAlert } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useMessages } from "@/components/i18n/message-provider";

type CsvExportButtonProps = {
  /** Whether the export is in flight. */
  busy: boolean;
  /** Whether the export is available at all — a batches export, for
   * one, needs a medicine chosen first. */
  disabled?: boolean;
  /** Called when the export button is pressed. */
  onClick: () => void;
};

export function CsvExportButton({
  busy,
  disabled,
  onClick,
}: CsvExportButtonProps) {
  const { t } = useMessages();

  return (
    <ActionButton
      variant="outline"
      onClick={onClick}
      disabled={busy || disabled}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" strokeWidth={1.9} />
      ) : (
        <Download className="size-4" strokeWidth={1.9} />
      )}
      {busy ? t("reports.exportingCsv") : t("common.exportCsv")}
    </ActionButton>
  );
}

export function CsvExportBanner({ message }: { message: string }) {
  const { t } = useMessages();
  const errorText = t("exports.csv.error");

  return (
    <div
      className="rounded-md border border-negative/25 bg-negative/10 p-3"
      role="alert"
    >
      <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-negative">
        <TriangleAlert className="size-3.5 shrink-0" strokeWidth={2.2} />
        {errorText}
      </p>
      {message !== errorText ? (
        <p className="mt-1.5 text-[12px] text-subtle">{message}</p>
      ) : null}
    </div>
  );
}
