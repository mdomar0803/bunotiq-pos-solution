"use client";

/**
 * One audit row, in full.
 *
 * The row is fetched from `GET /audit-logs/{audit_log_id}` when the
 * dialog opens — the list view does not carry the before/after payloads
 * for every row. The JSON is rendered as **escaped text** in a `<pre>`,
 * never as HTML.
 */

import type { ReactNode } from "react";
import { Modal } from "@/components/inventory/modal";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import { getAuditLog, type AuditLog } from "@/lib/api/audit";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type AuditLogDetailModalProps = {
  auditLogId: string;
  onClose: () => void;
};

export function AuditLogDetailModal({
  auditLogId,
  onClose,
}: AuditLogDetailModalProps) {
  const { t } = useMessages();

  const log = useResource<AuditLog>(
    () => getAuditLog(auditLogId),
    [auditLogId],
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={t("audit.detail.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={log.loading}
        error={log.error}
        empty={!log.data}
        emptyMessage={t("audit.detail.noData")}
        hasRows={Boolean(log.data)}
        onRetry={log.reload}
      >
        {log.data ? <DetailBody log={log.data} /> : null}
      </ResourceState>
    </Modal>
  );
}

function DetailBody({ log }: { log: AuditLog }) {
  const { t, locale } = useMessages();

  return (
    <div className="space-y-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        <DetailItem label={t("audit.detail.occurredAt")}>
          {formatDateTime(log.occurred_at, locale) || "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.action")} mono>
          {log.action}
        </DetailItem>
        <DetailItem label={t("audit.detail.actor")} mono>
          {log.actor_id ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.actorRole")}>
          {log.actor_role ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.entityType")}>
          {log.entity_type ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.entityId")} mono>
          {log.entity_id ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.reason")}>
          {log.reason ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.ipAddress")} mono>
          {log.ip_address ?? "—"}
        </DetailItem>
        <DetailItem label={t("audit.detail.correlationId")} mono>
          {log.correlation_id ?? "—"}
        </DetailItem>
      </dl>

      <JsonBlock label={t("audit.detail.before")} value={log.before_data} />
      <JsonBlock label={t("audit.detail.after")} value={log.after_data} />
    </div>
  );
}

function DetailItem({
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
      <dt className="text-[11.5px] font-medium text-faint">{label}</dt>
      <dd
        className={cn(
          "mt-1 break-words text-[12.5px] text-body",
          mono && "font-mono text-[11.5px]",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function JsonBlock({
  label,
  value,
}: {
  label: string;
  value: Record<string, unknown> | null;
}) {
  const { t } = useMessages();

  return (
    <div>
      <h3 className="mb-1.5 text-[12px] font-semibold text-strong">
        {label}
      </h3>
      {value === null ? (
        <p className="rounded-md border border-line bg-surface-soft px-3 py-2 text-[12px] text-faint">
          {t("audit.detail.noData")}
        </p>
      ) : (
        <pre className="max-h-64 overflow-auto rounded-md border border-line bg-surface-soft p-3 font-mono text-[11.5px] leading-relaxed break-words whitespace-pre-wrap text-body">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}
