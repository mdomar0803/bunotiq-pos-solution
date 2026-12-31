"use client";

/**
 * The audit trail.
 *
 * The list is the server's `GET /audit-logs` and needs `audit_logs.view`.
 * The integrity panel verifies the hash chain with `audit_logs.verify`;
 * rebuilding the chain needs both `audit_logs.verify` and
 * `audit_logs.view`, plus a reason of at least 8 characters.
 */

import { useState } from "react";
import { AlertTriangle, Lock, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Toolbar } from "@/components/inventory/toolbar";
import {
  DataTable,
  type TableColumn,
} from "@/components/inventory/data-table";
import { SelectField, TextField } from "@/components/inventory/modal-fields";
import { ActionButton } from "@/components/ui/action-button";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { AuditIntegrityPanel } from "@/components/audit/audit-integrity-panel";
import { AuditLogDetailModal } from "@/components/audit/audit-log-detail-modal";
import { AuditRebuildModal } from "@/components/audit/audit-rebuild-modal";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import {
  listAuditLogs,
  verifyAuditChain,
  type AuditLog,
  type AuditVerifyResponse,
} from "@/lib/api/audit";
import { formatDateTime } from "@/lib/format";

type Filters = {
  action: string;
  entityType: string;
  entityId: string;
  actorId: string;
  since: string;
  limit: string;
};

const DEFAULT_FILTERS: Filters = {
  action: "",
  entityType: "",
  entityId: "",
  actorId: "",
  since: "",
  limit: "100",
};

const LIMIT_OPTIONS = ["50", "100", "200"];

