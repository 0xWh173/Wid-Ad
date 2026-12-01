import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from .config import settings
from .database import get_conn, init_db
from .detection.correlation import get_recommendations
from .monitor_service import engine
from .reports import build_wireless_pdf_report
from .wireless.oui_lookup import lookup_oui, normalize_mac


class TrustedNetworkIn(BaseModel):
    ssid: str = Field(min_length=1, max_length=64)
    bssid: str = Field(min_length=11, max_length=20)
    security: str = "WPA2"
    channel: int = Field(default=1, ge=1, le=233)
    notes: str = ""


class ResponseActionIn(BaseModel):
    action_type: str = Field(pattern="^(ACKNOWLEDGE|RESOLVE|MITIGATION_APPLIED)$")
    recommendation: str = ""
    notes: str = ""


class SettingsIn(BaseModel):
    crt_effects: bool | None = None
    crt_flicker: bool | None = None
    scan_interval_sec: float | None = Field(default=None, ge=1.0, le=60.0)
    window_seconds: int | None = Field(default=None, ge=2, le=120)
    deauth_threshold: int | None = Field(default=None, ge=2, le=200)
    disassoc_threshold: int | None = Field(default=None, ge=2, le=200)
    beacon_flood_threshold: int | None = Field(default=None, ge=5, le=500)
    auth_anomaly_threshold: int | None = Field(default=None, ge=2, le=200)
    probe_anomaly_threshold: int | None = Field(default=None, ge=5, le=500)


class TerminalCommandIn(BaseModel):
    command: str = Field(min_length=1, max_length=120)


class MockWifiIn(BaseModel):
    ssid: str = Field(default="", max_length=64)
    bssid: str = Field(default="", max_length=20)
    security: str = "OPEN"
    channel: int = Field(default=6, ge=1, le=233)
    signal_strength: int = Field(default=88, ge=1, le=100)
    trust_status: str = Field(default="ROGUE", pattern="^(ROGUE|SUSPICIOUS|UNKNOWN|TRUSTED)$")
    reason: str = ""


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_dirs()
    init_db()
    engine.refresh_interfaces()
    yield
    await engine.stop_monitoring()


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _dashboard_summary() -> dict[str, Any]:
    with get_conn() as conn:
        aps = [dict(r) for r in conn.execute("SELECT * FROM AccessPoints ORDER BY last_seen DESC").fetchall()]
        events = [dict(r) for r in conn.execute("SELECT * FROM SecurityEvents ORDER BY created_at DESC LIMIT 50").fetchall()]
        ifaces = [dict(r) for r in conn.execute("SELECT * FROM WirelessInterfaces").fetchall()]

    total_aps = len(aps)
    trusted = sum(1 for a in aps if a["trust_status"] == "TRUSTED")
    unknown = sum(1 for a in aps if a["trust_status"] == "UNKNOWN")
    suspicious = sum(1 for a in aps if a["trust_status"] == "SUSPICIOUS")
    rogue = sum(1 for a in aps if a["trust_status"] == "ROGUE")
    critical_events = sum(1 for e in events if e["severity"] == "CRITICAL")

    return {
        "monitoring": engine.monitoring,
        "mode": engine.active_mode,
        "session_id": engine.active_session_id,
        "last_error": engine.last_error,
        "interfaces": ifaces,
        "total_aps": total_aps,
        "trusted_aps": trusted,
        "unknown_aps": unknown,
        "suspicious_aps": suspicious,
        "rogue_aps": rogue,
        "total_events": len(events),
        "critical_events": critical_events,
        "recent_events": events[:10],
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ONLINE",
        "app": settings.app_name,
        "version": settings.app_version,
        "monitoring": engine.monitoring,
        "database_ready": Path(settings.database_path).exists(),
    }


@app.get("/api/dashboard")
def dashboard() -> dict[str, Any]:
    return _dashboard_summary()


@app.get("/api/interfaces")
def get_interfaces() -> list[dict[str, Any]]:
    return engine.refresh_interfaces()


@app.post("/api/monitor/scan-once")
async def scan_once() -> dict[str, Any]:
    return await engine.run_one_shot_os_scan()


@app.post("/api/monitor/start")
async def start_monitor() -> dict[str, Any]:
    return await engine.start_monitoring()


@app.post("/api/monitor/stop")
async def stop_monitor() -> dict[str, Any]:
    return await engine.stop_monitoring()


@app.post("/api/monitor/demo-replay")
async def demo_replay() -> dict[str, Any]:
    return await engine.run_demo_pcap_replay()


