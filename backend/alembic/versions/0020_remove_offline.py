"""Remove the offline-first architecture from an existing database.

Revision ID: 0020_remove_offline
Revises: 0019_integer_quantities
Create Date: 2026-12-30

The application now runs online only. This migration removes the offline
sync tables, device trust tables, device/sync permissions and the
offline-specific columns retained by older databases. Fresh databases are
already created without them by the edited historical migrations; every
statement here is defensive so the migration is safe on both paths.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0020_remove_offline"
down_revision: str | Sequence[str] | None = "0019_integer_quantities"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_OFFLINE_PERMISSION_KEYS: tuple[str, ...] = (
    "sync.push",
    "sync.pull",
    "sync.view_conflicts",
    "sync.resolve_conflicts",
    "devices.view",
    "devices.approve",
    "devices.revoke",
)

_AUDIT_CHAIN_FUNCTION = """
CREATE OR REPLACE FUNCTION bunotiq_audit_chain() RETURNS trigger AS $$
DECLARE
    previous_hash text;
    payload text;
BEGIN
    SELECT last_hash INTO previous_hash
    FROM audit_chain_state
    WHERE id = 1
    FOR UPDATE;

    IF previous_hash IS NULL THEN
        previous_hash := '';
    END IF;

    payload :=
        COALESCE(NEW.prev_hash, previous_hash)
        || '|' || NEW.id::text
        || '|' || COALESCE(NEW.actor_id::text, '')
        || '|' || COALESCE(NEW.actor_role, '')
        || '|' || NEW.action
        || '|' || NEW.entity_type
        || '|' || COALESCE(NEW.entity_id::text, '')
        || '|' || COALESCE(NEW.before_data::text, '')
        || '|' || COALESCE(NEW.after_data::text, '')
        || '|' || COALESCE(NEW.reason, '')
        || '|' || COALESCE(NEW.correlation_id, '')
        || '|' || COALESCE(NEW.ip_address::text, '')
        || '|' || to_char(
            NEW.occurred_at AT TIME ZONE 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
        );

    NEW.prev_hash := previous_hash;
    NEW.row_hash := encode(digest(payload, 'sha256'), 'hex');

    INSERT INTO audit_chain_state (id, last_hash, row_count, updated_at)
    VALUES (1, NEW.row_hash, 1, now())
    ON CONFLICT (id) DO UPDATE
    SET last_hash = EXCLUDED.last_hash,
        row_count = audit_chain_state.row_count + 1,
        updated_at = now();

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
"""

_REBUILD_AUDIT_CHAIN = """
DO $$
DECLARE
    rec record;
    previous_hash text := '';
    payload text;
    new_hash text;
    counter bigint := 0;
BEGIN
    FOR rec IN
        SELECT id, actor_id, actor_role, action, entity_type, entity_id,
               before_data, after_data, reason, correlation_id, ip_address,
               occurred_at
        FROM audit_logs
        ORDER BY occurred_at, id
    LOOP
        payload :=
            previous_hash
            || '|' || rec.id::text
            || '|' || COALESCE(rec.actor_id::text, '')
            || '|' || COALESCE(rec.actor_role, '')
            || '|' || rec.action
            || '|' || rec.entity_type
            || '|' || COALESCE(rec.entity_id::text, '')
            || '|' || COALESCE(rec.before_data::text, '')
            || '|' || COALESCE(rec.after_data::text, '')
            || '|' || COALESCE(rec.reason, '')
            || '|' || COALESCE(rec.correlation_id, '')
            || '|' || COALESCE(rec.ip_address::text, '')
            || '|' || to_char(
                rec.occurred_at AT TIME ZONE 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
            );

        new_hash := encode(digest(payload, 'sha256'), 'hex');

        UPDATE audit_logs
        SET prev_hash = previous_hash, row_hash = new_hash
        WHERE id = rec.id;

        previous_hash := new_hash;
        counter := counter + 1;
    END LOOP;

    INSERT INTO audit_chain_state (id, last_hash, row_count, updated_at)
    VALUES (1, previous_hash, counter, now())
    ON CONFLICT (id) DO UPDATE
    SET last_hash = EXCLUDED.last_hash,
        row_count = EXCLUDED.row_count,
        updated_at = now();
END;
$$;
"""


def upgrade() -> None:
    """Remove offline tables, columns, permissions and the device hash field."""
    connection = op.get_bind()

    # Remove the offline permission grants and catalogue rows.
    connection.execute(
        sa.text(
            """
            DELETE FROM role_permissions
            WHERE permission_id IN (
                SELECT id FROM permissions
                WHERE permission_key = ANY(:permission_keys)
            )
            """
        ),
        {"permission_keys": list(_OFFLINE_PERMISSION_KEYS)},
    )
    connection.execute(
        sa.text("DELETE FROM permissions WHERE permission_key = ANY(:permission_keys)"),
        {"permission_keys": list(_OFFLINE_PERMISSION_KEYS)},
    )

    # Update the audit trigger before dropping the device_id column, then
    # rebuild existing hashes so the trail remains verifiable.
    op.execute(_AUDIT_CHAIN_FUNCTION)
    op.execute("ALTER TABLE audit_logs DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_append_only")
    try:
        op.execute(_REBUILD_AUDIT_CHAIN)
    finally:
        op.execute("ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_append_only")

    # Remove the offline columns from shared tables.
    op.execute("ALTER TABLE staff_sessions DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE login_attempts DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE security_events DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE stock_movements DROP COLUMN IF EXISTS device_id")
    op.execute("DROP INDEX IF EXISTS uq_sales_one_local_sale_id")
    op.execute("ALTER TABLE sales DROP COLUMN IF EXISTS local_sale_id")
    op.execute("ALTER TABLE sales DROP COLUMN IF EXISTS device_id")
    op.execute("ALTER TABLE sales DROP COLUMN IF EXISTS client_created_at")
    op.execute("ALTER TABLE sales DROP COLUMN IF EXISTS source")

    # Drop the offline tables and their composite types/indexes.
    op.execute(
        "DROP TABLE IF EXISTS device_data_scopes, sync_cursors, "
        "sync_operations, devices CASCADE"
    )


def downgrade() -> None:
    """No-op — the offline-first architecture is no longer supported."""
