"""Authentication: only a valid, unexpired access token signed by us is accepted."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from app.core.config import settings
from app.core.permissions import Role
from app.core.security import (
    ALGORITHM,
    TokenError,
    create_access_token,
    decode_access_token,
    validate_security_config,
)
from app.main import app
from tests.helpers import auth

SECRET = settings.APP_SECRET_KEY


def _payload(**overrides):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "10",
        "business_id": 1,
        "role": "manager",
        "typ": "access",
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    payload.update(overrides)
    return {k: v for k, v in payload.items() if v is not None}


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_valid_token_is_accepted(client):
    assert client.get("/api/v1/employees", headers=auth(Role.MANAGER)).status_code == 200


def test_no_header_is_401(client):
    response = client.get("/api/v1/employees")
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "token",
    [
        "not-a-jwt",
        jwt.encode(_payload(), "some-other-secret-that-is-long-enough-123456", algorithm=ALGORITHM),
        jwt.encode(_payload(), "", algorithm="none"),  # unsigned token
        jwt.encode(_payload(exp=datetime.now(timezone.utc) - timedelta(minutes=1)), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(typ="refresh"), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(role="superuser"), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(role=None), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(business_id=None), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(sub="abc"), SECRET, algorithm=ALGORITHM),
        jwt.encode(_payload(exp=None), SECRET, algorithm=ALGORITHM),
    ],
    ids=[
        "garbage", "wrong-secret", "alg-none", "expired", "refresh-type",
        "unknown-role", "missing-role", "missing-business", "non-numeric-sub", "no-expiry",
    ],
)
def test_bad_tokens_are_401(client, token):
    assert client.get("/api/v1/employees", headers=_bearer(token)).status_code == 401


def test_non_bearer_scheme_is_401(client):
    assert client.get("/api/v1/employees", headers={"Authorization": "Basic dXNlcjpwYXNz"}).status_code == 401


def test_token_role_cannot_be_changed_without_the_secret(client):
    """Rewriting a viewer token's payload to say admin breaks the signature."""
    token = create_access_token(user_id=1, business_id=1, role=Role.VIEWER)
    header, _old_payload, signature = token.split(".")
    forged_payload = jwt.utils.base64url_encode(
        b'{"sub":"1","business_id":1,"role":"admin","typ":"access","iat":1,"exp":9999999999}'
    ).decode()
    forged = f"{header}.{forged_payload}.{signature}"
    assert client.get("/api/v1/employees", headers=_bearer(forged)).status_code == 401

def test_decode_returns_claims():
    token = create_access_token(user_id=7, business_id=3, role=Role.SUPERVISOR)
    claims = decode_access_token(token)
    assert (claims.user_id, claims.business_id, claims.role) == (7, 3, Role.SUPERVISOR)


def test_decode_rejects_garbage():
    with pytest.raises(TokenError):
        decode_access_token("nope")


def test_weak_secret_is_refused_outside_development(monkeypatch):
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "APP_SECRET_KEY", "change_me_in_production")
    with pytest.raises(RuntimeError):
        validate_security_config()
    with pytest.raises(RuntimeError):
        create_access_token(user_id=1, business_id=1, role=Role.ADMIN)


def test_short_secret_is_refused_outside_development(monkeypatch):
    monkeypatch.setattr(settings, "APP_ENV", "production")
    monkeypatch.setattr(settings, "APP_SECRET_KEY", "too-short")
    with pytest.raises(RuntimeError):
        validate_security_config()


HTTP_METHODS = {"get", "post", "put", "patch", "delete"}


def _protected_routes():
    # The OpenAPI schema lists every route, including routers included lazily
    # (app.routes does not flatten those in this FastAPI version).
    for path, operations in sorted(app.openapi()["paths"].items()):
        if path.startswith("/api/v1") and not path.startswith("/api/v1/twilio"):
            for method in sorted(set(operations) & HTTP_METHODS):
                yield method.upper(), path


PROTECTED = list(_protected_routes())


def test_no_route_is_hidden_from_the_inventory():
    """A route with include_in_schema=False would escape the anonymous-access check."""
    from fastapi.routing import APIRoute

    def walk(routes):
        for r in routes:
            if isinstance(r, APIRoute):
                yield r
            inner = getattr(r, "router", None) or getattr(r, "original_router", None)
            if inner is not None:
                yield from walk(inner.routes)

    hidden = [r.path for r in walk(app.routes) if not r.include_in_schema]
    assert hidden == []


def test_route_inventory_is_not_empty():
    # Guards against the inventory test below passing because no routes were found.
    # tickets 7 + commitments 3 + employees 2 + dashboard 1 = 13 today; it only grows.
    assert len(PROTECTED) >= 13


@pytest.mark.parametrize("method,path", PROTECTED, ids=[f"{m} {p}" for m, p in PROTECTED])
def test_every_api_route_rejects_anonymous_requests(client, method, path):
    """Any route added later without authentication fails here."""
    concrete = path.replace("{ticket_id}", "1").replace("{commitment_id}", "1")
    assert "{" not in concrete, f"Add a substitution for the path parameter in {path}"
    assert client.request(method, concrete).status_code == 401
    assert client.request(method, concrete, headers=_bearer("bad.token.value")).status_code == 401


def test_twilio_webhooks_use_signatures_not_bearer_tokens(client):
    # They are called by Twilio, which has no user token. Their own check is the signature.
    assert client.post("/api/v1/twilio/call-status").status_code != 401
