"""Runtime configuration, read from the environment.

Secrets never live in this repository. Phase 4 of the plan puts them in
root-owned env files at mode 0600 under `/etc/cody`, outside any git tree.
`.env.example` documents the names and nothing else.
"""

from __future__ import annotations

from pathlib import Path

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
        description="Model for the chat half and for routine runs.",
    )

    # Memory. D8 and D9 in docs/ARCHITECTURE.md.

    memory_root: Path = Field(
        default=Path("/srv/cody/memory"),
        description="The markdown memory tree. A git repo, pushed to private GitHub nightly.",
    )

    state_dir: Path = Field(
        default=Path("/srv/cody/state"),
        description=(
            "Machine state, such as routine last-run times. Deliberately outside "
            "memory_root so a timestamp every fifteen minutes does not bury the "
            "family's own edits in git noise."
        ),
    )

    briefs_dir: Path = Field(
        default=Path("/srv/cody/briefs"),
        description="Generated briefs, one file per person per cycle.",
    )

    # Household.

    timezone: str = Field(
        default="America/Los_Angeles",
        description="Routine schedules are read in this zone, not UTC.",
    )

    # Delivery. D12.

    ntfy_url: str = Field(
        default="http://127.0.0.1:8080",
        description="Self-hosted ntfy, reachable on the tailnet. Briefs push to the phones.",
    )

    # Ingest. D11. Read-only scopes only.

    google_credentials_file: Path = Field(
        default=Path("/etc/cody/google-credentials.json"),
        description="OAuth client for Gmail and Calendar.",
    )

    google_token_file: Path = Field(
        default=Path("/etc/cody/google-token.json"),
        description="Stored refresh token. Root-owned, 0600, never in a git tree.",
    )

    log_level: str = Field(default="INFO")

    @property
    def routines_dir(self) -> Path:
        """Routine files live inside memory so they are hand-editable and versioned."""
        return self.memory_root / "routines"

    @property
    def routine_state_file(self) -> Path:
        return self.state_dir / "routines.json"


def load_settings() -> Settings:
    """Read settings from the environment.

    Kept as a function rather than a module-level instance so that importing
    `cody` does not fail on a machine without the environment set.
    """
    return Settings()  # type: ignore[call-arg]  # values come from the environment
