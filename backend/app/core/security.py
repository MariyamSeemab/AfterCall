"""Access-token creation and verification."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings
from app.core.permissions import Role

ALGORITHM = "HS256"
ACCESS_TOKEN_TTL = timedelta(minutes=15)
ACCESS_TOKEN_TYPE = "access"

_DEFAULT_SECRET = "change_me_in_production"
_MIN_SECRET_LENGTH = 32


class TokenError(Exception):
    """The token is missing a claim, malformed, expired, or not signed by us."""


@dataclass(frozen=True)
class TokenClaims:
    user_id: int
    business_id: int
    role: Role


def validate_security_config() -> None:
    """Refuse to run outside development with a weak or default signing secret."""
    secret = settings.APP_SECRET_KEY
    if settings.APP_ENV != "development" and (secret == _DEFAULT_SECRET or len(secret) < _MIN_SECRET_LENGTH):
        raise RuntimeError(
            "APP_SECRET_KEY must be a random value of at least 32 characters outside development."
        )


def _secret() -> str:
    validate_security_config()  # fail closed: no token is issued or accepted with a weak secret
    return settings.APP_SECRET_KEY


def create_access_token(
    *, user_id: int, business_id: int, role: Role, ttl: timedelta = ACCESS_TOKEN_TTL
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "business_id": business_id,
        "role": role.value,
        "typ": ACCESS_TOKEN_TYPE,
        "iat": now,
        "exp": now + ttl,
    }
    return jwt.encode(payload, _secret(), algorithm=ALGORITHM)


def decode_access_token(token: str) -> TokenClaims:
    try:
        # The algorithm list is fixed so a token cannot choose its own ("none", RS256, ...).
        payload = jwt.decode(
            token,
            _secret(),
            algorithms=[ALGORITHM],
            options={"require": ["exp", "iat", "sub"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError(str(exc)) from exc

    if payload.get("typ") != ACCESS_TOKEN_TYPE:
        raise TokenError("wrong token type")

    try:
        user_id = int(payload["sub"])
        business_id = int(payload["business_id"])
        role = Role(payload["role"])
    except (KeyError, ValueError, TypeError) as exc:
        raise TokenError("invalid claims") from exc

    return TokenClaims(user_id=user_id, business_id=business_id, role=role)
