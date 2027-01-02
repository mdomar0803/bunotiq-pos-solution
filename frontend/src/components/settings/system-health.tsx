"use client";

/**
 * The API's liveness and readiness.
 *
 * `/health` answers whether the process is up; `/readiness` touches the
 * database and reports whether the schema matches. Both are public, and a
 * `503` readiness answer is a **valid degraded status** — the body names
 * the failing dependency, so it is rendered as status rather than as a
 * generic request failure.
 */

import type { ReactNode } from "react";
import { CircleCheck, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import {
  fetchHealth,
  fetchReadiness,
  type HealthResponse,
  type ReadinessResponse,
} from "@/lib/api/system";
import { formatDateTime } from "@/lib/format";

type SystemHealthSnapshot = {
  health: HealthResponse | null;
  healthError: string | null;
  readiness: ReadinessResponse | null;
  readinessError: string | null;
  checkedAt: string;
};

type Tone = "positive" | "negative" | "warning" | "neutral";

function failureMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function statusLabel(t: (key: string) => string, value: string): string {
  if (value === "ok") return t("settings.system.health.status.ok");
  if (value === "unavailable") {
    return t("settings.system.health.status.unavailable");
  }
  if (value === "mismatch") return t("settings.system.health.status.mismatch");
  return value;
}

function dependencyLabel(t: (key: string) => string, key: string): string {
  if (key === "database") {
    return t("settings.system.health.dependency.database");
  }
  if (key === "schema") return t("settings.system.health.dependency.schema");
  return key;
}

function ToneText({
  tone,
  children,
}: {
  tone: Tone;
  children: ReactNode;
}) {
  const colour =
    tone === "positive"
      ? "text-positive"
      : tone === "negative"
        ? "text-negative"
        : tone === "warning"
          ? "text-warning"
          : "text-faint";

  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-semibold ${colour}`}>
      {children}
    </span>
  );
}

export function SystemHealth() {
  const { t, locale } = useMessages();

  const status = useResource<SystemHealthSnapshot>(async () => {
    const [healthResult, readinessResult] = await Promise.allSettled([
      fetchHealth(),
      fetchReadiness(),
    ]);

    return {
      health:
        healthResult.status === "fulfilled" ? healthResult.value : null,
      healthError:
        healthResult.status === "rejected"
          ? failureMessage(healthResult.reason, t("settings.system.health.error"))
          : null,
      readiness:
        readinessResult.status === "fulfilled"
          ? readinessResult.value
          : null,
      readinessError:
        readinessResult.status === "rejected"
          ? failureMessage(
              readinessResult.reason,
              t("settings.system.health.error"),
            )
          : null,
      checkedAt: new Date().toISOString(),
    };
  }, []);

  if (status.loading && !status.data) {
    return (
      <div
        className="rounded-md border border-line-soft bg-surface-soft p-3"
        role="status"
      >
        <p className="flex items-center gap-2 text-[12.5px] text-faint">
          <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
          {t("settings.system.health.loading")}
        </p>
      </div>
    );
  }

  if (!status.data) {
    return (
      <div
        className="rounded-md border border-negative/25 bg-negative/10 p-3"
        role="alert"
      >
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-negative">
          <TriangleAlert className="size-3.5 shrink-0" strokeWidth={2.2} />
          {t("settings.system.health.error")}
        </p>
        {status.error ? (
          <p className="mt-1.5 text-[12px] text-subtle">{status.error.message}</p>
        ) : null}
        <div className="mt-3">
          <ActionButton variant="outline" size="sm" onClick={status.reload}>
            {t("common.retry")}
          </ActionButton>
        </div>
      </div>
    );
  }

  const snapshot = status.data;
  const dependencies = snapshot.readiness?.dependencies ?? {};
  const failingEntries = Object.entries(dependencies).filter(
    ([, value]) => value !== "ok",
  );

  const apiOk =
    !snapshot.healthError && snapshot.health?.status === "ok";
  const readinessOk =
    !snapshot.readinessError && snapshot.readiness?.status === "ok";
  const bothFailed = Boolean(snapshot.healthError && snapshot.readinessError);
  const overall = bothFailed ? "unreachable" : apiOk && readinessOk ? "ok" : "degraded";
  const checkedAt = formatDateTime(snapshot.checkedAt, locale);

  const failingText = failingEntries
    .map(([key, value]) =>
      t("settings.system.health.failingDependency", {
        dependency: dependencyLabel(t, key),
        status: statusLabel(t, value),
      }),
    )
    .join(", ");

  const apiValue = snapshot.healthError
    ? t("settings.system.health.status.error")
    : snapshot.health
      ? statusLabel(t, snapshot.health.status)
      : t("settings.system.health.status.notReported");
  const apiTone: Tone = snapshot.healthError
    ? "negative"
    : snapshot.health?.status === "ok"
      ? "positive"
      : "negative";

  const databaseCode = dependencies.database;
  const databaseValue = snapshot.readinessError
    ? t("settings.system.health.status.error")
    : databaseCode
      ? statusLabel(t, databaseCode)
      : t("settings.system.health.status.notReported");
  const databaseTone: Tone = snapshot.readinessError
    ? "negative"
    : databaseCode === "ok"
      ? "positive"
      : databaseCode
        ? "negative"
        : "neutral";

  const schemaMismatch = dependencies.schema === "mismatch";
  const schemaValue = snapshot.readinessError
    ? t("settings.system.health.status.error")
    : schemaMismatch
      ? t("settings.system.health.status.mismatch")
      : t("settings.system.health.status.ok");
  const schemaTone: Tone = snapshot.readinessError
    ? "negative"
    : schemaMismatch
      ? "negative"
      : "positive";

  return (
    <div className="rounded-md border border-line-soft bg-surface-soft p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-strong">
            {t("settings.system.health.title")}
          </p>
          <p className="mt-0.5 text-[11.5px] text-faint">
            {t("settings.system.health.lastChecked", { time: checkedAt })}
          </p>
        </div>

        <ActionButton
          variant="outline"
          size="sm"
          onClick={status.reload}
          disabled={status.loading}
        >
          <RefreshCw
            className={status.loading ? "size-3.5 animate-spin" : "size-3.5"}
            strokeWidth={2}
          />
          {t("settings.system.health.refresh")}
        </ActionButton>
      </div>

      <div
        className={
          overall === "ok"
            ? "mt-3 rounded-md border border-line-soft bg-surface p-2.5"
            : "mt-3 rounded-md border border-negative/25 bg-negative/10 p-2.5"
        }
        role={overall === "ok" ? "status" : "alert"}
      >
        <p
          className={
            overall === "ok"
              ? "flex items-center gap-1.5 text-[12px] font-semibold text-positive"
              : "flex items-center gap-1.5 text-[12px] font-semibold text-negative"
          }
        >
          {overall === "ok" ? (
            <CircleCheck className="size-3.5 shrink-0" strokeWidth={2.2} />
          ) : (
            <TriangleAlert className="size-3.5 shrink-0" strokeWidth={2.2} />
          )}
          {t(`settings.system.health.overall.${overall}`)}
        </p>
        {failingText ? (
          <p className="mt-1.5 text-[11.5px] text-subtle">{failingText}</p>
        ) : null}
      </div>

      <dl className="mt-3 grid gap-x-4 gap-y-3 text-[12px] sm:grid-cols-3">
        <div>
          <dt className="text-faint">{t("settings.system.health.api")}</dt>
          <dd className="mt-0.5">
            <ToneText tone={apiTone}>{apiValue}</ToneText>
            {snapshot.healthError ? (
              <span className="mt-0.5 block text-[11.5px] text-subtle">
                {snapshot.healthError}
              </span>
            ) : null}
          </dd>
        </div>

        <div>
          <dt className="text-faint">
            {t("settings.system.health.database")}
          </dt>
          <dd className="mt-0.5">
            <ToneText tone={databaseTone}>{databaseValue}</ToneText>
            {snapshot.readinessError ? (
              <span className="mt-0.5 block text-[11.5px] text-subtle">
                {snapshot.readinessError}
              </span>
            ) : null}
          </dd>
        </div>

        <div>
          <dt className="text-faint">{t("settings.system.health.schema")}</dt>
          <dd className="mt-0.5">
            <ToneText tone={schemaTone}>{schemaValue}</ToneText>
            {snapshot.readinessError ? (
              <span className="mt-0.5 block text-[11.5px] text-subtle">
                {snapshot.readinessError}
              </span>
            ) : null}
          </dd>
        </div>
      </dl>
    </div>
  );
}
