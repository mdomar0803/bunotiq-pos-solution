"use client";

/**
 * Download a report as CSV.
 *
 * The CSV is fetched from the same endpoint and with the same query as
 * the report on screen — `format=csv` changes the rendering, not the
 * figures. The text is written to the Blob exactly as the server sent it:
 * re-parsing or reformatting the decimal strings would change what a
 * spreadsheet reads.
 */

import { useState } from "react";
import { useMessages } from "@/components/i18n/message-provider";
import { getReportCsv, type ReportKind, type ReportQuery } from "@/lib/api/reports";

export function useReportExport(kind: ReportKind, query: ReportQuery) {
  const { t } = useMessages();
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = query.from;
  const to = query.to;
  const locationId = query.location_id;

  async function exportCsv() {
    setExporting(true);
    setError(null);

    try {
      const text = await getReportCsv(kind, {
        from,
        to,
        location_id: locationId,
      });

      const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = t("reports.csv.filename", {
        kind,
        from: from ?? t("reports.csv.allDates"),
        to: to ?? t("reports.csv.allDates"),
      });
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("reports.csv.error"));
    } finally {
      setExporting(false);
    }
  }

  return { exportCsv, exporting, error };
}
