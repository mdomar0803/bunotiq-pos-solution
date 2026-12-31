"use client";

/**
 * Two-factor authentication for the signed-in staff member.
 *
 * **The server owns the state.** Whether 2FA is on is read from
 * `GET /staff/me`, the enrolment secret and recovery codes come from
 * `POST /auth/2fa/enrol`, and only `POST /auth/2fa/verify` turns it on.
 * The recovery codes are shown once, in the enrolment dialog, and are
 * never written to storage.
 */

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Loader2,
  Shield,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { StatusBadge } from "@/components/inventory/status-badge";
import { Modal } from "@/components/inventory/modal";
import { PasswordField } from "@/components/settings/password-field";
import { SettingsSection } from "@/components/settings/settings-section";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import {
  disableTwoFactor,
  enrolTwoFactor,
  verifyTwoFactor,
  type TwoFactorEnrol,
} from "@/lib/api/auth";
import { getOwnProfile, type StaffProfile } from "@/lib/api/staff";

export function TwoFactorSection() {
  const { t } = useMessages();
  const profile = useResource<StaffProfile>(() => getOwnProfile(), []);
  const enrolmentAction = useAction();

  const [enrolment, setEnrolment] = useState<TwoFactorEnrol | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const enabled = profile.data?.two_factor_enabled ?? false;

  async function startEnrolment() {
    setNotice(null);
    const result = await enrolmentAction.runForResult(() =>
      enrolTwoFactor(),
    );

    if (result) setEnrolment(result);
  }

  function handleEnabled() {
    setNotice(t("settings.security.twoFactor.enabledMessage"));
    profile.reload();
  }

  function handleDisabled() {
    setNotice(t("settings.security.twoFactor.disabledMessage"));
    profile.reload();
  }

  return (
    <>
      <SettingsSection
        title={t("settings.security.twoFactor.title")}
        description={t("settings.security.twoFactor.detail")}
        icon={Shield}
      >
        {profile.error ? (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-negative/25 bg-negative/[0.05] px-3 py-2.5"
          >
            <p className="flex items-center gap-1.5 text-[12.5px] text-negative">
              <TriangleAlert
                className="size-3.5 shrink-0"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              {profile.error.message}
            </p>
            <ActionButton
              variant="outline"
              size="sm"
              onClick={profile.reload}
            >
              {t("common.retry")}
            </ActionButton>
          </div>
        ) : null}

        {profile.loading && !profile.data ? (
          <p
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 text-[12.5px] text-muted-foreground"
          >
            <Loader2
              className="size-4 animate-spin"
              strokeWidth={2}
              aria-hidden="true"
            />
            {t("common.loading")}
          </p>
        ) : null}

        {profile.data ? (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <StatusBadge tone={enabled ? "positive" : "neutral"}>
                {enabled
                  ? t("settings.security.twoFactor.statusEnabled")
                  : t("settings.security.twoFactor.statusDisabled")}
              </StatusBadge>

              <p className="mt-2 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
                {enabled
                  ? t("settings.security.twoFactor.enabledDetail")
                  : t("settings.security.twoFactor.disabledDetail")}
              </p>
            </div>

            {enabled ? (
              <ActionButton
                variant="outline"
                onClick={() => {
                  setNotice(null);
                  setDisableOpen(true);
                }}
                disabled={profile.loading}
              >
                <Shield className="size-4" strokeWidth={1.9} aria-hidden="true" />
                {t("settings.security.twoFactor.disable")}
              </ActionButton>
            ) : (
              <ActionButton
                variant="primary"
                onClick={startEnrolment}
                disabled={enrolmentAction.busy || profile.loading}
              >
                {enrolmentAction.busy ? (
                  <Loader2
                    className="size-4 animate-spin"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldCheck
                    className="size-4"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                )}
                {t("settings.security.twoFactor.setup")}
              </ActionButton>
            )}
          </div>
        ) : null}

        {enrolmentAction.error ? (
          <p role="alert" className="mt-4 text-[12.5px] text-negative">
            {enrolmentAction.error.code === "unknown"
              ? t("settings.security.twoFactor.startError")
              : enrolmentAction.error.message}
          </p>
        ) : null}

        {notice ? (
          <p role="status" className="mt-4 text-[12.5px] text-positive">
            {notice}
          </p>
        ) : null}
      </SettingsSection>

      {enrolment ? (
        <EnrolWizard
          enrolment={enrolment}
          onClose={() => setEnrolment(null)}
          onEnabled={handleEnabled}
        />
      ) : null}

      {disableOpen ? (
        <DisableTwoFactorModal
          onClose={() => setDisableOpen(false)}
          onDisabled={handleDisabled}
        />
      ) : null}
    </>
  );
}

