"use client";

/**
 * Download a list as CSV.
 *
 * The CSV is fetched from the same endpoint family and with the same
 * filters as the list on screen — a different rendering of the same
 * figures, not a re-run of them. The text is written to the Blob exactly
 * as the server sent it: re-parsing or reformatting the decimal strings
 * would change what a spreadsheet reads.
 *
 * The report pages use their own `useReportExport`; this hook is the
 * same download for the ledger and register lists.
 */

import { useState } from "react";
import { useMessages } from "@/components/i18n/message-provider";

export function useCsvExport(
  fetchCsv: () => Promise<string>,
  filename: string,
) {
  const { t } = useMessages();
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exportCsv() {
    setExporting(true);
    setError(null);

    try {
      const text = await fetchCsv();

      const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("exports.csv.error"));
    } finally {
      setExporting(false);
    }
  }

  return { exportCsv, exporting, error };
}
