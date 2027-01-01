"use client";

/**
 * One staff member, in full — `GET /staff/{id}`.
 *
 * The list row is a summary and carries no roles, so the detail is
 * fetched when the dialog opens. Actions are offered here for the moves
 * the page can make: edit, assign roles and reset the password. The
 * owner's roles cannot be replaced by the server, so that action is not
 * offered for an owner account.
 */

import { Pencil, Shield, UserCog } from "lucide-react";
import { Modal } from "@/components/inventory/modal";
import { StatusBadge } from "@/components/inventory/status-badge";
import { ActionButton } from "@/components/ui/action-button";
import { ResourceState } from "@/components/ui/resource-state";
import {
  DetailCard,
  InfoField,
} from "@/components/prescriptions/detail-card";
import { useMessages } from "@/components/i18n/message-provider";
import { useResource } from "@/hooks/use-resource";
import { getStaff, type StaffDetail } from "@/lib/api/staff";
import { formatDateTime } from "@/lib/format";

const statusTones: Record<string, "positive" | "neutral" | "negative"> = {
  active: "positive",
  inactive: "neutral",
  disabled: "negative",
};

type StaffDetailModalProps = {
  memberId: string;
  onClose: () => void;
  onEdit?: (member: StaffDetail) => void;
  onAssignRoles?: (member: StaffDetail) => void;
  onResetPassword?: (member: StaffDetail) => void;
};

export function StaffDetailModal({
  memberId,
  onClose,
  onEdit,
  onAssignRoles,
  onResetPassword,
}: StaffDetailModalProps) {
  const { t, locale } = useMessages();

  const member = useResource<StaffDetail>(() => getStaff(memberId), [memberId]);
  const data = member.data;

  return (
    <Modal
      open
      onClose={onClose}
      title={t("staff.detail.title")}
      size="lg"
      showSubmit={false}
      cancelLabel={t("common.close")}
    >
      <ResourceState
        loading={member.loading}
        error={member.error}
        empty={!member.loading && !member.error && !data}
        hasRows={Boolean(data)}
        emptyMessage={t("common.notFound.title")}
        onRetry={member.reload}
      >
        {data ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] font-semibold text-strong">
                {data.staff_code}
              </span>
              <StatusBadge tone={statusTones[data.status] ?? "neutral"}>
                {t(`staff.status.${data.status}`) || data.status}
              </StatusBadge>
              {data.is_owner ? (
                <StatusBadge tone="info">
                  {t("staff.detail.owner")}
                </StatusBadge>
              ) : null}
            </div>

            <DetailCard title={t("staff.detail.profile")}>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <InfoField label={t("common.name")} value={data.full_name} />
                <InfoField label={t("common.email")} value={data.email} />
                <InfoField
                  label={t("staff.detail.username")}
                  value={data.username ?? "—"}
                />
                <InfoField
                  label={t("common.phone")}
                  value={data.phone ?? "—"}
                />
                <InfoField
                  label={t("profile.language")}
                  value={
                    t(`profile.language.${data.language}`) || data.language
                  }
                />
                <InfoField
                  label={t("staff.detail.lastLogin")}
                  value={
                    data.last_login_at
                      ? formatDateTime(data.last_login_at, locale)
                      : t("staff.detail.never")
                  }
                />
                <InfoField
                  label={t("staff.detail.twoFactor")}
                  value={
                    data.two_factor_enabled ? t("common.yes") : t("common.no")
                  }
                />
                <InfoField
                  label={t("staff.detail.mustChangePassword")}
                  value={
                    data.must_change_password
                      ? t("common.yes")
                      : t("common.no")
                  }
                />
                <InfoField
                  label={t("common.createdAt")}
                  value={formatDateTime(data.created_at, locale)}
                />
                <InfoField
                  label={t("common.updatedAt")}
                  value={formatDateTime(data.updated_at, locale)}
                />
              </dl>

              {data.is_owner ? (
                <p className="mt-4 text-[12px] text-muted-foreground">
                  {t("staff.detail.ownerRolesLocked")}
                </p>
              ) : null}
            </DetailCard>

            <DetailCard title={t("staff.detail.roles")}>
              {data.roles.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {data.roles.map((role) => (
                    <li
                      key={role.role_id}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-soft px-2 py-1 text-[12px] font-medium text-body"
                    >
                      {role.role_name}
                      <span className="font-mono text-[10.5px] text-faint">
                        {role.role_key}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12.5px] text-faint">
                  {t("staff.detail.noRoles")}
                </p>
              )}
            </DetailCard>

            {onEdit || onAssignRoles || onResetPassword ? (
              <div className="flex flex-wrap items-center gap-2">
                {onEdit ? (
                  <ActionButton
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(data)}
                  >
                    <Pencil className="size-3.5" strokeWidth={1.9} />
                    {t("common.edit")}
                  </ActionButton>
                ) : null}
                {!data.is_owner && onAssignRoles ? (
                  <ActionButton
                    variant="outline"
                    size="sm"
                    onClick={() => onAssignRoles(data)}
                  >
                    <Shield className="size-3.5" strokeWidth={1.9} />
                    {t("staff.assignRoles.title")}
                  </ActionButton>
                ) : null}
                {onResetPassword ? (
                  <ActionButton
                    variant="outline"
                    size="sm"
                    onClick={() => onResetPassword(data)}
                  >
                    <UserCog className="size-3.5" strokeWidth={1.9} />
                    {t("staff.resetPassword.title")}
                  </ActionButton>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </ResourceState>
    </Modal>
  );
}
