"""Authentication endpoints.

The contract (api-contracts §2):

| Method | Path                   | Guard                                   |
|--------|------------------------|------------------------------------------|
| POST   | `/auth/login`           | public, rate-limited                    |
| POST   | `/auth/refresh`         | a valid refresh token; CSRF-exempt      |
| POST   | `/auth/logout`          | authenticated → 204, **deletes** the row |
| GET    | `/auth/session`         | authenticated                           |
| POST   | `/auth/password/forgot` | public, always 200                      |
| POST   | `/auth/password/reset`  | public + a valid token                  |
| POST   | `/auth/2fa/enrol`       | authenticated                           |
| POST   | `/auth/2fa/verify`      | authenticated                           |
| POST   | `/auth/2fa/disable`     | authenticated + the current password    |

Login and refresh issue a **JWT pair**: an access token that lives 15
minutes and a refresh token that lives 7 days. Both travel as `HttpOnly`
cookies, and both are also returned in the response bodies so a
non-browser client can hold them and sign with `Authorization: Bearer`
(DEC-41). The refresh token is additionally stored hashed in
`staff_sessions`, which is what keeps revocation, rotation and logout
server-authoritative.

The CSRF token is issued at login and echoed back on every mutating
request. `/auth/refresh` is deliberately **exempt** from the CSRF
double-submit: it cannot mint anything without a valid refresh token,
`SameSite=Lax` already keeps the cookie off a cross-site POST, the
Origin check refuses foreign origins, and its worst case is rotating the
victim's own tokens.
"""

import uuid
from typing import Annotated, Any, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, Request, Response, status

from app.config import security_settings
from app.core.crypto import generate_csrf_token
from app.core.errors import ApiError
from app.core.logging import get_logger
from app.core.passwords import verify_password
from app.core.tokens import ACCESS, REFRESH, decode_token
from app.database.session import SessionDep
from app.dependencies.auth import (
    AuthContext,
    CurrentUser,
    require_csrf,
)
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    LoginResponse,
    PasswordForgotRequest,
    PasswordForgotResponse,
    PasswordResetRequest,
    RefreshRequest,
    RefreshResponse,
    SessionInfo,
    TwoFactorDisableRequest,
    TwoFactorEnrolResponse,
    TwoFactorVerifyRequest,
)
from app.services import (
    audit_service,
    auth_service,
    session_service,
    staff_service,
    two_factor_service,
)

router = APIRouter(prefix="/auth", tags=["auth"])
log = get_logger("bunotiq.auth")

# How long each auth cookie stays in the browser. The access cookie dies
# with the access token; the refresh cookie dies with the refresh token.
_ACCESS_COOKIE_MAX_AGE = security_settings.ACCESS_TOKEN_MIN * 60
_REFRESH_COOKIE_MAX_AGE = security_settings.REFRESH_TOKEN_MIN * 60


def _is_cross_origin(request: Request) -> bool:
    """Whether a browser sent this request from another origin."""
    origin = request.headers.get("origin")
    if not origin:
        return False
    parsed = urlsplit(origin)
    if not parsed.hostname or not request.url.hostname:
        return False
    return (
        parsed.hostname != request.url.hostname
        or parsed.scheme != request.url.scheme
    )


def _cookie_samesite(
    request: Request, configured: Literal["lax", "strict", "none"]
) -> Literal["lax", "strict", "none"]:
    """Use `SameSite=None` for a cross-origin browser frontend.

    A separately hosted frontend (Vercel calling a Render API, for example)
    is a cross-site request. `SameSite=Lax` cookies are then stored but
    never sent on the follow-up fetch, so login succeeds and every
    authenticated request answers 401. `None` is only safe with `Secure`,
    which the settings force on in production.
    """
    if (
        configured != "none"
        and security_settings.SESSION_COOKIE_SECURE
        and _is_cross_origin(request)
    ):
        return "none"
    return configured


