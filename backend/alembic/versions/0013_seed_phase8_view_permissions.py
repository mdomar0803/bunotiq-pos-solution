"""Phase 8: seed the role-catalogue view permission.

**The gap this closes.** Phase 8's security review added
`settings.view_roles` — reading the roles and the permission catalogue —
to the canonical catalogue (`app/core/permissions.py`). It is enforced by
`routers/roles.py`, and the Administrator and the Manager hold it in
`ROLE_SEEDS`.

But no migration ever **wrote it into the `permissions` table**, so the
guard resolved to a permission row that did not exist. The permission
dependency checks the staff member's grants, and the Administrator's
grant for a key that is not in the `permissions` table was never created
either — the grant rows join through `permissions.id`. The right was
documented in the catalogue and unenforced in the database.

**Why the fix is a seed, not a change to the routers.** The router is
correct: reading the role catalogue is a right in its own right, not a
side effect of changing a role. The catalogue is correct too. What was
missing is the third step — the table the catalogue is supposed to be
seeded into.

**The seed is idempotent and validated**, exactly as `0002`, `0006` and
`0011` were: the key must exist in the catalogue or the migration raises,
and every write is an upsert. The grants follow `ROLE_SEEDS`, so a role
that holds the key in the catalogue holds it in the database afterwards.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
#
# The id is **26 characters**, because `alembic_version.version_num` is a
# `varchar(32)` and a longer id fails the migration with a `DataError`
# when Alembic tries to write it — the revision is applied but the
# version stamp is not, which leaves the database claiming to be behind.
revision: str = "0013_seed_view_permissions"
down_revision: str | Sequence[str] | None = "0012_receipt_paper_settings"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

#: The permission Phase 8 added to the catalogue but never seeded.
PERMISSION_KEYS: tuple[str, ...] = ("settings.view_roles",)


def upgrade() -> None:
    """Seed the permission and the grants that follow from it."""
    from app.core.permissions import PERMISSION_SPECS, ROLE_SEEDS

    specs = {spec.key: spec for spec in PERMISSION_SPECS}
    missing = [key for key in PERMISSION_KEYS if key not in specs]
    if missing:
        raise RuntimeError(
            f"The permission(s) {', '.join(missing)} are not in the catalogue."
        )

    connection = op.get_bind()

    for key in PERMISSION_KEYS:
        spec = specs[key]
        connection.execute(
            sa.text(
                """
                INSERT INTO permissions (
                    permission_key, group_key, label, description, is_sensitive
                )
                VALUES (
                    :permission_key, :group_key, :label, :description, :is_sensitive
                )
                ON CONFLICT (permission_key) DO UPDATE SET
                    group_key = EXCLUDED.group_key,
                    label = EXCLUDED.label,
                    description = EXCLUDED.description,
                    is_sensitive = EXCLUDED.is_sensitive
                """
            ),
            {
                "permission_key": spec.key,
                "group_key": spec.group_key,
                "label": spec.label,
                "description": spec.description,
                "is_sensitive": spec.is_sensitive,
            },
        )

    for role_key, role_permissions in ROLE_SEEDS.items():
        held = [key for key in PERMISSION_KEYS if key in role_permissions]
        if not held:
            continue
        connection.execute(
            sa.text(
                """
                INSERT INTO role_permissions (role_id, permission_id, granted_at)
                SELECT r.id, p.id, now()
                FROM roles r
                JOIN permissions p ON p.permission_key = ANY(:permission_keys)
                WHERE r.role_key = :role_key
                ON CONFLICT (role_id, permission_id) DO NOTHING
                """
            ),
            {"role_key": role_key, "permission_keys": held},
        )


def downgrade() -> None:
    """Remove the grants and the permission."""
    connection = op.get_bind()

    connection.execute(
        sa.text(
            """
            DELETE FROM role_permissions
            WHERE permission_id IN (
                SELECT id FROM permissions WHERE permission_key = ANY(:permission_keys)
            )
            """
        ),
        {"permission_keys": list(PERMISSION_KEYS)},
    )

    connection.execute(
        sa.text("DELETE FROM permissions WHERE permission_key = ANY(:permission_keys)"),
        {"permission_keys": list(PERMISSION_KEYS)},
    )
