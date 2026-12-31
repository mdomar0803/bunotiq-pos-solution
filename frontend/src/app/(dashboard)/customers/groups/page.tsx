"use client";

/**
 * The customer-groups page.
 *
 * The groups come from `GET /customer-groups`, and the **default**
 * group is the one a new customer joins. The page marks it, so a
 * manager can see at a glance which group the till will apply when no
 * group is chosen.
 *
 * Reading the list uses `customers.view_customers`; creating or editing
 * a group uses `customers.manage_groups`.
 */

import { useMemo, useState } from "react";
import { Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Toolbar, SearchField } from "@/components/inventory/toolbar";
import { CustomerStat } from "@/components/customers/customer-stat";
import { CustomerGroupCard } from "@/components/customers/customer-group-card";
import { AddGroupModal } from "@/components/customers/add-group-modal";
import { SectionCard } from "@/components/dashboard/section-card";
import { LoadingState, ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import { listCustomerGroups, type CustomerGroup } from "@/lib/api/customers";
import { formatDiscountPercent } from "@/lib/format";

export default function CustomerGroupsPage() {
  const { t } = useMessages();
  const { loading: sessionLoading, can } = useSession();

  const canViewCustomers = can("customers.view_customers");
  const canManageGroups = can("customers.manage_groups");

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerGroup | null>(null);

  const groups = useResource<CustomerGroup[] | null>(
    () =>
      canViewCustomers
        ? listCustomerGroups({ include_inactive: true })
        : Promise.resolve(null),
    [canViewCustomers],
  );

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    const all = groups.data ?? [];
    if (!term) return all;

    return all.filter(
      (group) =>
        group.name.toLowerCase().includes(term) ||
        group.code.toLowerCase().includes(term),
    );
  }, [groups.data, query]);

  const all = groups.data ?? [];

  // The average is over the **active** groups — an inactive group
  // applies no discount and would drag the figure down.
  const active = all.filter((group) => group.is_active);
  const averageDiscount =
    active.length === 0
      ? "0.0000"
      : (
          active.reduce(
            (sum, group) => sum + Number(group.discount_percent),
            0,
          ) / active.length
        ).toFixed(4);

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("customerGroups.title")}
        description={t("customerGroups.subtitle")}
        actions={
          canManageGroups ? (
            <ActionButton
              variant="primary"
              onClick={() => {
                setEditing(null);
                setAddOpen(true);
              }}
            >
              <Plus className="size-4" strokeWidth={2.2} />
              {t("customerGroups.add")}
            </ActionButton>
          ) : undefined
        }
      />

      {sessionLoading ? (
        <LoadingState />
      ) : !canViewCustomers ? (
        <SectionCard className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <span className="grid size-10 place-items-center rounded-full bg-surface-soft text-faint">
            <Lock className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-semibold text-strong">
            {t("customerGroups.permission.title")}
          </h2>
          <p className="max-w-[55ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {t("customerGroups.permission.description")}
          </p>
        </SectionCard>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <CustomerStat label={t("customerGroups.title")} value={all.length} />
            <CustomerStat
              label={t("common.active")}
              value={active.length}
              tone="positive"
            />
            <CustomerStat
              label={t("customerGroups.discount")}
              value={formatDiscountPercent(averageDiscount)}
              tone="brand"
            />
          </div>

          <Toolbar>
            <SearchField
              placeholder={t("common.search")}
              value={query}
              onChange={setQuery}
              ariaLabel={t("common.search")}
            />
          </Toolbar>

          <ResourceState
            loading={
              groups.loading ||
              (canViewCustomers && groups.data === null && !groups.error)
            }
            error={groups.error}
            empty={rows.length === 0}
            hasRows={rows.length > 0}
            emptyMessage={t("customerGroups.empty")}
            onRetry={groups.reload}
          >
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((group) => (
                <CustomerGroupCard
                  key={group.id}
                  group={group}
                  onEdit={
                    canManageGroups
                      ? () => {
                          setEditing(group);
                          setAddOpen(true);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          </ResourceState>

          <AddGroupModal
            open={addOpen}
            editing={editing}
            onClose={() => {
              setAddOpen(false);
              setEditing(null);
            }}
            onSaved={groups.reload}
          />
        </>
      )}
    </div>
  );
}