def _set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    request: Request,
) -> None:
    """Put the token pair in the `HttpOnly` cookies."""
    options = session_service.auth_cookie_options()
    options["samesite"] = _cookie_samesite(request, options["samesite"])

    response.set_cookie(
        key=security_settings.ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=_ACCESS_COOKIE_MAX_AGE,
        **options,
    )
    response.set_cookie(
        key=security_settings.REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=_REFRESH_COOKIE_MAX_AGE,
        **options,
    )


def _clear_auth_cookies(response: Response, request: Request) -> None:
    """Delete both auth cookies, with the attributes they were set with."""
    options = session_service.auth_cookie_options()
    options["samesite"] = _cookie_samesite(request, options["samesite"])

    response.delete_cookie(
        key=security_settings.ACCESS_COOKIE_NAME,
        **options,
    )
    response.delete_cookie(
        key=security_settings.REFRESH_COOKIE_NAME,
        **options,
    )


def _set_csrf_cookie(
    response: Response, csrf_token: str, request: Request
) -> None:
    """Put the CSRF token in a **readable** cookie.

    It is deliberately not `HttpOnly`: the frontend has to read it to put
    it in the `X-CSRF-Token` header. It is not a credential on its own —
    without the session cookie it grants nothing.
    """
    response.set_cookie(
        value=csrf_token,
        max_age=_REFRESH_COOKIE_MAX_AGE,
        key=security_settings.CSRF_COOKIE_NAME,
        httponly=False,
        secure=security_settings.SESSION_COOKIE_SECURE,
        samesite=_cookie_samesite(request, security_settings.CSRF_COOKIE_SAMESITE),
        path=security_settings.SESSION_COOKIE_PATH,
    )


def _client_ip(request: Request) -> str | None:
    """The caller's IP address, if the socket has one."""
    client = request.client
    return client.host if client else None


def _session_body(
    user: AuthContext, session_expires_at: Any, csrf_token: str | None
) -> dict[str, Any]:
    """The identity half of the login and refresh bodies."""
    body: dict[str, Any] = {
        "staff_member_id": str(user.staff_member_id),
        "full_name": user.full_name,
        "email": user.email,
        "language": user.language,
        "is_owner": user.is_owner,
        "role_keys": list(user.role_keys),
        "permissions": sorted(user.permissions),
        "session_expires_at": session_expires_at,
        "must_change_password": user.must_change_password,
    }
    if csrf_token is not None:
        body["csrf_token"] = csrf_token
    return body


def _refresh_token_from(request: Request, payload: RefreshRequest) -> str | None:
    """The refresh token a refresh request presented, cookie first.

    The browser holds it in the `HttpOnly` cookie and sends no body. A
    non-browser client that took the pair from a response body sends it
    in the body instead.
    """
    if payload.refresh_token:
        return payload.refresh_token
    return request.cookies.get(security_settings.REFRESH_COOKIE_NAME)


async def _row_from_access_token(request: Request, session: SessionDep):
    """The session row behind the request's access token, if any.

    Used by logout, which must find the row even when only the access
    cookie survives. The token's `sid` names the row; the row is the
    truth about whether anything is still live.
    """
    token = request.cookies.get(security_settings.ACCESS_COOKIE_NAME)
    if not token:
        return None
    payload = decode_token(token, expected_type=ACCESS)
    if payload is None:
        return None
    try:
        session_id = uuid.UUID(str(payload.get("sid")))
    except ValueError:
        return None
    return await session_service.get_session_by_id(session, session_id)


