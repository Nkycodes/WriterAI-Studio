from __future__ import annotations

from functools import lru_cache
import os
from pathlib import Path
from typing import List
from dotenv import load_dotenv

_SERVICE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(_SERVICE_DIR / ".env", override=False)


class EnvValidationError(RuntimeError):
    """Raised when required ADK service environment variables are missing or invalid."""


class ADKSettings:
    def __init__(self) -> None:
        self.port: int = int(os.getenv("PORT", "8000"))
        self.google_api_key: str = os.getenv("GOOGLE_API_KEY", "").strip()
        self.supabase_url: str = os.getenv("SUPABASE_URL", "").strip()
        self.supabase_service_role_key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        self.adk_service_token: str = os.getenv("ADK_SERVICE_TOKEN", "").strip()
        self.google_genai_use_vertexai: str = (
            os.getenv("GOOGLE_GENAI_USE_VERTEXAI", "FALSE").strip().upper()
        )
        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

    def validate_startup(self) -> None:
        """Validate required configuration at startup without printing any secret values."""
        missing: List[str] = []
        invalid: List[str] = []

        if not self.google_api_key:
            missing.append("GOOGLE_API_KEY")
        if not self.supabase_url:
            missing.append("SUPABASE_URL")
        elif not self.supabase_url.startswith(("https://", "http://")):
            invalid.append("SUPABASE_URL (must start with https:// or http://)")
        if not self.supabase_service_role_key:
            missing.append("SUPABASE_SERVICE_ROLE_KEY")
        if not self.adk_service_token:
            missing.append("ADK_SERVICE_TOKEN")
        if self.google_genai_use_vertexai != "FALSE":
            invalid.append("GOOGLE_GENAI_USE_VERTEXAI (must be FALSE for Google AI Studio API key auth)")

        problems: List[str] = []
        if missing:
            problems.append(f"Missing required environment variables: {', '.join(missing)}")
        if invalid:
            problems.append(f"Invalid environment configuration: {'; '.join(invalid)}")

        if problems:
            raise EnvValidationError(
                "ADK service startup configuration failed. " + " | ".join(problems)
            )


@lru_cache
def get_settings() -> ADKSettings:
    return ADKSettings()