function EnrolWizard({
  enrolment,
  onClose,
  onEnabled,
}: {
  enrolment: TwoFactorEnrol;
  onClose: () => void;
  onEnabled: () => void;
}) {
  const { t } = useMessages();
  const { busy, error, clearError, run } = useAction();
  const [code, setCode] = useState("");

  const qrSrc = `data:image/png;base64,${enrolment.qr_payload}`;
  const recoveryText = enrolment.recovery_codes.join("\n");

  async function submit(): Promise<boolean> {
    if (busy || code.length !== 6) return false;

    const failure = await run(() => verifyTwoFactor({ code }));
    if (failure) return false;

    onEnabled();
    return true;
  }

  function downloadRecoveryCodes() {
    const blob = new Blob([`${recoveryText}\n`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = t("settings.security.twoFactor.recovery.filename");
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const errorMessage = error
    ? error.code === "auth.two_factor_invalid"
      ? t("settings.security.twoFactor.enrol.invalidCode")
      : error.code === "unknown"
        ? t("settings.security.twoFactor.enrol.verifyError")
        : error.message
    : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("settings.security.twoFactor.enrol.title")}
      size="md"
      onSubmit={submit}
      submitLabel={t("settings.security.twoFactor.enrol.verify")}
      submitIcon={
        busy ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={2} />
        ) : (
          <ShieldCheck className="size-4" strokeWidth={1.9} />
        )
      }
      submitDisabled={busy || code.length !== 6}
      cancelLabel={t("common.cancel")}
    >
      <div className="flex flex-col items-center gap-3 rounded-md border border-line bg-panel-raised p-4 text-center">
        {/* The QR payload is a base64 PNG from the server, not a remote URL. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrSrc}
          alt={t("settings.security.twoFactor.qrAlt")}
          width={184}
          height={184}
          className="size-[184px] rounded-sm bg-white p-2"
        />
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          {t("settings.security.twoFactor.enrol.detail")}
        </p>
      </div>

      <div className="rounded-md border border-line bg-panel-raised p-3">
        <p className="text-[12.5px] font-medium text-body">
          {t("settings.security.twoFactor.provisioningUri")}
        </p>
        <div className="mt-2 flex flex-wrap items-start gap-2">
          <code className="min-w-0 flex-1 rounded-sm border border-line-soft bg-panel px-2.5 py-2 font-mono text-[11.5px] break-all text-body">
            {enrolment.provisioning_uri}
          </code>
          <CopyButton
            value={enrolment.provisioning_uri}
            label={t("common.copy")}
          />
        </div>
      </div>

      <div className="rounded-md border border-line bg-panel-raised p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12.5px] font-medium text-body">
            {t("settings.security.twoFactor.recovery.title")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              value={recoveryText}
              label={t("settings.security.twoFactor.recovery.copy")}
            />
            <ActionButton
              variant="outline"
              size="sm"
              onClick={downloadRecoveryCodes}
            >
              <Download
                className="size-3.5"
                strokeWidth={2}
                aria-hidden="true"
              />
              {t("settings.security.twoFactor.recovery.download")}
            </ActionButton>
          </div>
        </div>

        <p className="mt-2 flex items-start gap-2 text-[12px] leading-relaxed text-warning">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          {t("settings.security.twoFactor.recovery.warning")}
        </p>

        <ul className="mt-3 grid grid-cols-2 gap-1.5 font-mono text-[12.5px] text-strong sm:grid-cols-5">
          {enrolment.recovery_codes.map((recoveryCode) => (
            <li
              key={recoveryCode}
              className="rounded-sm border border-line-soft bg-panel px-2 py-1 text-center"
            >
              {recoveryCode}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <label className="block text-[12.5px] font-medium text-body">
          <span>{t("settings.security.twoFactor.enrol.codeLabel")}</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, ""));
              if (error) clearError();
            }}
            placeholder={t("settings.security.twoFactor.enrol.codePlaceholder")}
            aria-describedby="two-factor-code-hint"
            data-autofocus
            className="mt-2 h-11 w-full rounded-md border border-line bg-surface-input px-3.5 text-[13px] tracking-[0.2em] text-foreground transition-colors placeholder:tracking-normal placeholder:text-faint focus:border-brand-strong/50 focus:ring-2 focus:ring-brand/12 focus:outline-none"
          />
        </label>
        <p
          id="two-factor-code-hint"
          className="mt-1.5 text-[11.5px] text-faint"
        >
          {t("settings.security.twoFactor.enrol.codeHint")}
        </p>
      </div>

      {errorMessage ? (
        <p role="alert" className="text-[12.5px] text-negative">
          {errorMessage}
        </p>
      ) : null}

      <p className="text-[11.5px] leading-relaxed text-faint">
        {t("settings.security.twoFactor.enrol.cancelHint")}
      </p>
    </Modal>
  );
}

function DisableTwoFactorModal({
  onClose,
  onDisabled,
}: {
  onClose: () => void;
  onDisabled: () => void;
}) {
  const { t } = useMessages();
  const { busy, error, clearError, run } = useAction();
  const [currentPassword, setCurrentPassword] = useState("");

  async function submit(): Promise<boolean> {
    if (busy || !currentPassword) return false;

    const failure = await run(() =>
      disableTwoFactor({ current_password: currentPassword }),
    );
    if (failure) return false;

    onDisabled();
    return true;
  }

  const errorMessage = error
    ? error.code === "auth.invalid_credentials"
      ? t("settings.security.twoFactor.disable.invalidPassword")
      : error.code === "unknown"
        ? t("settings.security.twoFactor.disable.error")
        : error.message
    : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("settings.security.twoFactor.disable.title")}
      size="sm"
      onSubmit={submit}
      submitLabel={t("settings.security.twoFactor.disable.submit")}
      submitIcon={
        busy ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={2} />
        ) : (
          <Shield className="size-4" strokeWidth={1.9} />
        )
      }
      submitDisabled={busy || currentPassword.length === 0}
      cancelLabel={t("common.cancel")}
    >
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        {t("settings.security.twoFactor.disable.detail")}
      </p>

      <PasswordField
        label={t("settings.security.twoFactor.disable.password")}
        autoComplete="current-password"
        value={currentPassword}
        onChange={(value) => {
          setCurrentPassword(value);
          if (error) clearError();
        }}
      />

      {errorMessage ? (
        <p role="alert" className="text-[12.5px] text-negative">
          {errorMessage}
        </p>
      ) : null}
    </Modal>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useMessages();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setFailed(true);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ActionButton variant="outline" size="sm" onClick={copy}>
        {copied ? (
          <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" strokeWidth={2} aria-hidden="true" />
        )}
        {copied ? t("common.copied") : label}
      </ActionButton>
      {failed ? (
        <span role="alert" className="text-[11.5px] text-negative">
          {t("settings.security.twoFactor.copyError")}
        </span>
      ) : null}
    </span>
  );
}
