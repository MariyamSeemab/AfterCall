import pytest

from tests.helpers import FakeRepo  # sets the test environment before the app is imported
from fastapi.testclient import TestClient

from app.main import app
from app.services.repository import get_repository


@pytest.fixture
def repo():
    return FakeRepo()


@pytest.fixture
def client(repo):
    app.dependency_overrides[get_repository] = lambda: repo
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def bare_client():
    """Client with the real (unavailable) repository, as the app ships today."""
    with TestClient(app) as c:
        yield c
