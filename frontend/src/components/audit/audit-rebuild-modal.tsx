"use client";

/**
 * The chain-rebuild confirmation.
 *
 * A rebuild rewrites the hashes over the rows as they stand. It is
 * recorded in the audit trail as `audit.chain_rebuilt`, and the server
 * requires a reason of at least 8 characters. The submit button stays
 * disabled until the reason meets that minimum.
 */

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { TextAreaField } from "@/components/inventory/modal-fields";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction } from "@/hooks/use-resource";
import { useFormReset } from "@/hooks/use-form-reset";
import {
  rebuildAuditChain,
  type AuditVerifyResponse,
} from "@/lib/api/audit";

const MIN_REASON_LENGTH = 8;
const MAX_REASON_LENGTH = 500;

type AuditRebuildModalProps = {
  open: boolean;
  onClose: () => void;
  onRebuilt: (result: AuditVerifyResponse) => void;
};

export function AuditRebuildModal({
  open,
  onClose,
  onRebuilt,
}: AuditRebuildModalProps) {
  const { t } = useMessages();
  const { busy, error, runForResult } = useAction();
  const { key } = useFormReset(open);

  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const valid =
    trimmed.length >= MIN_REASON_LENGTH &&
    trimmed.length <= MAX_REASON_LENGTH;

  async function save(): Promise<boolean | void> {
    if (!valid) return false;

    const result = await runForResult(() =>
      rebuildAuditChain({ reason: trimmed }),
    );
    if (!result) return false;

    onRebuilt(result);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("audit.rebuild.title")}
      size="md"
      onSubmit={save}
      submitLabel={t("audit.rebuild.submit")}
      submitDisabled={!valid || busy}
      cancelLabel={t("common.cancel")}
    >
      <div key={key}>
        <div className="flex items-start gap-3 rounded-md border border-warning/25 bg-warning/[0.06] px-3.5 py-3">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-warning"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <p className="text-[12.5px] leading-relaxed text-body">
            {t("audit.rebuild.warning")}
          </p>
        </div>

        <div className="mt-4">
          <TextAreaField
            label={t("audit.rebuild.reason")}
            placeholder={t("audit.rebuild.reasonPlaceholder")}
            rows={4}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={MAX_REASON_LENGTH}
            data-autofocus
          />
          <p className="mt-1.5 text-[11.5px] text-faint">
            {t("audit.rebuild.reasonHint")}
          </p>
          {reason.length > 0 && !valid ? (
            <p className="mt-1.5 text-[12px] text-negative" role="alert">
              {t("audit.rebuild.invalidReason")}
            </p>
          ) : null}
        </div>

        {error ? (
          <p
            className="mt-3 rounded-md border border-negative/25 bg-negative/[0.05] px-3 py-2 text-[12.5px] text-negative"
            role="alert"
          >
            {error.message}
          </p>
        ) : null}

        {busy ? (
          <p className="mt-3 text-[12px] text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