@router.post(
    "/login",
    response_model=LoginResponse,
    summary="Sign in",
)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    session: SessionDep,
) -> dict[str, Any]:
    """Sign in and receive the token pair.

    A wrong password and an unknown identifier produce **byte-identical**
    bodies, so the endpoint cannot be used to find out which accounts
    exist.
    """
    ip_address = _client_ip(request)
    user_agent = request.headers.get("user-agent")

    member, session_row, access_token, refresh_token = await auth_service.authenticate(
        session,
        identifier=payload.identifier,
        password=payload.password,
        totp_code=payload.totp_code,
        ip_address=ip_address,
        user_agent=user_agent,
    )

    from app.services import permission_service

    role_keys = await permission_service.effective_role_keys(session, member.id)
    permissions = permission_service.with_owner_bypass(
        await permission_service.effective_permissions(session, member.id),
        is_owner=member.is_owner,
    )

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_LOGIN_SUCCESS,
        staff_member_id=member.id,
        actor_id=member.id,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await audit_service.record_audit(
        session,
        action="auth.login",
        entity_type="staff_member",
        entity_id=member.id,
        actor_id=member.id,
    )
    await session.commit()

    csrf_token = generate_csrf_token()
    _set_auth_cookies(response, access_token, refresh_token, request)
    _set_csrf_cookie(response, csrf_token, request)

    body = _session_body(
        AuthContext(
            staff_member_id=member.id,
            full_name=member.full_name,
            email=member.email,
            language=member.language,
            is_owner=member.is_owner,
            role_keys=role_keys,
            permissions=frozenset(permissions),
            session_id=session_row.id,
            must_change_password=member.must_change_password,
        ),
        session_row.expires_at,
        csrf_token,
    )
    body.update(
        {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": _ACCESS_COOKIE_MAX_AGE,
        }
    )
    return body


@router.post(
    "/refresh",
    response_model=RefreshResponse,
    summary="Exchange the refresh token for a fresh pair",
)
async def refresh_tokens(
    payload: RefreshRequest,
    request: Request,
    response: Response,
    session: SessionDep,
) -> dict[str, Any]:
    """Rotate the token pair.

    The presented refresh token — cookie or body — is exchanged for a
    new pair, and it is spent in the exchange: the old session row is
    revoked as `rotated` and a fresh row is opened, so a refresh token
    cannot be used twice. A stolen refresh token therefore cannot
    outlive the legitimate client's next refresh.

    The refresh token must still belong to a live row: one revoked by a
    password change, a role change or a disable is dead here too, and an
    expired one cannot be revived.
    """
    presented = _refresh_token_from(request, payload)
    if not presented:
        raise ApiError(
            "auth.session_expired",
            "The refresh token is not valid or has expired.",
        )

    ip_address = _client_ip(request)
    user_agent = request.headers.get("user-agent")

    member, session_row, access_token, refresh_token = (
        await auth_service.rotate_refresh_token(
            session,
            refresh_token=presented,
            ip_address=ip_address,
            user_agent=user_agent,
        )
    )

    from app.services import permission_service

    role_keys = await permission_service.effective_role_keys(session, member.id)
    permissions = permission_service.with_owner_bypass(
        await permission_service.effective_permissions(session, member.id),
        is_owner=member.is_owner,
    )

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_SESSION_REFRESHED,
        staff_member_id=member.id,
        actor_id=member.id,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await session.commit()

    _set_auth_cookies(response, access_token, refresh_token, request)

    body = _session_body(
        AuthContext(
            staff_member_id=member.id,
            full_name=member.full_name,
            email=member.email,
            language=member.language,
            is_owner=member.is_owner,
            role_keys=role_keys,
            permissions=frozenset(permissions),
            session_id=session_row.id,
            must_change_password=member.must_change_password,
        ),
        session_row.expires_at,
        None,
    )
    body.update(
        {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": _ACCESS_COOKIE_MAX_AGE,
        }
    )
    return body


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Sign out",
)
async def logout(
    request: Request,
    session: SessionDep,
    user: CurrentUser,
    _: Annotated[None, Depends(require_csrf)],
) -> Response:
    """Sign out.

    **The session row is deleted**, not merely marked revoked: clearing a
    cookie is not logout, and the row has to go or the refresh token
    would stay valid until it expired (api-contracts §2.2).
    """
    session_row = await _row_from_access_token(request, session)
    if session_row is None:
        # The access cookie may already be gone; the refresh cookie still
        # names the row, and logout must work either way.
        presented = request.cookies.get(security_settings.REFRESH_COOKIE_NAME)
        if presented:
            payload = decode_token(presented, expected_type=REFRESH)
            if payload is not None:
                try:
                    row_id = uuid.UUID(str(payload.get("sid")))
                except ValueError:
                    row_id = None
                if row_id is not None:
                    session_row = await session_service.get_session_by_id(
                        session, row_id
                    )

    if session_row is not None:
        await session_service.delete_session(session, session_row)

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_LOGOUT,
        staff_member_id=user.staff_member_id,
        actor_id=user.staff_member_id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await session.commit()

    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_auth_cookies(response, request)
    response.delete_cookie(
        security_settings.CSRF_COOKIE_NAME,
        path=security_settings.SESSION_COOKIE_PATH,
        secure=security_settings.SESSION_COOKIE_SECURE,
        httponly=False,
        samesite=_cookie_samesite(request, security_settings.CSRF_COOKIE_SAMESITE),
    )
    return response


