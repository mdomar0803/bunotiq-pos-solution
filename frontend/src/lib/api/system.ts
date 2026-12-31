/**
 * What this installation is running.
 *
 * The application version and the schema version are **two different
 * numbers**, and the operator needs both: the first to know which
 * release they are on, the second to know whether the database matches
 * it.
 *
 * The endpoint needs `settings.general_settings`, so it is not on the
 * public health check — a version number tells an attacker which
 * advisories apply to this installation, and the health check needs no
 * session.
 */

import { ApiError, get } from "@/lib/api/client";

/** The process liveness answer. */
export type HealthResponse = {
  status: string;
};

/**
 * The readiness answer.
 *
 * A `503` still carries this body with the failing dependency named —
 * `database: unavailable` or `schema: mismatch` — so it is a degraded
 * state, not a generic failure.
 */
export type ReadinessResponse = {
  status: string;
  dependencies: Record<string, string>;
};

/** The versions, and whether they agree. */
export type SystemVersion = {
  /** The application's version, as semantic versioning. */
  app_version: string;

  /** The revision the live database is stamped with. */
  schema_version: string;

  /** The revision this build of the application expects. */
  expected_schema_version: string;

  /** Whether the two agree. */
  schema_matches: boolean;

  /** A sentence saying which way round they are wrong, when they are. */
  detail: string;
};

type Envelope<T> = { data: T };

/** Read the versions. */
export async function fetchSystemVersion(): Promise<SystemVersion> {
  const body = await get<Envelope<SystemVersion>>("/system/version");
  return body.data;
}

/**
 * Check that the API process is up. Public; no session required.
 *
 * Deliberately does not touch the database — that is what readiness is
 * for.
 */
export function fetchHealth(): Promise<HealthResponse> {
  return get<HealthResponse>("/health");
}

/**
 * Check that the API's dependencies are ready. Public; no session
 * required.
 *
 * A `503` is a valid degraded answer: the body names the failing
 * dependency. It is returned as a readiness result so a status panel
 * can render which dependency is down instead of a generic failure.
 */
export async function fetchReadiness(): Promise<ReadinessResponse> {
  try {
    return await get<ReadinessResponse>("/readiness");
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      const body = error.body as Partial<ReadinessResponse> | null;
      if (
        body &&
        typeof body.status === "string" &&
        body.dependencies &&
        typeof body.dependencies === "object"
      ) {
        return body as ReadinessResponse;
      }
    }
    throw error;
  }
}
