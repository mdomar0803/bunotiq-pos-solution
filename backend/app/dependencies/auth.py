"""Authentication and authorisation dependencies.

This is where a request becomes an *authenticated actor*. The rules:

- The credential is a **JWT access token** (15 minutes), presented in
  the `Authorization: Bearer` header — the OAuth2 way, which is what
  non-browser API clients use — or in the `HttpOnly` `bunotiq_access`
  cookie, which is what the browser uses. The header wins when both are
  present.
- The token is verified cryptographically **and** against its
  `staff_sessions` row: the row's id travels in the `sid` claim, so a
  revoked, deleted or rotated row refuses the token on the next request.
  That keeps disabling a staff member, changing their password or
  logging out effective immediately, and keeps the idle timeout working.
- **Permissions are resolved per request**, never cached in the session
  row, so a role-permission toggle takes effect on the **next** request
  (F-83). Nothing needs invalidating when a role changes.
- A **denied** request is `403 permission.denied` — never a `404` used as
  a cover, because a `404` would tell the caller the resource exists.
- The **CSRF token** is required on every mutating, cookie-authenticated
  request. It is a double-submit: the header value must match the cookie.
  A request authenticated by a **Bearer header** is exempt — the header
  is not a browser ambient credential, so there is nothing for CSRF to
  forge.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordBearer

from app.config import security_settings
from app.core.crypto import constant_time_equals
from app.core.errors import ApiError
from app.core.logging import set_actor_id
from app.core.permissions import (
    CLINICAL_NOTES_PERMISSION,
    PERMISSION_KEYS,
)
from app.core.tokens import ACCESS, decode_token
from app.database.session import SessionDep
from app.services import session_service, staff_service


@dataclass(frozen=True)
class AuthContext:
    """The authenticated actor for one request.

    Everything a handler needs to know about *who* is acting. The
    permission set is a snapshot taken for this request only.
    """

    staff_member_id: uuid.UUID
    full_name: str
    email: str
    language: str
    is_owner: bool
    role_keys: tuple[str, ...]
    permissions: frozenset[str]
    session_id: uuid.UUID
    must_change_password: bool = False

    def has_permission(self, key: str) -> bool:
        """Whether the actor holds a permission.

        The owner holds every permission — the check short-circuits before
        the key is looked up, so an owner is never blocked by a typo in
        the catalogue.
        """
        if self.is_owner:
            return True
        return key in self.permissions


#: The bearer scheme, declared for the OpenAPI document and used to
#: lift the token out of the `Authorization` header. `auto_error=False`
#: because the `HttpOnly` cookie is the equally valid fallback: a missing
#: header is not yet an error — a missing *credential* is.
_bearer = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login", auto_error=False)

#: The `WWW-Authenticate` challenge the 401s carry, per RFC 6750.
_WWW_BEARER = {"WWW-Authenticate": "Bearer"}


async def get_current_user(
    request: Request,
    session: SessionDep,
    bearer_token: Annotated[str | None, Depends(_bearer)] = None,
) -> AuthContext:
    """Resolve the bearer credential into an authenticated actor.

    The `Authorization: Bearer` header is tried first, then the
    `bunotiq_access` cookie. Raises `401 auth.session_expired` when
    there is no live session and `401 auth.session_revoked` when one was
    revoked. The distinction is deliberate: a revoked session means
    something happened (a password change, a role change) and the user
    should be told to log in again.
    """
    token = bearer_token or request.cookies.get(security_settings.ACCESS_COOKIE_NAME)
    if not token:
        raise ApiError(
            "auth.session_expired",
            "You are not signed in. Sign in to continue.",
            headers=_WWW_BEARER,
        )

    payload = decode_token(token, expected_type=ACCESS)
    if payload is None:
        # Bad signature, wrong kind, or past the 15 minutes. All of them
        # mean the same thing to the caller: get a new pair or sign in.
        raise ApiError(
            "auth.session_expired",
            "Your session has expired. Sign in again.",
            headers=_WWW_BEARER,
        )

    try:
        session_id = uuid.UUID(str(payload.get("sid")))
    except ValueError:
        raise ApiError(
            "auth.session_expired",
            "Your session has expired. Sign in again.",
            headers=_WWW_BEARER,
        ) from None

    session_row = await session_service.get_session_by_id(session, session_id)
    if session_row is None:
        # Deleted — logout — or purged past its absolute expiry.
        raise ApiError(
            "auth.session_expired",
            "Your session has expired. Sign in again.",
            headers=_WWW_BEARER,
        )

    try:
        await session_service.assert_session_live(session_row)
    except session_service.SessionRevokedError as exc:
        raise ApiError(
            "auth.session_revoked",
            "This session has been revoked. Sign in again.",
            headers=_WWW_BEARER,
        ) from exc

    # The idle timeout: measured from `last_seen_at`. It is stricter than
    # the access token's own 15 minutes only when the token is nearly
    # fresh, and the refresh flow may revive what it cuts off.
    idle_deadline = session_row.last_seen_at + timedelta(
        minutes=security_settings.SESSION_IDLE_TIMEOUT_MIN
    )
    if _now() >= idle_deadline:
        raise ApiError(
            "auth.session_expired",
            "Your session has expired. Sign in again.",
            headers=_WWW_BEARER,
        )

    if str(session_row.staff_member_id) != str(payload.get("sub")):
        # The token names a different member than its row does. Only a
        # forged or corrupted token can do that; refuse it.
        raise ApiError(
            "auth.session_expired",
            "Your session has expired. Sign in again.",
            headers=_WWW_BEARER,
        )

    # Throttled — a busy session does not write on every request.
    await session_service.touch_session(session, session_row)

    member = await staff_service.get_staff_member(session, session_row.staff_member_id)
    if member is None:
        raise ApiError(
            "auth.session_expired",
            "This session is no longer valid.",
            headers=_WWW_BEARER,
        )

    if member.status == staff_service.STATUS_DISABLED:
        raise ApiError(
            "auth.account_disabled",
            "This account is disabled. Contact the owner.",
        )

    if member.status == staff_service.STATUS_INACTIVE:
        raise ApiError(
            "auth.account_inactive",
            "This account is inactive. Contact the owner.",
        )

    # The permission set is resolved per request, so a toggle takes effect
    # on the next request without invalidating anything (F-83).
    from app.services import permission_service

    role_keys = await permission_service.effective_role_keys(session, member.id)
    permissions = await permission_service.effective_permissions(session, member.id)
    if member.is_owner:
        permissions = permission_service.with_owner_bypass(permissions, is_owner=True)

    # Bind the actor so that every log line and every audit row carries it.
    set_actor_id(str(member.id))

    return AuthContext(
        staff_member_id=member.id,
        full_name=member.full_name,
        email=member.email,
        language=member.language,
        is_owner=member.is_owner,
        role_keys=role_keys,
        permissions=frozenset(permissions),
        session_id=session_row.id,
        must_change_password=member.must_change_password,
    )


CurrentUser = Annotated[AuthContext, Depends(get_current_user)]


def _now() -> datetime:
    return datetime.now(UTC)


async def require_csrf(request: Request) -> None:
    """Enforce the double-submit CSRF check.

    The header value must match the CSRF cookie. Both are compared in
    constant time so that the check does not leak the token through
    timing.

    A request carrying an `Authorization: Bearer` header is **exempt**:
    the header is not an ambient browser credential — a cross-site form
    or script cannot make the browser send one — so there is nothing for
    CSRF to forge. The check exists for the cookies, which *are* ambient.
    """
    if request.headers.get("authorization"):
        return

    header_value = request.headers.get(security_settings.CSRF_HEADER_NAME)
    cookie_value = request.cookies.get(security_settings.CSRF_COOKIE_NAME)

    if not header_value or not cookie_value:
        raise ApiError(
            "auth.csrf_failed",
            "The CSRF token is missing from the request.",
        )

    if not constant_time_equals(header_value, cookie_value):
        raise ApiError(
            "auth.csrf_failed",
            "The CSRF token is not valid.",
        )


CSRFProtected = Annotated[None, Depends(require_csrf)]


class RequirePermission:
    """A dependency that demands one permission.

    Used as a dependency factory:

    ```python
    @router.get("/staff", dependencies=[Depends(RequirePermission("settings.manage_staff"))])
    ```

    The permission key is validated **at import time** — a typo becomes a
    startup failure rather than a route that silently lets everybody
    through.
    """

    def __init__(self, permission_key: str) -> None:
        if permission_key not in PERMISSION_KEYS:
            raise ValueError(
                f"Unknown permission key {permission_key!r}. Add it to "
                f"PERMISSION_KEYS in app/core/permissions.py before using it."
            )
        self.permission_key = permission_key

    async def __call__(self, user: CurrentUser) -> AuthContext:
        """Check the permission, or refuse."""
        if not user.has_permission(self.permission_key):
            raise ApiError(
                "permission.denied",
                "You do not have permission to do this.",
                params={"permission": self.permission_key},
            )
        return user


class RequirePhiPermission:
    """A dependency that demands the clinical-notes permission.

    Clinical notes are protected separately from the ordinary
    prescription permission (DEC-9): a cashier may read a prescription but
    may not open the clinical notes attached to it. The refusal uses its
    own error code so the frontend can render a distinct message.
    """

    def __init__(self, permission_key: str = CLINICAL_NOTES_PERMISSION) -> None:
        if permission_key not in PERMISSION_KEYS:
            raise ValueError(
                f"Unknown permission key {permission_key!r}. Add it to "
                f"PERMISSION_KEYS in app/core/permissions.py before using it."
            )
        self.permission_key = permission_key

    async def __call__(self, user: CurrentUser) -> AuthContext:
        """Check the clinical-notes permission, or refuse."""
        if not user.has_permission(self.permission_key):
            raise ApiError(
                "permission.phi_denied",
                "You do not have permission to view clinical notes.",
                params={"permission": self.permission_key},
            )
        return user