@router.get(
    "/session",
    response_model=SessionInfo,
    summary="The current session",
)
async def current_session(
    request: Request,
    response: Response,
    session: SessionDep,
    user: CurrentUser,
) -> dict[str, Any]:
    """Who the caller is and what they may do.

    The permission list is the effective set for this request. It is the
    frontend's hint for what to show; the server re-checks every request
    regardless.

    The CSRF token is returned in the body as well as the cookie: a
    cross-origin frontend cannot read the API's cookie, so it learns the
    token here after a page reload.
    """
    session_row = await session_service.get_session_by_id(session, user.session_id)

    csrf_token = request.cookies.get(security_settings.CSRF_COOKIE_NAME)
    if not csrf_token:
        csrf_token = generate_csrf_token()
        _set_csrf_cookie(response, csrf_token, request)

    expires_at = session_row.expires_at if session_row else None
    return {
        "staff_member_id": str(user.staff_member_id),
        "full_name": user.full_name,
        "email": user.email,
        "language": user.language,
        "is_owner": user.is_owner,
        "role_keys": list(user.role_keys),
        "permissions": sorted(user.permissions),
        "session_expires_at": expires_at,
        "csrf_token": csrf_token,
        "must_change_password": user.must_change_password,
    }


@router.post(
    "/password/forgot",
    response_model=PasswordForgotResponse,
    summary="Request a password reset",
)
async def password_forgot(
    payload: PasswordForgotRequest,
    request: Request,
    session: SessionDep,
) -> dict[str, str]:
    """Ask for a password reset.

    The answer is **always** `200` and never says whether the account
    exists — that would turn the endpoint into an account-enumeration
    oracle (api-contracts §2.4).

    There is no SMTP in v1, so the reset token is collected through the
    CLI (`python -m app.cli issue-reset-token`).
    """
    await auth_service.request_password_reset(session, identifier=payload.identifier)
    await session.commit()

    return {
        "message": (
            "If the account exists, a reset has been prepared. "
            "Contact the owner to collect it."
        )
    }


@router.post(
    "/password/reset",
    status_code=status.HTTP_200_OK,
    summary="Spend a password reset token",
)
async def password_reset(
    payload: PasswordResetRequest,
    request: Request,
    session: SessionDep,
) -> dict[str, str]:
    """Set a new password with a reset token.

    The token is single-use and expires after `PASSWORD_RESET_TTL_MIN`.
    Every session the member holds is revoked, so a reset locks out
    whoever prompted it — and with the token pair, that means both their
    refresh cookies and, within 15 minutes, their access tokens too.
    """
    member = await auth_service.reset_password(
        session,
        token=payload.token,
        new_password=payload.new_password,
    )

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_PASSWORD_RESET,
        staff_member_id=member.id,
        actor_id=member.id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await audit_service.record_audit(
        session,
        action="auth.password_reset",
        entity_type="staff_member",
        entity_id=member.id,
        actor_id=member.id,
    )
    await session.commit()

    return {"message": "The password has been reset. Sign in with the new one."}


