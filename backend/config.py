from __future__ import annotations

import os
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Server & App
    app_name: str = "OmniScrape Engine"
    app_version: str = "1.0.0"
    app_debug: bool = Field(default=False, validation_alias="OMNISCRAPE_DEBUG")
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: str = "*"

    # Storage Paths (Self-contained in backend/)
    base_dir: Path = Path(__file__).resolve().parent
    data_dir: Path = base_dir / "data"
    scraped_dir: Path = base_dir / "scraped_data"
    database_url: str = f"sqlite:///{base_dir / 'data' / 'scraper.db'}"

    # Scraper Engine Core Config
    scraper_max_concurrent_sessions: int = 4
    scraper_max_workers_per_session: int = 8
    scraper_request_delay_ms: int = 200
    scraper_respect_robots: bool = False
    scraper_proxies: str = ""  # Comma-separated proxies e.g. "http://user:pass@host:port,http://..."
    scraper_enabled_sources: str = "bing,wikimedia,openverse,duckduckgo,flickr"
    flickr_api_key: str = ""

    # Browser Automation (Playwright / Chromium)
    scraper_browser_headless: bool = True
    scraper_browser_executable_path: str = ""
    scraper_captcha_wait_seconds: int = 90

    # AI & Gemini Configuration
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # Scheduler Configuration
    scheduler_enabled: bool = True
    scheduler_timezone: str = "UTC"

    # Webhook Notifications
    webhook_url: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        if not self.cors_origins:
            return ["*"]
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def scraper_proxy_list(self) -> list[str]:
        if not self.scraper_proxies:
            return []
        return [p.strip() for p in self.scraper_proxies.split(",") if p.strip()]

    @property
    def scraper_enabled_source_list(self) -> list[str]:
        if not self.scraper_enabled_sources:
            return ["bing", "wikimedia", "openverse", "duckduckgo"]
        return [s.strip().lower() for s in self.scraper_enabled_sources.split(",") if s.strip()]


_settings_instance: Settings | None = None


def get_settings() -> Settings:
    global _settings_instance
    if _settings_instance is None:
        _settings_instance = Settings()
    return _settings_instance
