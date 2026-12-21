from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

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
