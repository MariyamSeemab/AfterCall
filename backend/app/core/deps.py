"""FastAPI dependencies that authenticate the caller and enforce role permissions."""
from dataclasses import dataclass
from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.permissions import Action, Resource, Role, can_do, can_read
from app.core.security import TokenError, decode_access_token

_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: int
    business_id: int  # always taken from the signed token, never from the request body or URL
    role: Role


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    """401 unless the request carries a valid, unexpired access token."""
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    try:
        claims = decode_access_token(credentials.credentials)
    except TokenError:
        raise unauthorized from None
    # TODO(database): also confirm the user still exists and is active, so a deactivated or
    # demoted user loses access before the token (15 minutes) expires.
    return CurrentUser(id=claims.user_id, business_id=claims.business_id, role=claims.role)


def require_read(resource: Resource) -> Callable[..., CurrentUser]:
    """403 unless the caller's role may read this resource."""

    def dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not can_read(user.role, resource):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Your role cannot access this resource")
        return user

    return dependency


def require_action(action: Action) -> Callable[..., CurrentUser]:
    """403 unless the caller's role may perform this action."""

    def dependency(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not can_do(user.role, action):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Your role cannot perform this action")
        return user

    return dependency