@app.delete("/api/monitor/demo-data")
async def clear_demo_data() -> dict[str, Any]:
    with get_conn() as conn:
        conn.execute("DELETE FROM SecurityEvents WHERE is_demo = 1")
        conn.execute("DELETE FROM AccessPoints WHERE is_demo = 1")
        conn.execute("DELETE FROM NetworkObservations WHERE is_demo = 1")
        conn.execute("DELETE FROM ScanSessions WHERE mode = 'DEMO_PCAP'")
        conn.commit()
    await engine.broadcaster.broadcast({"type": "scan_updated", "cleared_demo": True})
    return {"cleared": True}


@app.get("/api/access-points")
def list_access_points(trust_status: str = "", search: str = "") -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if trust_status and trust_status != "ALL":
        clauses.append("trust_status = ?")
        params.append(trust_status.upper())
    if search.strip():
        like = f"%{search.strip().lower()}%"
        clauses.append("(LOWER(ssid) LIKE ? OR LOWER(bssid) LIKE ? OR LOWER(vendor) LIKE ?)")
        params.extend([like, like, like])
    where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    with get_conn() as conn:
        rows = conn.execute(f"SELECT * FROM AccessPoints {where} ORDER BY suspicion_score DESC, last_seen DESC", params).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/trusted-networks")
def list_trusted() -> list[dict[str, Any]]:
    with get_conn() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM TrustedNetworks ORDER BY created_at DESC").fetchall()]


@app.post("/api/trusted-networks")
def add_trusted(payload: TrustedNetworkIn) -> dict[str, Any]:
    bssid = normalize_mac(payload.bssid)
    vendor = lookup_oui(bssid)
    now = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO TrustedNetworks (ssid, bssid, security, channel, vendor, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(ssid, bssid) DO UPDATE SET security=excluded.security, channel=excluded.channel, notes=excluded.notes
            """,
            (payload.ssid.strip(), bssid, payload.security, payload.channel, vendor, payload.notes, now),
        )
        conn.execute("UPDATE AccessPoints SET trust_status = 'TRUSTED', suspicion_score = 0 WHERE bssid = ? AND ssid = ?", (bssid, payload.ssid.strip()))
        conn.commit()
    return {"ssid": payload.ssid.strip(), "bssid": bssid, "vendor": vendor}


@app.delete("/api/trusted-networks/{item_id}")
def delete_trusted(item_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        conn.execute("DELETE FROM TrustedNetworks WHERE id = ?", (item_id,))
        conn.commit()
    return {"deleted": item_id}


@app.get("/api/events")
def list_events(severity: str = "", search: str = "") -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if severity and severity != "ALL":
        clauses.append("severity = ?")
        params.append(severity.upper())
    if search.strip():
        like = f"%{search.strip().lower()}%"
        clauses.append("(LOWER(event_type) LIKE ? OR LOWER(ssid) LIKE ? OR LOWER(bssid) LIKE ? OR LOWER(summary) LIKE ?)")
        params.extend([like, like, like, like])
    where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
    with get_conn() as conn:
        rows = conn.execute(f"SELECT * FROM SecurityEvents {where} ORDER BY created_at DESC LIMIT 200", params).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["evidence"] = json.loads(d.pop("evidence_json", "{}") or "{}")
            d["recommendations"] = get_recommendations(d["event_type"])
            out.append(d)
        return out


@app.post("/api/events/{event_id}/respond")
def respond_to_event(event_id: str, payload: ResponseActionIn) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        ev = conn.execute("SELECT event_id FROM SecurityEvents WHERE event_id = ?", (event_id,)).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Security event not found.")
        conn.execute(
            "INSERT INTO ResponseActions (event_id, action_type, recommendation, notes, created_at) VALUES (?, ?, ?, ?, ?)",
            (event_id, payload.action_type, payload.recommendation, payload.notes, now),
        )
        if payload.action_type in ("ACKNOWLEDGE", "RESOLVE", "MITIGATION_APPLIED"):
            conn.execute("UPDATE SecurityEvents SET acknowledged = 1 WHERE event_id = ?", (event_id,))
        conn.commit()
    return {"event_id": event_id, "action_type": payload.action_type}


@app.get("/api/response-history")
def response_history() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT ra.*, se.event_type, se.severity, se.ssid, se.bssid
            FROM ResponseActions ra
            JOIN SecurityEvents se ON se.event_id = ra.event_id
            ORDER BY ra.created_at DESC
            LIMIT 100
            """
        ).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/devices")
def list_devices() -> list[dict[str, Any]]:
    with get_conn() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM DeviceFingerprints ORDER BY last_seen DESC").fetchall()]


