"""Server-side sessions — the truth behind the token pair.

The browser holds a JWT pair: an access token (15 minutes) and a
refresh token (7 days), both `HttpOnly` cookies. The **refresh token's
SHA-256 hash lives in this table** (`token_hash`), and the row is the
truth a token is checked against:

- the row is **revoked** → both tokens are refused (`role_change`,
  `password_change`, `disabled`, `admin_revoked`),
- the row is **deleted** (logout) → both tokens are refused,
- the row's `expires_at` (the refresh token's own lifetime) is past →
  refused,
- the row's `last_seen_at` is older than the idle timeout → access
  requests are refused, but the refresh flow may still revive the
  session with a fresh pair.

Both timeouts are enforced **server-side**, against the row, not by a
cookie lifetime. A cookie expiry is a hint to the browser; the row is
the truth.

`last_seen_at` is refreshed at most once every
`SESSION_TOUCH_INTERVAL_SEC` seconds, so a busy session does not write
on every request.

A refresh **rotates** the session: the old row is marked revoked with
reason `rotated` and a fresh row is opened (linked through
`rotated_from_id`), so a refresh token is single-use from the moment it
is exchanged.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal, TypedDict, cast

from sqlalchemy import delete, select, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import security_settings
from app.models.staff_sessions import StaffSession

# The revocation reasons (data-dictionary §4.6).
REVOKED_LOGOUT = "logout"
REVOKED_ROTATED = "rotated"
REVOKED_ROLE_CHANGE = "role_change"
REVOKED_PASSWORD_CHANGE = "password_change"  # noqa: S105 — a reason, not a password
REVOKED_DISABLED = "disabled"
REVOKED_ADMIN = "admin_revoked"


class SessionExpiredError(Exception):
    """The session is past its idle or absolute timeout."""


class SessionRevokedError(Exception):
    """The session was revoked before it expired."""


def _now() -> datetime:
    return datetime.now(UTC)


class AuthCookieOptions(TypedDict):
    """The cookie attributes shared by both auth cookies.

    A `TypedDict` rather than a plain dict so that `**` unpacking into
    `Response.set_cookie` keeps the parameter types — mypy checks the
    call against `set_cookie`'s own signature. The cookie `key` and
    `max_age` are the caller's: they differ between the access and the
    refresh cookie.
    """

    httponly: bool
    secure: bool
    samesite: Literal["lax", "strict", "none"]
    path: str


def auth_cookie_options() -> AuthCookieOptions:
    """The cookie attributes for the auth cookies.

    `HttpOnly` so that script cannot read the tokens, `SameSite` from
    the settings so that a cross-site request cannot carry them, and
    `Secure` forced on in production.
    """
    return AuthCookieOptions(
        httponly=True,
        secure=security_settings.SESSION_COOKIE_SECURE,
        samesite=security_settings.SESSION_COOKIE_SAMESITE,
        path=security_settings.SESSION_COOKIE_PATH,
    )


async def create_session(
    session: AsyncSession,
    *,
    staff_member_id: uuid.UUID,
    refresh_token_hash: str,
    session_id: uuid.UUID | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
    rotated_from_id: uuid.UUID | None = None,
) -> StaffSession:
    """Open a session row for a freshly minted refresh token.

    The row lives exactly as long as the refresh token it holds. The
    raw token is returned to the caller **once**, by whoever minted it;
    only its hash is stored here. `session_id` is drawn by the caller
    when the tokens must already know it — otherwise the model's default
    mints one.
    """
    now = _now()
    row = StaffSession(
        id=session_id or uuid.uuid4(),
        staff_member_id=staff_member_id,
        token_hash=refresh_token_hash,
        issued_at=now,
        last_seen_at=now,
        expires_at=now
        + timedelta(minutes=security_settings.REFRESH_TOKEN_MIN),
        rotated_from_id=rotated_from_id,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    session.add(row)
    await session.flush()
    return row


async def get_session_by_id(
    session: AsyncSession, session_id: uuid.UUID
) -> StaffSession | None:
    """One session row by its id.

    The row is returned whether or not it is live — the caller decides
    what a revoked row means for what it is doing.
    """
    result = await session.execute(
        select(StaffSession).where(StaffSession.id == session_id)
    )
    return result.scalar_one_or_none()


async def find_session_by_refresh_hash(
    session: AsyncSession, refresh_token_hash: str
) -> StaffSession | None:
    """The live session row a refresh token belongs to.

    Matched by the stored hash, so the raw refresh token is never a
    lookup key in the database. Returns `None` when no row carries it.
    """
    result = await session.execute(
        select(StaffSession).where(StaffSession.token_hash == refresh_token_hash)
    )
    return result.scalar_one_or_none()


async def assert_session_live(row: StaffSession) -> None:
    """Raise when a session row may not be used.

    `SessionRevokedError` for a revoked row, `SessionExpiredError` for
    one past its absolute expiry. The idle timeout is **not** checked
    here: the access path enforces it in the auth dependency, and the
    refresh path deliberately may revive an idle session.
    """
    if row.revoked_at is not None:
        raise SessionRevokedError("The session has been revoked.")
    if _now() >= row.expires_at:
        raise SessionExpiredError("The session has expired.")


async def touch_session(session: AsyncSession, row: StaffSession) -> bool:
    """Refresh `last_seen_at`, at most once per touch interval.

    Returns whether the row was written. Skipping the write keeps a busy
    session from turning every request into a database update.
    """
    now = _now()
    interval = timedelta(seconds=security_settings.SESSION_TOUCH_INTERVAL_SEC)
    if now - row.last_seen_at < interval:
        return False

    row.last_seen_at = now
    await session.flush()
    return True


async def revoke_session(
    session: AsyncSession,
    row: StaffSession,
    reason: str,
) -> None:
    """Revoke one session, keeping the row as evidence."""
    row.revoked_at = _now()
    row.revoked_reason = reason
    await session.flush()


async def revoke_all_for_member(
    session: AsyncSession,
    staff_member_id: uuid.UUID,
    reason: str,
    *,
    exclude_session_id: uuid.UUID | None = None,
) -> int:
    """Revoke every live session a member holds.

    Used when their role changes, when they are disabled, and when they
    change their password (api-contracts §2.8, §2.9).
    """
    now = _now()
    conditions = [
        StaffSession.staff_member_id == staff_member_id,
        StaffSession.revoked_at.is_(None),
    ]
    if exclude_session_id is not None:
        conditions.append(StaffSession.id != exclude_session_id)

    result = await session.execute(
        update(StaffSession)
        .where(*conditions)
        .values(revoked_at=now, revoked_reason=reason)
    )
    return int(cast("CursorResult[Any]", result).rowcount or 0)


async def delete_session(session: AsyncSession, row: StaffSession) -> None:
    """Delete a session row outright.

    **Logout deletes the row.** Clearing a cookie is not logout — the
    row has to go, or the refresh token would stay valid until it
    expired (api-contracts §2.2).
    """
    await session.execute(delete(StaffSession).where(StaffSession.id == row.id))
    await session.flush()


async def purge_expired(session: AsyncSession) -> int:
    """Delete sessions that are past their absolute expiry.

    The cleanup worker runs this; the index on `expires_at` exists for it.
    """
    result = await session.execute(
        delete(StaffSession).where(StaffSession.expires_at < _now())
    )
    return int(cast("CursorResult[Any]", result).rowcount or 0)
