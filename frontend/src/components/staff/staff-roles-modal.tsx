"use client";

/**
 * Replace a member's roles — `POST /staff/{id}/roles`.
 *
 * The route takes the **full** set: anything not sent is removed. The
 * dialog therefore reads the member's current roles from
 * `GET /staff/{id}` and the available roles from `GET /roles` when it
 * opens, and sends the complete new selection.
 *
 * Changing a member's roles revokes their sessions on the server, so
 * the dialog says so before saving. The owner's roles cannot be
 * replaced, and the action is not offered for an owner.
 */

import {
  forwardRef,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Modal } from "@/components/inventory/modal";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useAction, useResource } from "@/hooks/use-resource";
import {
  getStaff,
  listRoles,
  setStaffRoles,
  type Role,
  type StaffDetail,
} from "@/lib/api/staff";

type StaffRolesHandle = {
  save: () => Promise<boolean>;
};

type StaffRolesModalProps = {
  memberId: string;
  onClose: () => void;
  /** Called after the roles are saved, so the list can reload. */
  onSaved?: () => void;
};

export function StaffRolesModal({
  memberId,
  onClose,
  onSaved,
}: StaffRolesModalProps) {
  const { t } = useMessages();
  const editor = useRef<StaffRolesHandle>(null);

  const member = useResource<StaffDetail>(() => getStaff(memberId), [memberId]);
  const roles = useResource<Role[]>(() => listRoles(), []);

  const loading = member.loading || roles.loading;
  const error = member.error ?? roles.error ?? null;
  const ready = Boolean(member.data && roles.data);

  return (
    <Modal
      open
      onClose={onClose}
      title={t("staff.assignRoles.title")}
      size="md"
      showSubmit={ready && !member.data?.is_owner && (roles.data?.length ?? 0) > 0}
      onSubmit={() => editor.current?.save() ?? Promise.resolve(false)}
      submitLabel={t("common.save")}
      cancelLabel={t("common.cancel")}
    >
      <ResourceState
        loading={loading}
        error={error}
        empty={!loading && !error && !ready}
        hasRows={ready}
        emptyMessage={t("common.notFound.title")}
        onRetry={() => {
          member.reload();
          roles.reload();
        }}
      >
        {member.data && roles.data ? (
          <StaffRolesForm
            key={member.data.id}
            ref={editor}
            member={member.data}
            roles={roles.data}
            onSaved={onSaved}
          />
        ) : null}
      </ResourceState>
    </Modal>
  );
}

const StaffRolesForm = forwardRef<
  StaffRolesHandle,
  {
    member: StaffDetail;
    roles: Role[];
    onSaved?: () => void;
  }
>(function StaffRolesForm({ member, roles, onSaved }, ref) {
  const { t } = useMessages();
  const { busy, error, run } = useAction();

  const [selected, setSelected] = useState<string[]>(() =>
    member.roles.map((role) => role.role_id),
  );

  function toggle(roleId: string) {
    setSelected((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );
  }

  async function save(): Promise<boolean> {
    const failure = await run(() => setStaffRoles(member.id, selected));
    if (failure) return false;

    onSaved?.();
    return true;
  }

  useImperativeHandle(ref, () => ({ save }));

  return (
    <div>
      <p className="text-[12.5px] leading-relaxed text-body">
        {t("staff.assignRoles.description")}
      </p>
      <p className="mt-1.5 text-[12px] text-faint">
        {t("staff.assignRoles.sessionNote")}
      </p>

      {member.is_owner ? (
        <p className="mt-3 rounded-md border border-info/25 bg-info/10 px-3 py-2 text-[12px] text-info">
          {t("staff.assignRoles.ownerLocked")}
        </p>
      ) : null}

      <div className="mt-4">
        {roles.length === 0 ? (
          <p className="text-[12.5px] text-faint">
            {t("staff.assignRoles.empty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {roles.map((role) => (
              <li key={role.id}>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-line bg-surface-soft px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={selected.includes(role.id)}
                    disabled={member.is_owner}
                    onChange={() => toggle(role.id)}
                    className="mt-0.5 size-4 cursor-pointer rounded-sm border border-line-strong bg-panel accent-brand-strong disabled:cursor-not-allowed"
                  />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-medium text-strong">
                      {role.name}
                    </span>
                    <span className="mt-0.5 block font-mono text-[10.5px] text-faint">
                      {role.role_key}
                      {role.is_active ? "" : ` · ${t("common.inactive")}`}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error ? (
        <p className="mt-3 text-[12px] text-negative" role="alert">
          {error.message}
        </p>
      ) : null}

      {busy ? (
        <p className="mt-3 text-[12px] text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : null}
    </div>
  );
});