@app.get("/api/topology")
def topology() -> dict[str, Any]:
    with get_conn() as conn:
        aps = [dict(r) for r in conn.execute("SELECT * FROM AccessPoints").fetchall()]
        devices = [dict(r) for r in conn.execute("SELECT * FROM DeviceFingerprints WHERE device_type = 'CLIENT'").fetchall()]
    nodes = [
        {
            "id": a["bssid"],
            "label": a["ssid"],
            "kind": "AP",
            "status": a["trust_status"],
            "channel": a["channel"],
            "signal": a["signal_strength"],
            "security": a["security"],
            "vendor": a["vendor"],
            "is_demo": bool(a["is_demo"]),
        }
        for a in aps
    ]
    edges = []
    ap_ids = {a["bssid"] for a in aps}
    for dev in devices:
        nodes.append(
            {
                "id": dev["mac"],
                "label": dev["vendor"],
                "kind": "CLIENT",
                "status": dev["trust_status"],
                "vendor": dev["vendor"],
                "is_demo": False,
            }
        )
        if dev["associated_bssid"] in ap_ids:
            edges.append({"source": dev["mac"], "target": dev["associated_bssid"]})
    return {"nodes": nodes, "edges": edges}


@app.get("/api/sessions")
def list_sessions() -> list[dict[str, Any]]:
    with get_conn() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM ScanSessions ORDER BY started_at DESC LIMIT 50").fetchall()]


@app.get("/api/reports/export.json")
def export_json() -> Response:
    with get_conn() as conn:
        aps = [dict(r) for r in conn.execute("SELECT * FROM AccessPoints ORDER BY last_seen DESC").fetchall()]
        events = [dict(r) for r in conn.execute("SELECT * FROM SecurityEvents ORDER BY created_at DESC").fetchall()]
    payload = {"summary": _dashboard_summary(), "access_points": aps, "security_events": events}
    return JSONResponse(content=payload, headers={"Content-Disposition": 'attachment; filename="wifiguard-report.json"'})


@app.get("/api/reports/export.pdf")
def export_pdf() -> Response:
    with get_conn() as conn:
        aps = [dict(r) for r in conn.execute("SELECT * FROM AccessPoints ORDER BY last_seen DESC").fetchall()]
        events = [dict(r) for r in conn.execute("SELECT * FROM SecurityEvents ORDER BY created_at DESC").fetchall()]
    pdf = build_wireless_pdf_report(_dashboard_summary(), aps, events)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="wifiguard-report.pdf"'})


@app.get("/api/settings")
def get_settings() -> dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute("SELECT key, value FROM ApplicationSettings").fetchall()
    return {"settings": {r["key"]: r["value"] for r in rows}}


@app.put("/api/settings")
def update_settings(payload: SettingsIn) -> dict[str, Any]:
    updates: dict[str, str] = {}
    for k, v in payload.model_dump(exclude_none=True).items():
        updates[k] = ("true" if v else "false") if isinstance(v, bool) else str(v)
    with get_conn() as conn:
        for k, v in updates.items():
            conn.execute(
                "INSERT INTO ApplicationSettings (key, value, updated_at) VALUES (?, ?, datetime('now')) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
                (k, v),
            )
        conn.commit()
        rows = conn.execute("SELECT key, value FROM ApplicationSettings").fetchall()
    cfg = {r["key"]: r["value"] for r in rows}
    engine.attack_detector.update_thresholds(cfg)
    return {"settings": cfg}


@app.post("/api/terminal/exec")
async def terminal_exec(payload: TerminalCommandIn) -> dict[str, Any]:
    cmd = payload.command.strip().upper()
    if cmd == "HELP":
        return {"output": "COMMANDS: HELP | STATUS | INTERFACES | SCAN | START | STOP | DEMO | CLEAR_DEMO"}
    if cmd == "STATUS":
        s = _dashboard_summary()
        return {"output": f"MONITORING={s['monitoring']} MODE={s['mode']} APS={s['total_aps']} ROGUE={s['rogue_aps']} EVENTS={s['total_events']}"}
    if cmd == "INTERFACES":
        ifaces = engine.refresh_interfaces()
        return {"output": "\n".join(f"{i['name']} [{i['os_name']}] STATE={i['state']} MONITOR={bool(i['monitor_capable'])} :: {i['capability_note']}" for i in ifaces)}
    if cmd == "SCAN":
        r = await engine.run_one_shot_os_scan()
        return {"output": f"SCAN COMPLETE: APS={r['aps_observed']} EVENTS={r['events_generated']} ERR={r.get('error') or 'NONE'}"}
    if cmd == "START":
        r = await engine.start_monitoring()
        return {"output": f"MONITOR STARTED: SESSION={r['session_id']}"}
    if cmd == "STOP":
        await engine.stop_monitoring()
        return {"output": "MONITOR STOPPED."}
    if cmd == "DEMO":
        r = await engine.run_demo_pcap_replay()
        return {"output": f"DEMO PCAP REPLAYED: APS={r['aps_observed']} EVENTS={r['events_generated']} [LABELED DEMO]"}
    if cmd == "CLEAR_DEMO":
        await clear_demo_data()
        return {"output": "DEMO DATA CLEARED."}
    return {"output": f"UNKNOWN COMMAND: {cmd}. TYPE 'HELP' FOR SUPPORTED DEFENSIVE COMMANDS."}


