"use client";

/**
 * The report's header.
 *
 * **The export button downloads the report's CSV.** The CSV carries the
 * **same figures** as the JSON — a different rendering, not a different
 * calculation — so the download is the report the user is looking at,
 * not a re-run of it.
 */

import { Download, Loader2, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { useMessages } from "@/components/i18n/message-provider";

type ReportHeaderProps = {
  title: string;
  description: string;
  /** Called when the export button is pressed. */
  onExport?: () => void;
  /** Whether the export is in flight. */
  busy?: boolean;
  /** The server's reason, when the export failed. */
  exportError?: string | null;
};

export function ReportHeader({
  title,
  description,
  onExport,
  busy,
  exportError,
}: ReportHeaderProps) {
  const { t } = useMessages();
  const errorText = t("reports.csv.error");

  return (
    <div className="space-y-3">
      <PageHeader
        title={title}
        description={description}
        actions={
          <ActionButton variant="outline" onClick={onExport} disabled={busy}>
            {busy ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={1.9} />
            ) : (
              <Download className="size-4" strokeWidth={1.9} />
            )}
            {busy ? t("reports.exportingCsv") : t("reports.exportCsv")}
          </ActionButton>
        }
      />

      {exportError ? (
        <div
          className="rounded-md border border-negative/25 bg-negative/10 p-3"
          role="alert"
        >
          <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-negative">
            <TriangleAlert className="size-3.5 shrink-0" strokeWidth={2.2} />
            {errorText}
          </p>
          {exportError !== errorText ? (
            <p className="mt-1.5 text-[12px] text-subtle">{exportError}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
