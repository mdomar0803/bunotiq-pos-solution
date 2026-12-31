/**
 * The audit trail.
 *
 * The backend exposes the trail as a **bare list of untyped dicts** —
 * `list[dict[str, Any]]` — because the audit table is deliberately
 * open: a new action is recorded without a schema migration. The
 * frontend types the fields it actually reads and leaves the rest
 * alone.
 *
 * **The trail is append-only.** A row is written when something
 * happens and is never edited, which is what makes it evidence.
 */

import { get, post } from "@/lib/api/client";
import type { IsoDateTime } from "@/lib/api/types";

/** One row of the audit trail. */
export type AuditLog = {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  reason: string | null;
  ip_address: string | null;
  correlation_id: string | null;
  occurred_at: IsoDateTime;
};

/** One break in the audit hash chain. */
export type AuditBreak = {
  /** The audit row where the chain broke. */
  row_id: string;
  /** The hash the row should have followed. */
  expected_prev_hash: string;
  /** The hash the previous row actually carries. */
  actual_prev_hash: string;
  /** The hash the row stores for itself. */
  stored_row_hash: string | null;
  /** The hash recomputed from the row's own contents. */
  computed_row_hash: string;
  /**
   * Why the row broke: `chain_discontinuity`, `row_hash_mismatch`,
   * `chain_head_mismatch` or `unverifiable_payload`.
   */
  reason: string;
};

/** The outcome of verifying the audit hash chain. */
export type AuditVerifyResponse = {
  /** Whether the chain is intact; `false` means tampering or removal. */
  intact: boolean;
  /** How many rows were checked. */
  rows_checked: number;
  /** How many breaks were found. The count is exact. */
  break_count: number;
  /** The first break, if there is one. */
  first_break: AuditBreak | null;
  /** The breaks found, capped at 100. */
  breaks: AuditBreak[];
  /** The chain head the database recorded. */
  chain_head: string | null;
  /** How many rows the database says are in the chain. */
  chain_row_count: number;
};

/** The body of a chain rebuild request. */
export type AuditVerifyRequest = {
  /** Why the chain is being rebuilt; recorded as `audit.chain_rebuilt`. */
  reason: string;
};

/**
 * The audit trail, newest first.
 *
 * The list is deliberately unpaginated and capped by `limit` — it is a
 * screen somebody reads, not a bulk export.
 */
export function listAuditLogs(query?: {
  entity_type?: string;
  entity_id?: string;
  actor_id?: string;
  action?: string;
  since?: IsoDateTime;
  limit?: number;
}): Promise<AuditLog[]> {
  return get<AuditLog[]>("/audit-logs", query);
}

/** Read one audit row. The response is bare, not wrapped. */
export function getAuditLog(auditLogId: string): Promise<AuditLog> {
  return get<AuditLog>(`/audit-logs/${auditLogId}`);
}

/**
 * Verify the audit trail's hash chain.
 *
 * The response is a report, not a page of the trail. It is bare, not
 * wrapped, and needs `audit_logs.verify`.
 */
export function verifyAuditChain(query?: {
  /** Cap how many rows are read; at most 100,000. */
  limit?: number;
}): Promise<AuditVerifyResponse> {
  return get<AuditVerifyResponse>("/audit-logs/verify", query);
}

/**
 * Recompute the chain over the rows as they stand.
 *
 * Needs both `audit_logs.verify` and `audit_logs.view`. The `reason` is
 * at least 8 characters and at most 500, and the rewrite is itself an
 * audited `audit.chain_rebuilt` event. The response is bare, not wrapped.
 */
export function rebuildAuditChain(
  body: AuditVerifyRequest,
): Promise<AuditVerifyResponse> {
  return post<AuditVerifyResponse>("/audit-logs/verify/rebuild", body);
}
