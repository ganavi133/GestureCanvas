from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_ignore_empty=True,
    )

    database_url: str
    app_origin: str = "http://localhost:5173"
    oauth_state_secret: SecretStr = Field(min_length=32)
    quiz_provider: Literal["ollama", "openai", "groq", "gemini", "fallback"] = "ollama"
    ollama_quiz_model: str = "qwen2.5:7b"
    gemini_api_key: SecretStr | None = None
    gemini_quiz_model: str = "gemini-3.1-flash-lite"
    groq_api_key: SecretStr | None = None
    groq_quiz_model: str = "openai/gpt-oss-120b"
    openai_api_key: SecretStr | None = None
    openai_quiz_model: str = "gpt-4.1-mini"
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None

    @field_validator("app_origin")
    @classmethod
    def validate_origin(cls, value: str) -> str:
        origin = urlsplit(value)
        if (
            not origin.hostname
            or origin.username is not None
            or origin.password is not None
            or value != f"{origin.scheme}://{origin.netloc}"
        ):
            raise ValueError("APP_ORIGIN must be an origin without credentials or a path")
        local = origin.hostname in {"localhost", "127.0.0.1", "::1"}
        if origin.scheme != "https" and not (origin.scheme == "http" and local):
            raise ValueError("APP_ORIGIN must use HTTPS outside local development")
        return value

    @property
    def secure_cookies(self) -> bool:
        return self.app_origin.startswith("https://")
