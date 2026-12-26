"""Smoke tests for the BiasLens health endpoint."""

from fastapi.testclient import TestClient

from biaslens import __version__
from biaslens.api.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "biaslens",
        "version": __version__,
    }
