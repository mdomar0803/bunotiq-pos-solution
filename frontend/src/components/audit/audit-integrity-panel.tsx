"use client";

/**
 * The audit chain's integrity state.
 *
 * Verifying recomputes the hash chain and reports the first break.
 * Rebuilding is a separate, reason-gated action that requires both
 * `audit_logs.verify` and `audit_logs.view`.
 */

import type { ReactNode } from "react";
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { SectionCard } from "@/components/dashboard/section-card";
import { StatusBadge } from "@/components/inventory/status-badge";
import { useMessages } from "@/components/i18n/message-provider";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import type { AuditBreak, AuditVerifyResponse } from "@/lib/api/audit";

type AuditIntegrityPanelProps = {
  canVerify: boolean;
  canRebuild: boolean;
  verification: AuditVerifyResponse | null;
  verifying: boolean;
  error: { message: string } | null;
  onVerify: () => void;
  onRebuild: () => void;
};

export function AuditIntegrityPanel({
  canVerify,
  canRebuild,
  verification,
  verifying,
  error,
  onVerify,
  onRebuild,
}: AuditIntegrityPanelProps) {
  const { t, locale } = useMessages();
  const firstBreak =
    verification?.first_break ?? verification?.breaks[0] ?? null;

  return (
    <SectionCard className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand-strong ring-1 ring-brand/15">
            <ShieldCheck
              className="size-[18px]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold tracking-tight text-strong">
              {t("audit.integrity.title")}
            </h2>
            <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-muted-foreground">
              {t("audit.integrity.subtitle")}
            </p>
          </div>
        </div>

        {canVerify ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <ActionButton
              variant="outline"
              size="sm"
              disabled={verifying}
              onClick={onVerify}
            >
              {verifying ? (
                <Loader2
                  className="size-3.5 animate-spin"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : (
                <RefreshCw
                  className="size-3.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              {verifying
                ? t("audit.integrity.verifying")
                : t("audit.integrity.verify")}
            </ActionButton>
            {canRebuild ? (
              <ActionButton
                variant="outline"
                size="sm"
                disabled={verifying}
                onClick={onRebuild}
              >
                <RotateCcw
                  className="size-3.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                {t("audit.integrity.rebuild")}
              </ActionButton>
            ) : null}
          </div>
        ) : null}
      </div>

      {!canVerify ? (
        <p className="mt-4 rounded-md border border-line bg-surface-soft px-3 py-2 text-[12.5px] text-muted-foreground">
          {t("audit.integrity.noPermission")}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {error ? (
            <div
              className="flex flex-col gap-2 rounded-md border border-negative/25 bg-negative/[0.05] px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <p className="flex items-start gap-2 text-[12.5px] text-negative">
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>{error.message}</span>
              </p>
              <ActionButton
                variant="outline"
                size="sm"
                disabled={verifying}
                onClick={onVerify}
              >
                <RefreshCw
                  className="size-3.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                {t("common.retry")}
              </ActionButton>
            </div>
          ) : null}

          {verification ? (
            <VerificationResult
              verification={verification}
              firstBreak={firstBreak}
              locale={locale}
            />
          ) : !verifying && !error ? (
            <p className="text-[12.5px] text-faint">
              {t("audit.integrity.initial")}
            </p>
          ) : null}
        </div>
      )}
    </SectionCard>
  );
}

function VerificationResult({
  verification,
  firstBreak,
  locale,
}: {
  verification: AuditVerifyResponse;
  firstBreak: AuditBreak | null;
  locale: Locale;
}) {
  const { t } = useMessages();

  const reasonKey = firstBreak
    ? `audit.breakReason.${firstBreak.reason}`
    : "";
  const translatedReason = reasonKey ? t(reasonKey) : "";
  const reasonLabel =
    firstBreak && translatedReason !== reasonKey
      ? translatedReason
      : firstBreak?.reason ?? "";

  return (
    <div className="rounded-md border border-line bg-surface-soft p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <StatusBadge tone={verification.intact ? "positive" : "negative"}>
          {verification.intact
            ? t("audit.integrity.intact")
            : t("audit.integrity.broken")}
        </StatusBadge>
        <Metric
          label={t("audit.integrity.checked")}
          value={formatNumber(verification.rows_checked, locale)}
        />
        <Metric
          label={t("audit.integrity.breaks")}
          value={formatNumber(verification.break_count, locale)}
        />
        <Metric
          label={t("audit.integrity.chainRowCount")}
          value={formatNumber(verification.chain_row_count, locale)}
        />
      </div>

      {verification.chain_head ? (
        <p className="mt-3 text-[11.5px] break-words text-faint">
          <span className="font-medium text-subtle">
            {t("audit.integrity.chainHead")}:{" "}
          </span>
          <span className="font-mono break-all">{verification.chain_head}</span>
        </p>
      ) : null}

      {!verification.intact && firstBreak ? (
        <div className="mt-4 rounded-md border border-negative/25 bg-panel p-3">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-negative">
            <AlertTriangle
              className="size-3.5 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
            {t("audit.integrity.firstBreak")}
          </p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <BreakItem label={t("audit.integrity.breakReason")}>
              {reasonLabel}
            </BreakItem>
            <BreakItem label={t("audit.integrity.breakRowId")} mono>
              {firstBreak.row_id}
            </BreakItem>
            <BreakItem label={t("audit.integrity.expectedPrevHash")} mono>
              {firstBreak.expected_prev_hash}
            </BreakItem>
            <BreakItem label={t("audit.integrity.actualPrevHash")} mono>
              {firstBreak.actual_prev_hash}
            </BreakItem>
            <BreakItem label={t("audit.integrity.storedRowHash")} mono>
              {firstBreak.stored_row_hash ?? "—"}
            </BreakItem>
            <BreakItem label={t("audit.integrity.computedRowHash")} mono>
              {firstBreak.computed_row_hash}
            </BreakItem>
          </dl>
        </div>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <span className="block text-[11px] text-faint">{label}</span>
      <span className="mt-0.5 block text-[13px] font-semibold text-strong tabular-nums">
        {value}
      </span>
    </div>
  );
}

function BreakItem({
  label,
  children,
  mono = false,
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-faint">{label}</dt>
      <dd
        className={
          mono
            ? "mt-0.5 font-mono text-[11px] break-all text-body"
            : "mt-0.5 text-[12px] break-words text-body"
        }
      >
        {children}
      </dd>
    </div>
  );
}
