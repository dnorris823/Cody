"""Runtime configuration, read from the environment.

Secrets never live in this repository. Phase 4 of the plan puts them in
root-owned env files at mode 0600, outside any git tree, and passes them to the
container through `env_file`. `.env.example` documents the names and nothing
else.
"""

from __future__ import annotations

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Everything Cody needs to start."""

    model_config = SettingsConfigDict(
        env_prefix="CODY_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        frozen=True,
    )

    anthropic_api_key: SecretStr = Field(
        description=(
            "A key created for this server alone, with a spend limit set before "
            "the first run. Separate so it can be revoked without touching "
            "anything else."
        ),
    )

    model: str = Field(
        default="claude-opus-5",
        description="Model for both the chat half and the worker.",
    )

    database_url: SecretStr = Field(
        description="Postgres holding family memory. The authoritative store, per D7.",
    )

    timezone: str = Field(
        default="America/Los_Angeles",
        description="Used for the morning digest and for anything date-shaped.",
    )

    digest_hour: int = Field(
        default=6,
        ge=0,
        le=23,
        description="Local hour the morning digest is written.",
    )

    log_level: str = Field(default="INFO")


def load_settings() -> Settings:
    """Read settings from the environment.

    Kept as a function rather than a module-level instance so that importing
    `cody` does not fail on a machine without the environment set.
    """
    return Settings()  # type: ignore[call-arg]  # values come from the environment
