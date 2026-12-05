from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    anthropic_api_key: str = ""
    openai_api_key: str = ""
    postgres_dsn: str = ""
    redis_url: str = ""
    qdrant_url: str = ""
    cors_origins: str = "http://localhost:5174"
    runbooks_dir: str = ""
    logfire_token: str = ""


settings = Settings()
