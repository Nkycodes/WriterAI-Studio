from pathlib import Path
import sys
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import ADKSettings, EnvValidationError  # noqa: E402
from app.main import app  # noqa: E402


def test_startup_validation_fails_loudly_without_exposing_secrets(monkeypatch):
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.delenv("ADK_SERVICE_TOKEN", raising=False)
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "FALSE")

    settings = ADKSettings()
    with pytest.raises(EnvValidationError) as exc_info:
        settings.validate_startup()

    msg = str(exc_info.value)
    assert "GOOGLE_API_KEY" in msg
    assert "SUPABASE_URL" in msg
    assert "SUPABASE_SERVICE_ROLE_KEY" in msg
    assert "ADK_SERVICE_TOKEN" in msg


def test_startup_validation_rejects_vertexai_true(monkeypatch):
    monkeypatch.setenv("GOOGLE_API_KEY", "test-only-key")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role")
    monkeypatch.setenv("ADK_SERVICE_TOKEN", "test-internal-token-12345")
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "TRUE")

    settings = ADKSettings()
    with pytest.raises(EnvValidationError) as exc_info:
        settings.validate_startup()
    assert "GOOGLE_GENAI_USE_VERTEXAI" in str(exc_info.value)


def test_internal_endpoints_require_service_token(monkeypatch):
    monkeypatch.setenv("GOOGLE_API_KEY", "test-only-key")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role")
    monkeypatch.setenv("ADK_SERVICE_TOKEN", "test-internal-token-12345")
    monkeypatch.setenv("GOOGLE_GENAI_USE_VERTEXAI", "FALSE")

    from app.config import get_settings
    get_settings.cache_clear()

    with TestClient(app) as client:
        # Missing token -> 401
        r_missing = client.post(
            "/internal/adk/workspace/run",
            json={"category": "novel_writing", "prompt": "Test scene"},
        )
        assert r_missing.status_code == 401

        # Wrong token -> 401
        r_wrong = client.post(
            "/internal/adk/workspace/run",
            headers={"X-ADK-Service-Token": "wrong-token"},
            json={"category": "novel_writing", "prompt": "Test scene"},
        )
        assert r_wrong.status_code == 401

        # Valid token -> invokes ADK pipeline
        async def fake_ws(**kwargs):
            return {
                "workflow": "Novel Writing Pipeline",
                "model": "gemini-3.5-flash-lite",
                "output_text": "Generated test prose.",
                "agent_trace": [],
                "total_duration_ms": 50,
            }

        with patch("app.main.run_workspace_workflow", side_effect=fake_ws):
            r_ok = client.post(
                "/internal/adk/workspace/run",
                headers={"X-ADK-Service-Token": "test-internal-token-12345"},
                json={"category": "novel_writing", "prompt": "Test scene"},
            )
            assert r_ok.status_code == 200
            assert r_ok.json()["output_text"] == "Generated test prose."

    get_settings.cache_clear()
