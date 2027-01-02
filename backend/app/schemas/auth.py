"""Authentication request and response bodies.

The token pair travels in **two places**: as `HttpOnly` cookies the
browser cannot read, and — for non-browser API clients that authenticate
with an `Authorization: Bearer` header — in the login and refresh
response bodies. The CSRF token is issued at login and echoed back on
every mutating request.
"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common_types import EmailAddress


class LoginRequest(BaseModel):
    """The login body.

    `identifier` is the email **or** the username — the same field, matched
    case-insensitively against both columns.
    """

    identifier: str = Field(
        min_length=1,
        max_length=255,
        description="The email address or username to sign in with",
    )
    password: str = Field(min_length=1, max_length=256)
    totp_code: str | None = Field(
        default=None,
        max_length=32,
        description="The two-factor code, when the account has 2FA enabled",
    )


class TokenPair(BaseModel):
    """The JWT pair, for the client that asked for tokens in the body.

    The browser does not need these — its copies arrive as `HttpOnly`
    cookies — but a non-browser client that signs in with
    `Authorization: Bearer` has to learn them somewhere, and this is it.
    `expires_in` is the access token's remaining lifetime in seconds.
    """

    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int = Field(description="The access token's lifetime, in seconds")


class SessionInfo(BaseModel):
    """Who the caller is and what they may do.

    The permission list is the **effective** set for this request. It is
    the frontend's hint for what to show; the server re-checks every
    request regardless.
    """

    staff_member_id: str
    full_name: str
    email: EmailAddress
    language: str
    is_owner: bool
    role_keys: list[str]
    permissions: list[str]
    session_expires_at: datetime
    csrf_token: str
    must_change_password: bool = False


class LoginResponse(SessionInfo, TokenPair):
    """The login body.

    Who the caller is, what they may do, and the token pair. The same
    pair is set as `HttpOnly` cookies; the body copies exist for
    non-browser clients that use the `Authorization` header (DEC-41).
    """


class RefreshRequest(BaseModel):
    """The refresh body, for a client that does not hold the cookie.

    The browser sends **no body** — its refresh token rides in the
    `HttpOnly` `bunotiq_refresh` cookie. A non-browser client that holds
    the pair from the login body sends the refresh token here.
    """

    refresh_token: str | None = Field(
        default=None,
        min_length=1,
        max_length=4096,
        description="The refresh token, when it is not in the cookie",
    )


class RefreshResponse(BaseModel):
    """The refresh body: a fresh pair and who it belongs to.

    The CSRF token is deliberately **not** here: rotation does not
    replace it, and the cookie or the login body is where it came from.
    Everything else matches the login body.
    """

    staff_member_id: str
    full_name: str
    email: EmailAddress
    language: str
    is_owner: bool
    role_keys: list[str]
    permissions: list[str]
    session_expires_at: datetime
    must_change_password: bool = False
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int = Field(description="The access token's lifetime, in seconds")

class PasswordForgotRequest(BaseModel):
    """The forgot-password body.

    The response is always `200` and never says whether the account
    exists (api-contracts §2.4).
    """

    identifier: str = Field(min_length=1, max_length=255)


class PasswordForgotResponse(BaseModel):
    """The forgot-password body.

    Deliberately carries no token: there is no SMTP in v1, so the reset
    token is collected through the CLI rather than emailed.
    """

    message: str


class PasswordResetRequest(BaseModel):
    """The reset-password body."""

    token: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=1, max_length=256)


class ChangePasswordRequest(BaseModel):
    """The change-own-password body."""

    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=1, max_length=256)


class TwoFactorEnrolResponse(BaseModel):
    """The 2FA enrolment body.

    The secret is in the provisioning URI and in the QR payload, and it is
    returned **in this response only**. The stored copy is encrypted, so
    the plain secret never reaches the database.
    """

    provisioning_uri: str
    qr_payload: str = Field(
        description="The QR code as base64-encoded PNG data",
    )
    recovery_codes: list[str]


class TwoFactorVerifyRequest(BaseModel):
    """The 2FA activation body."""

    code: str = Field(min_length=6, max_length=6)


class TwoFactorDisableRequest(BaseModel):
    """The 2FA disable body.

    The current password is required — turning 2FA off must not be
    possible by somebody who merely walked up to an unlocked terminal.
    """

    current_password: str = Field(min_length=1, max_length=256)