@router.post(
    "/password/change",
    status_code=status.HTTP_200_OK,
    summary="Change your own password",
)
async def password_change(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    user: CurrentUser,
    _: Annotated[None, Depends(require_csrf)],
) -> dict[str, str]:
    """Change your own password.

    Every **other** session is revoked, so a stolen session dies with the
    password change. The session making the change keeps working.
    """
    await auth_service.change_own_password(
        session,
        staff_member_id=user.staff_member_id,
        current_password=payload.current_password,
        new_password=payload.new_password,
        exclude_session_id=user.session_id,
    )

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_PASSWORD_CHANGED,
        staff_member_id=user.staff_member_id,
        actor_id=user.staff_member_id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await audit_service.record_audit(
        session,
        action="auth.password_changed",
        entity_type="staff_member",
        entity_id=user.staff_member_id,
        actor_id=user.staff_member_id,
    )
    await session.commit()

    return {"message": "The password has been changed."}


@router.post(
    "/2fa/enrol",
    response_model=TwoFactorEnrolResponse,
    summary="Start two-factor enrolment",
)
async def two_factor_enrol(
    request: Request,
    session: SessionDep,
    user: CurrentUser,
    _: Annotated[None, Depends(require_csrf)],
) -> dict[str, Any]:
    """Start two-factor enrolment.

    The secret and the recovery codes are returned **in this response
    only**. The stored copy of the secret is encrypted, so the plain
    secret never reaches the database.
    """
    (
        _record,
        provisioning_uri,
        qr_payload,
        recovery_codes,
    ) = await two_factor_service.enrol(
        session,
        staff_member_id=user.staff_member_id,
        full_name=user.full_name,
        email=user.email,
    )

    await audit_service.record_audit(
        session,
        action="auth.two_factor_enrolled",
        entity_type="staff_member",
        entity_id=user.staff_member_id,
        actor_id=user.staff_member_id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await session.commit()

    return {
        "provisioning_uri": provisioning_uri,
        "qr_payload": qr_payload,
        "recovery_codes": recovery_codes,
    }


@router.post(
    "/2fa/verify",
    status_code=status.HTTP_200_OK,
    summary="Activate two-factor",
)
async def two_factor_verify(
    payload: TwoFactorVerifyRequest,
    request: Request,
    session: SessionDep,
    user: CurrentUser,
    _: Annotated[None, Depends(require_csrf)],
) -> dict[str, str]:
    """Verify a code and turn two-factor on.

    The enrolment stays disabled until a code verifies.
    """
    record = await two_factor_service.verify(
        session,
        staff_member_id=user.staff_member_id,
        code=payload.code,
    )

    member = await staff_service.get_staff_member(session, user.staff_member_id)
    if member is not None:
        member.two_factor_enabled = record.is_enabled

    await audit_service.record_security_event(
        session,
        event_type=audit_service.SECURITY_EVENT_TWO_FACTOR_ENABLED,
        staff_member_id=user.staff_member_id,
        actor_id=user.staff_member_id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await audit_service.record_audit(
        session,
        action="auth.two_factor_enabled",
        entity_type="staff_member",
        entity_id=user.staff_member_id,
        actor_id=user.staff_member_id,
    )
    await session.commit()

    return {"message": "Two-factor authentication is now on."}


@router.post(
    "/2fa/disable",
    status_code=status.HTTP_200_OK,
    summary="Turn two-factor off",
)
async def two_factor_disable(
    payload: TwoFactorDisableRequest,
    request: Request,
    session: SessionDep,
    user: CurrentUser,
    _: Annotated[None, Depends(require_csrf)],
) -> dict[str, str]:
    """Turn two-factor off.

    The current password is required — turning 2FA off must not be
    possible by somebody who merely walked up to an unlocked terminal.
    """
    member = await staff_service.get_staff_member(session, user.staff_member_id)
    if member is None:
        raise ApiError("not_found", "The staff member was not found.")

    if not verify_password(member.password_hash, payload.current_password):
        raise ApiError(
            "auth.invalid_credentials",
            "The current password is incorrect.",
        )

    await two_factor_service.disable(session, user.staff_member_id)
    member.two_factor_enabled = False

    await audit_service.record_audit(
        session,
        action="auth.two_factor_disabled",
        entity_type="staff_member",
        entity_id=user.staff_member_id,
        actor_id=user.staff_member_id,
        ip_address=_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    await session.commit()

    return {"message": "Two-factor authentication is now off."}
