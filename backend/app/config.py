import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="TESTPILOT_", env_file=".env", extra="ignore")

    env: str = "local"
    version: str = "0.1.0"

    database_url: str = "sqlite:///./var/testpilot.db"
    evidence_dir: Path = Path("var/evidence")
    upload_dir: Path = Path("var/uploads")

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    llm_provider: str = "mock"
    llm_model: str = "testpilot-mock-1"
    llm_base_url: str | None = None
    llm_timeout_s: float = 30.0
    llm_max_retries: int = 3
    provider_allowed_hosts: str = ""
    port: int = 8000

    max_llm_calls: int = 80
    max_tokens: int = 150_000
    max_exploration_steps: int = 40
    max_exploration_depth: int = 3
    max_retries: int = 1

    demo_base_url: str | None = None
    frontend_url: str = "http://127.0.0.1:5173"
    target_allowlist: str = "localhost,127.0.0.1,::1"
    seed_demo: bool = False

    def ensure_dirs(self) -> None:
        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    def runtime_demo_base_url(self, external_url: str | None = None) -> str:
        if self.demo_base_url:
            return f"{self.demo_base_url.rstrip('/')}/"
        configured = external_url or os.getenv("RENDER_EXTERNAL_URL")
        if configured:
            return f"{configured.rstrip('/')}/demo/"
        return "http://127.0.0.1:8000/demo/"


settings = Settings()
