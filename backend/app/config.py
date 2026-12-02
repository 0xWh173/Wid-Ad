from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "WIFI GUARD"
    app_version: str = "2.0.0"
    database_path: str = "./data/wifiguard.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    scan_interval_sec: float = 5.0

    # Attack detection thresholds (per sliding window)
    window_seconds: int = 10
    deauth_threshold: int = 8
    disassoc_threshold: int = 8
    beacon_flood_threshold: int = 25
    auth_anomaly_threshold: int = 10
    probe_anomaly_threshold: int = 20

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def ensure_dirs(self) -> None:
        Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)


settings = Settings()
