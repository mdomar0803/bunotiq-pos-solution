"use client";

/**
 * The suppliers page.
 *
 * The suppliers come from `GET /suppliers`. The search is done **in the
 * browser** over the page the server returned, so the page shows what
 * the API returned rather than what a local filter decided it should.
 */

import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Toolbar, SearchField } from "@/components/inventory/toolbar";
import { CustomerStat } from "@/components/customers/customer-stat";
import { SupplierCard } from "@/components/purchases/supplier-card";
import { AddSupplierModal } from "@/components/purchases/add-supplier-modal";
import { EditSupplierModal } from "@/components/purchases/edit-supplier-modal";
import { ResourceState } from "@/components/ui/resource-state";
import { useMessages } from "@/components/i18n/message-provider";
import { useSession } from "@/components/auth/session-provider";
import { useResource } from "@/hooks/use-resource";
import { listSuppliers, type Supplier } from "@/lib/api/purchasing";
import { formatCurrency } from "@/lib/format";

export default function SuppliersPage() {
  const { t, locale } = useMessages();
  const { can, loading: sessionLoading } = useSession();

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const canManage = can("purchases.manage_suppliers");

  const suppliers = useResource<Supplier[]>(
    () => (canManage ? listSuppliers({ page_size: 100 }) : Promise.resolve([])),
    [canManage],
  );

  const all = useMemo(() => suppliers.data ?? [], [suppliers.data]);

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return all;

    return all.filter(
      (supplier) =>
        supplier.name.toLowerCase().includes(term) ||
        supplier.supplier_code.toLowerCase().includes(term) ||
        (supplier.contact_person ?? "").toLowerCase().includes(term) ||
        (supplier.email ?? "").toLowerCase().includes(term),
    );
  }, [all, query]);

  const active = all.filter((supplier) => supplier.is_active);
  const totalCreditLimit = active.reduce(
    (sum, supplier) => sum + Number(supplier.credit_limit),
    0,
  );

  if (!sessionLoading && !canManage) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={t("suppliers.title")}
          description={t("suppliers.subtitle")}
        />
        <div className="rounded-lg border border-line bg-panel px-6 py-10 text-center">
          <p className="text-[14px] font-semibold text-strong">
            {t("suppliers.permission.title")}
          </p>
          <p className="mt-1 text-[12.5px] text-body">
            {t("suppliers.permission.description")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("suppliers.title")}
        description={t("suppliers.subtitle")}
        actions={
          <ActionButton variant="primary" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" strokeWidth={2.2} />
            {t("suppliers.add")}
          </ActionButton>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CustomerStat label={t("suppliers.title")} value={all.length} />
        <CustomerStat
          label={t("common.active")}
          value={active.length}
          tone="positive"
        />
        <CustomerStat
          label={t("suppliers.creditLimit")}
          value={formatCurrency(totalCreditLimit, locale)}
          tone="brand"
        />
      </div>

      <Toolbar>
        <SearchField
          placeholder={t("suppliers.searchPlaceholder")}
          value={query}
          onChange={setQuery}
          ariaLabel={t("common.search")}
        />
      </Toolbar>

      <ResourceState
        loading={suppliers.loading}
        error={suppliers.error}
        empty={rows.length === 0}
        hasRows={rows.length > 0}
        emptyMessage={t("suppliers.empty")}
        onRetry={suppliers.reload}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((supplier) => (
            <SupplierCard
              key={supplier.id}
              supplier={supplier}
              onEdit={() => setEditingId(supplier.id)}
            />
          ))}
        </div>
      </ResourceState>

      <AddSupplierModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={suppliers.reload}
      />

      {editingId ? (
        <EditSupplierModal
          supplierId={editingId}
          onClose={() => setEditingId(null)}
          onSaved={suppliers.reload}
        />
      ) : null}
    </div>
  );
}