@app.post("/api/admin/generate-mock")
async def admin_generate_mock(payload: MockWifiIn | None = None) -> dict[str, Any]:
    if payload is None or not payload.ssid.strip():
        res = await engine.run_demo_pcap_replay()
        return {"mode": "PRESET_MALICIOUS_DEMO", **res}

    bssid = normalize_mac(payload.bssid or "DE:AD:BE:EF:13:37")
    vendor = lookup_oui(bssid)
    now = datetime.now(timezone.utc).isoformat()
    band = "5GHz" if payload.channel > 14 else "2.4GHz"
    score = 92 if payload.trust_status == "ROGUE" else (65 if payload.trust_status == "SUSPICIOUS" else 20)
    reason = payload.reason.strip() or f"Admin-injected mock {payload.trust_status} Wi-Fi ({payload.security})"

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO AccessPoints (bssid, ssid, channel, frequency_band, signal_strength, security, vendor, trust_status, suspicion_score, is_demo, first_seen, last_seen)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            ON CONFLICT(bssid) DO UPDATE SET
                ssid=excluded.ssid,
                channel=excluded.channel,
                frequency_band=excluded.frequency_band,
                signal_strength=excluded.signal_strength,
                security=excluded.security,
                vendor=excluded.vendor,
                trust_status=excluded.trust_status,
                suspicion_score=excluded.suspicion_score,
                is_demo=1,
                last_seen=excluded.last_seen
            """,
            (
                bssid,
                payload.ssid.strip(),
                payload.channel,
                band,
                payload.signal_strength,
                payload.security.upper(),
                vendor,
                payload.trust_status,
                score,
                now,
                now,
            ),
        )
        if payload.trust_status in ("ROGUE", "SUSPICIOUS"):
            ev_id = f"mock-{int(datetime.now(timezone.utc).timestamp() * 1000)}"
            sev = "CRITICAL" if payload.trust_status == "ROGUE" else "HIGH"
            conn.execute(
                """
                INSERT INTO SecurityEvents (event_id, session_id, event_type, severity, ssid, bssid, source_mac, dest_mac, channel, frequency, summary, evidence_json, is_demo, created_at)
                VALUES (?, 'admin-mock', 'EVIL_TWIN_DETECTED', ?, ?, ?, ?, '', ?, 1, ?, ?, 1, ?)
                """,
                (
                    ev_id,
                    sev,
                    payload.ssid.strip(),
                    bssid,
                    bssid,
                    payload.channel,
                    reason,
                    json.dumps({"source": "ADMIN_MOCK", "score": score}),
                    now,
                ),
            )
        conn.commit()
    await engine.broadcaster.broadcast({"type": "admin_updated"})
    return {"mode": "CUSTOM_MOCK", "ssid": payload.ssid.strip(), "bssid": bssid, "trust_status": payload.trust_status}


@app.delete("/api/admin/clear-all")
async def admin_clear_all(include_trusted: bool = False) -> dict[str, Any]:
    with get_conn() as conn:
        for tbl in (
            "ResponseActions",
            "ThreatDetections",
            "SecurityEvents",
            "NetworkObservations",
            "AccessPoints",
            "DeviceFingerprints",
            "ScanSessions",
        ):
            conn.execute(f"DELETE FROM {tbl}")
        if include_trusted:
            conn.execute("DELETE FROM TrustedNetworks")
        conn.commit()
    await engine.broadcaster.broadcast({"type": "admin_cleared"})
    return {"status": "cleared", "include_trusted": include_trusted}


@app.delete("/api/admin/access-points/{bssid}")
async def admin_delete_ap(bssid: str) -> dict[str, Any]:
    norm = normalize_mac(bssid)
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM AccessPoints WHERE bssid = ?", (norm,))
        conn.commit()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Access point not found")
    await engine.broadcaster.broadcast({"type": "admin_updated"})
    return {"deleted": norm}


@app.delete("/api/admin/events/{event_id}")
async def admin_delete_event(event_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM SecurityEvents WHERE event_id = ?", (event_id,))
        conn.commit()
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Event not found")
    await engine.broadcaster.broadcast({"type": "admin_updated"})
    return {"deleted": event_id}


@app.websocket("/ws/events")
async def ws_events(websocket: WebSocket) -> None:
    await engine.broadcaster.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        engine.broadcaster.disconnect(websocket)