export default function AuditLogsPage() {
  const { t, locale } = useMessages();
  const { loading: sessionLoading, can } = useSession();

  const canView = can("audit_logs.view");
  const canVerify = can("audit_logs.verify");
  const canRebuild = canView && canVerify;

  const [draft, setDraft] = useState<Filters>(() => ({ ...DEFAULT_FILTERS }));
  const [applied, setApplied] = useState<Filters>(() => ({
    ...DEFAULT_FILTERS,
  }));
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const [verification, setVerification] =
    useState<AuditVerifyResponse | null>(null);

  const verifyAction = useAction();

  const trail = useResource<AuditLog[] | null>(
    () => {
      if (!canView) return Promise.resolve(null);

      return listAuditLogs({
        action: applied.action.trim() || undefined,
        entity_type: applied.entityType.trim() || undefined,
        entity_id: applied.entityId.trim() || undefined,
        actor_id: applied.actorId.trim() || undefined,
        since: applied.since
          ? `${applied.since}T00:00:00+06:00`
          : undefined,
        limit: Number(applied.limit) || 100,
      });
    },
    [canView, applied],
  );

  const rows = trail.data ?? [];

  const limitOptions = LIMIT_OPTIONS.map((value) => ({
    value,
    label: value,
  }));

  async function verifyChain() {
    const result = await verifyAction.runForResult(() => verifyAuditChain());
    if (result) setVerification(result);
  }

  function clearFilters() {
    setDraft({ ...DEFAULT_FILTERS });
    setApplied({ ...DEFAULT_FILTERS });
  }

  const columns: TableColumn<AuditLog>[] = [
    {
      header: t("audit.columns.timestamp"),
      cell: (row) => (
        <span className="text-[12.5px] whitespace-nowrap text-body">
          {formatDateTime(row.occurred_at, locale)}
        </span>
      ),
    },
    {
      header: t("audit.columns.actor"),
      cell: (row) => (
        <div className="min-w-0">
          <span className="block text-[12.5px] text-body">
            {row.actor_role ?? "—"}
          </span>
          {row.actor_id ? (
            <span
              className="mt-0.5 block max-w-[160px] truncate font-mono text-[11px] text-faint"
              title={row.actor_id}
            >
              {row.actor_id}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      header: t("audit.columns.action"),
      cell: (row) => (
        <span className="font-mono text-[12px] font-semibold whitespace-nowrap text-strong">
          {row.action}
        </span>
      ),
    },
    {
      header: t("audit.columns.entity"),
      cell: (row) => (
        <div className="min-w-0">
          <span className="block text-[12.5px] whitespace-nowrap text-body">
            {row.entity_type ?? "—"}
          </span>
          {row.entity_id ? (
            <span
              className="mt-0.5 block max-w-[160px] truncate font-mono text-[11px] text-faint"
              title={row.entity_id}
            >
              {row.entity_id}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      header: t("audit.columns.reason"),
      cell: (row) => (
        <span className="block max-w-[240px] text-[12.5px] break-words text-body">
          {row.reason ?? "—"}
        </span>
      ),
    },
    {
      header: t("audit.columns.correlationId"),
      cell: (row) => (
        <span
          className="block max-w-[160px] truncate font-mono text-[11px] text-faint"
          title={row.correlation_id ?? undefined}
        >
          {row.correlation_id ?? "—"}
        </span>
      ),
    },
    {
      header: t("common.actions"),
      align: "right",
      cell: (row) => (
        <ActionButton
          variant="outline"
          size="sm"
          onClick={() => setSelectedLogId(row.id)}
        >
          {t("common.view")}
        </ActionButton>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("audit.title")}
        description={t("audit.subtitle")}
      />

      {sessionLoading ? (
        <LoadingState />
      ) : !canView ? (
        <SectionCard className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-surface-soft text-faint">
            <Lock className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-semibold text-strong">
            {t("audit.permission.title")}
          </h2>
          <p className="max-w-[55ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {t("audit.permission.description")}
          </p>
        </SectionCard>
      ) : (
        <>
          <AuditIntegrityPanel
            canVerify={canVerify}
            canRebuild={canRebuild}
            verification={verification}
            verifying={verifyAction.busy}
            error={verifyAction.error}
            onVerify={() => void verifyChain()}
            onRebuild={() => setRebuildOpen(true)}
          />

          <Toolbar>
            <form
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                setApplied({ ...draft });
              }}
            >
              <TextField
                label={t("audit.filters.action")}
                placeholder={t("audit.filters.actionPlaceholder")}
                value={draft.action}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    action: event.target.value,
                  }))
                }
                maxLength={80}
              />
              <TextField
                label={t("audit.filters.entityType")}
                placeholder={t("audit.filters.entityTypePlaceholder")}
                value={draft.entityType}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    entityType: event.target.value,
                  }))
                }
                maxLength={60}
              />
              <TextField
                label={t("audit.filters.entityId")}
                placeholder={t("audit.filters.entityIdPlaceholder")}
                value={draft.entityId}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    entityId: event.target.value,
                  }))
                }
              />
              <TextField
                label={t("audit.filters.actorId")}
                placeholder={t("audit.filters.actorIdPlaceholder")}
                value={draft.actorId}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    actorId: event.target.value,
                  }))
                }
              />
              <TextField
                label={t("audit.filters.since")}
                type="date"
                value={draft.since}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    since: event.target.value,
                  }))
                }
              />
              <SelectField
                label={t("audit.filters.limit")}
                options={limitOptions}
                value={draft.limit}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    limit: event.target.value,
                  }))
                }
              />
              <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1 xl:col-span-2">
                <ActionButton type="submit" variant="primary">
                  {t("audit.filters.apply")}
                </ActionButton>
                <ActionButton
                  type="button"
                  variant="outline"
                  onClick={clearFilters}
                >
                  {t("audit.filters.clear")}
                </ActionButton>
              </div>
            </form>
          </Toolbar>

          {trail.error && rows.length > 0 ? (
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
                <span>{trail.error.message}</span>
              </p>
              <ActionButton
                variant="outline"
                size="sm"
                onClick={trail.reload}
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

          <ResourceState
            loading={
              trail.loading ||
              (canView && trail.data === null && !trail.error)
            }
            error={trail.error}
            empty={rows.length === 0}
            hasRows={rows.length > 0}
            emptyMessage={t("audit.empty")}
            onRetry={trail.reload}
          >
            <DataTable
              columns={columns}
              rows={rows}
              getRowKey={(row) => row.id}
              minWidth="min-w-[1120px]"
              emptyMessage={t("audit.empty")}
            />
          </ResourceState>

          {selectedLogId ? (
            <AuditLogDetailModal
              key={selectedLogId}
              auditLogId={selectedLogId}
              onClose={() => setSelectedLogId(null)}
            />
          ) : null}

          <AuditRebuildModal
            open={rebuildOpen}
            onClose={() => setRebuildOpen(false)}
            onRebuilt={(result) => {
              verifyAction.clearError();
              setVerification(result);
              trail.reload();
            }}
          />
        </>
      )}
    </div>
  );
}
