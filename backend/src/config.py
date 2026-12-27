from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ROOT = Path(__file__).resolve().parent.parent
_REPO_ROOT = _BACKEND_ROOT.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(
            _BACKEND_ROOT / ".env",
            _REPO_ROOT / ".env",
        ),
        extra="ignore",
    )

    anthropic_api_key: str = ""
    openai_api_key: str = ""
    postgres_dsn: str = ""
    redis_url: str = ""
    cors_origins: str = "http://localhost:5174"
    runbooks_dir: str = ""
    logfire_token: str = ""
    # When false, API starts with an empty vector index until POST /v1/knowledge/reindex.
    startup_ingest: bool = Field(default=True, validation_alias="INCIDENT_COPILOT_STARTUP_INGEST")


settings = Settings()
