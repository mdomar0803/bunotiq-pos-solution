"""The JWT token pair.

Two tokens, both signed with `SECRET` (HS256):

- The **access token** lives 15 minutes and is the credential every
  authenticated request presents — in the `Authorization: Bearer`
  header or in the `bunotiq_access` cookie.
- The **refresh token** lives 7 days and is the only way to obtain a
  new pair. It is delivered in the `bunotiq_refresh` cookie and is
  **also stored server-side as a SHA-256 hash** in the `staff_sessions`
  row it belongs to (`token_hash`), so the row remains the truth: a
  revoked or deleted row kills the refresh token even though its
  signature is still valid (DEC-41).

Both tokens carry the session row's id in `sid`. The access token is
verified cryptographically and then checked against the row, so a
session revoked mid-window is refused on the **next** request rather
than being honoured for the rest of its 15 minutes — the per-request
check is what keeps disabling a staff member or changing their password
effective immediately.

Changing `SECRET` invalidates every outstanding token, in the browser
and out of it. That is the intended behaviour for a secret rotation.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import jwt
from jwt import InvalidTokenError

from app.config import security_settings

TokenType = Literal["access", "refresh"]

#: The `typ` claim values. A token of one kind must never be accepted
#: as the other — a refresh token in the access-token slot would extend
#: every lifetime past what the settings promise.
ACCESS: TokenType = "access"
REFRESH: TokenType = "refresh"


def _key() -> bytes:
    """The HMAC signing key.

    A SHA-256 digest of the configured secret, so the key is always the
    32 bytes HS256 wants regardless of how long the secret itself is.
    Deriving rather than using the secret directly also means the secret
    can be any passphrase; rotating the secret invalidates every
    outstanding token, which is the intended behaviour.
    """
    return hashlib.sha256(
        security_settings.SECRET.get_secret_value().encode("utf-8")
    ).digest()


def create_token(
    *,
    staff_member_id: str,
    session_id: str,
    token_type: TokenType,
    lifetime_min: int,
) -> str:
    """Sign one token.

    `sub` is the staff member, `sid` the session row the token belongs
    to, `typ` the kind. `jti` is a fresh random value per token so that
    no two tokens share a payload even when they are issued in the same
    second for the same member and session.
    """
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": staff_member_id,
        "sid": session_id,
        "typ": token_type,
        "iat": now,
        "exp": now + timedelta(minutes=lifetime_min),
        "jti": secrets.token_urlsafe(16),
    }
    return str(
        jwt.encode(payload, _key(), algorithm=security_settings.JWT_ALGORITHM)
    )


def decode_token(token: str, *, expected_type: TokenType) -> dict[str, Any] | None:
    """Verify a token's signature, expiry and kind.

    Returns the payload, or `None` for anything wrong with it — a bad
    signature, an expired `exp`, a wrong `typ`. The caller turns `None`
    into `401 auth.session_expired`; the reason is never distinguished,
    because to the caller all of them mean "sign in again".
    """
    try:
        payload = jwt.decode(token, _key(), algorithms=[security_settings.JWT_ALGORITHM])
    except InvalidTokenError:
        return None

    if payload.get("typ") != expected_type:
        return None
    return payload
