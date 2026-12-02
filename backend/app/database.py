import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .config import settings

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS WirelessInterfaces (
    name TEXT PRIMARY KEY,
    os_name TEXT NOT NULL,
    mac_address TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'UNKNOWN',
    mode TEXT NOT NULL DEFAULT 'managed',
    monitor_capable INTEGER NOT NULL DEFAULT 0,
    supported_bands TEXT NOT NULL DEFAULT '',
    current_ssid TEXT NOT NULL DEFAULT '',
    current_bssid TEXT NOT NULL DEFAULT '',
    current_channel INTEGER NOT NULL DEFAULT 0,
    capability_note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS TrustedNetworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ssid TEXT NOT NULL,
    bssid TEXT NOT NULL,
    security TEXT NOT NULL DEFAULT 'WPA2',
    channel INTEGER NOT NULL DEFAULT 1,
    vendor TEXT NOT NULL DEFAULT 'Unknown',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(ssid, bssid)
);

CREATE TABLE IF NOT EXISTS AccessPoints (
    bssid TEXT PRIMARY KEY,
    ssid TEXT NOT NULL,
    channel INTEGER NOT NULL DEFAULT 1,
    frequency_band TEXT NOT NULL DEFAULT '2.4GHz',
    signal_strength INTEGER NOT NULL DEFAULT 0,
    security TEXT NOT NULL DEFAULT 'Unknown',
    vendor TEXT NOT NULL DEFAULT 'Unknown',
    trust_status TEXT NOT NULL DEFAULT 'UNKNOWN', -- TRUSTED | UNKNOWN | SUSPICIOUS | ROGUE
    suspicion_score INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS DeviceFingerprints (
    mac TEXT PRIMARY KEY,
    vendor TEXT NOT NULL DEFAULT 'Unknown',
    device_type TEXT NOT NULL DEFAULT 'UNKNOWN', -- AP | CLIENT | UNKNOWN
    associated_bssid TEXT NOT NULL DEFAULT '',
    is_randomized INTEGER NOT NULL DEFAULT 0,
    trust_status TEXT NOT NULL DEFAULT 'UNKNOWN',
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ScanSessions (
    session_id TEXT PRIMARY KEY,
    interface_name TEXT NOT NULL,
    mode TEXT NOT NULL, -- OS_DISCOVERY | PASSIVE_MONITOR | DEMO_PCAP
    status TEXT NOT NULL, -- RUNNING | STOPPED | FAILED
    aps_observed INTEGER NOT NULL DEFAULT 0,
    events_generated INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS NetworkObservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES ScanSessions(session_id) ON DELETE CASCADE,
    bssid TEXT NOT NULL,
    ssid TEXT NOT NULL,
    channel INTEGER NOT NULL DEFAULT 1,
    signal_strength INTEGER NOT NULL DEFAULT 0,
    security TEXT NOT NULL DEFAULT 'Unknown',
    is_demo INTEGER NOT NULL DEFAULT 0,
    observed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS SecurityEvents (
    event_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL, -- INFO | LOW | MEDIUM | HIGH | CRITICAL
    ssid TEXT NOT NULL DEFAULT '',
    bssid TEXT NOT NULL DEFAULT '',
    source_mac TEXT NOT NULL DEFAULT '',
    dest_mac TEXT NOT NULL DEFAULT '',
    channel INTEGER NOT NULL DEFAULT 0,
    frequency INTEGER NOT NULL DEFAULT 1,
    summary TEXT NOT NULL,
    evidence_json TEXT NOT NULL DEFAULT '{}',
    is_demo INTEGER NOT NULL DEFAULT 0,
    acknowledged INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ThreatDetections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL REFERENCES SecurityEvents(event_id) ON DELETE CASCADE,
    detector TEXT NOT NULL, -- ROGUE_AP | EVIL_TWIN | ATTACK_ENGINE | CORRELATION
    bssid TEXT NOT NULL DEFAULT '',
    ssid TEXT NOT NULL DEFAULT '',
    suspicion_score INTEGER NOT NULL DEFAULT 0,
    indicators_json TEXT NOT NULL DEFAULT '[]',
    explanation TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ResponseActions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL REFERENCES SecurityEvents(event_id) ON DELETE CASCADE,
    action_type TEXT NOT NULL, -- ACKNOWLEDGE | RESOLVE | MITIGATION_APPLIED
    recommendation TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'operator',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ApplicationSettings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ap_ssid ON AccessPoints(ssid);
CREATE INDEX IF NOT EXISTS idx_events_sev ON SecurityEvents(severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_obs_bssid ON NetworkObservations(bssid, observed_at DESC);
"""

DEFAULT_SETTINGS = {
    "crt_effects": "true",
    "crt_flicker": "true",
    "scan_interval_sec": str(settings.scan_interval_sec),
    "window_seconds": str(settings.window_seconds),
    "deauth_threshold": str(settings.deauth_threshold),
    "disassoc_threshold": str(settings.disassoc_threshold),
    "beacon_flood_threshold": str(settings.beacon_flood_threshold),
    "auth_anomaly_threshold": str(settings.auth_anomaly_threshold),
    "probe_anomaly_threshold": str(settings.probe_anomaly_threshold),
}


def init_db(db_path: str | None = None) -> None:
    target = db_path or settings.database_path
    Path(target).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(target) as conn:
        conn.executescript(SCHEMA_SQL)
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO ApplicationSettings (key, value, updated_at) VALUES (?, ?, datetime('now'))",
                (k, v),
            )
        conn.commit()


@contextmanager
def get_conn(db_path: str | None = None) -> Iterator[sqlite3.Connection]:
    target = db_path or settings.database_path
    conn = sqlite3.connect(target, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
    finally:
        conn.close()
