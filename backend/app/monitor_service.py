import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from .config import settings
from .database import get_conn
from .detection.attack_detector import AttackDetector
from .detection.correlation import get_recommendations
from .detection.device_tracker import record_device_observation
from .detection.rogue_ap import evaluate_ap_against_fingerprints
from .wireless.ap_discovery import ObservedAP, scan_os_networks
from .wireless.interface_manager import detect_wireless_interfaces
from .wireless.packet_monitor import ParsedPacketEvent, beacon_to_ap, build_demo_capture_packets, parse_dot11_packet


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class EventBroadcaster:
    def __init__(self) -> None:
        self.clients: set[Any] = set()

    async def connect(self, ws: Any) -> None:
        await ws.accept()
        self.clients.add(ws)

    def disconnect(self, ws: Any) -> None:
        self.clients.discard(ws)

    async def broadcast(self, payload: dict[str, Any]) -> None:
        msg = json.dumps(payload)
        for ws in list(self.clients):
            try:
                await ws.send_text(msg)
            except Exception:
                self.disconnect(ws)


class WifiGuardEngine:
    def __init__(self) -> None:
        self.broadcaster = EventBroadcaster()
        self.attack_detector = AttackDetector(
            window_seconds=settings.window_seconds,
            deauth_threshold=settings.deauth_threshold,
            disassoc_threshold=settings.disassoc_threshold,
            beacon_flood_threshold=settings.beacon_flood_threshold,
            auth_anomaly_threshold=settings.auth_anomaly_threshold,
            probe_anomaly_threshold=settings.probe_anomaly_threshold,
        )
        self.monitoring: bool = False
        self.active_session_id: str = ""
        self.active_mode: str = "IDLE"
        self.active_interface: str = ""
        self._task: asyncio.Task | None = None
        self.last_error: str | None = None

    def refresh_interfaces(self) -> list[dict[str, Any]]:
        ifaces = detect_wireless_interfaces()
        now = _now()
        out = []
        with get_conn() as conn:
            for iface in ifaces:
                conn.execute(
                    """
                    INSERT INTO WirelessInterfaces (
                        name, os_name, mac_address, state, mode, monitor_capable,
                        supported_bands, current_ssid, current_bssid, current_channel, capability_note, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(name) DO UPDATE SET
                        os_name=excluded.os_name,
                        mac_address=excluded.mac_address,
                        state=excluded.state,
                        mode=excluded.mode,
                        monitor_capable=excluded.monitor_capable,
                        supported_bands=excluded.supported_bands,
                        current_ssid=excluded.current_ssid,
                        current_bssid=excluded.current_bssid,
                        current_channel=excluded.current_channel,
                        capability_note=excluded.capability_note,
                        updated_at=excluded.updated_at
                    """,
                    (
                        iface.name,
                        iface.os_name,
                        iface.mac_address,
                        iface.state,
                        iface.mode,
                        1 if iface.monitor_capable else 0,
                        iface.supported_bands,
                        iface.current_ssid,
                        iface.current_bssid,
                        iface.current_channel,
                        iface.capability_note,
                        now,
                    ),
                )
                out.append(iface.__dict__)
            conn.commit()
        return out

    async def process_observed_aps(
        self,
        aps: list[ObservedAP],
        session_id: str,
        is_demo: bool = False,
    ) -> dict[str, Any]:
        now = _now()
        by_ssid: dict[str, list[ObservedAP]] = {}
        for ap in aps:
            by_ssid.setdefault(ap.ssid, []).append(ap)

        new_events: list[dict[str, Any]] = []
        with get_conn() as conn:
            trusted_rows = [dict(r) for r in conn.execute("SELECT * FROM TrustedNetworks").fetchall()]
            for ap in aps:
                prior_row = conn.execute(
                    "SELECT signal_strength, trust_status FROM AccessPoints WHERE bssid = ?", (ap.bssid,)
                ).fetchone()
                prior_sig = prior_row["signal_strength"] if prior_row else None
                trusted_for_ssid = [t for t in trusted_rows if t["ssid"] == ap.ssid]

                verdict = evaluate_ap_against_fingerprints(
                    ap=ap,
                    all_observed_same_ssid=by_ssid.get(ap.ssid, [ap]),
                    trusted_for_ssid=trusted_for_ssid,
                    prior_signal=prior_sig,
                )

                conn.execute(
                    """
                    INSERT INTO AccessPoints (
                        bssid, ssid, channel, frequency_band, signal_strength, security,
                        vendor, trust_status, suspicion_score, is_demo, first_seen, last_seen
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(bssid) DO UPDATE SET
                        ssid=excluded.ssid,
                        channel=excluded.channel,
                        frequency_band=excluded.frequency_band,
                        signal_strength=excluded.signal_strength,
                        security=excluded.security,
                        vendor=excluded.vendor,
                        trust_status=excluded.trust_status,
                        suspicion_score=excluded.suspicion_score,
                        is_demo=excluded.is_demo,
                        last_seen=excluded.last_seen
                    """,
                    (
                        ap.bssid,
                        ap.ssid,
                        ap.channel,
                        ap.frequency_band,
                        ap.signal_strength,
                        ap.security,
                        ap.vendor,
                        verdict.trust_status,
                        verdict.suspicion_score,
                        1 if is_demo else 0,
                        now,
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO NetworkObservations (session_id, bssid, ssid, channel, signal_strength, security, is_demo, observed_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (session_id, ap.bssid, ap.ssid, ap.channel, ap.signal_strength, ap.security, 1 if is_demo else 0, now),
                )

                if verdict.trust_status in ("ROGUE", "SUSPICIOUS"):
                    sev = "CRITICAL" if verdict.trust_status == "ROGUE" else "HIGH"
                    ev_type = "EVIL_TWIN_DETECTED" if verdict.trust_status == "ROGUE" else "ROGUE_AP_DETECTED"
                    # Avoid flooding duplicate unacknowledged events for same BSSID & type
                    existing = conn.execute(
                        "SELECT event_id FROM SecurityEvents WHERE bssid = ? AND event_type = ? AND acknowledged = 0",
                        (ap.bssid, ev_type),
                    ).fetchone()
                    if not existing:
                        ev_id = str(uuid.uuid4())
                        conn.execute(
                            """
                            INSERT INTO SecurityEvents (
                                event_id, session_id, event_type, severity, ssid, bssid,
                                channel, frequency, summary, evidence_json, is_demo, acknowledged, created_at
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 0, ?)
                            """,
                            (
                                ev_id,
                                session_id,
                                ev_type,
                                sev,
                                ap.ssid,
                                ap.bssid,
                                ap.channel,
                                verdict.explanation,
                                json.dumps({"indicators": verdict.indicators, "score": verdict.suspicion_score}),
                                1 if is_demo else 0,
                                now,
                            ),
                        )
                        conn.execute(
                            """
                            INSERT INTO ThreatDetections (event_id, detector, bssid, ssid, suspicion_score, indicators_json, explanation, created_at)
                            VALUES (?, 'ROGUE_AP', ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                ev_id,
                                ap.bssid,
                                ap.ssid,
                                verdict.suspicion_score,
                                json.dumps(verdict.indicators),
                                verdict.explanation,
                                now,
                            ),
                        )
                        new_events.append(
                            {
                                "event_id": ev_id,
                                "event_type": ev_type,
                                "severity": sev,
                                "ssid": ap.ssid,
                                "bssid": ap.bssid,
                                "summary": verdict.explanation,
                                "is_demo": is_demo,
                                "created_at": now,
                            }
                        )
            conn.commit()

        for ap in aps:
            record_device_observation(ap.bssid, "AP", associated_bssid=ap.bssid)

        for ev in new_events:
            await self.broadcaster.broadcast({"type": "security_event", **ev})

        return {"aps_observed": len(aps), "events_generated": len(new_events)}

    async def process_packet_event(
        self,
        pkt_ev: ParsedPacketEvent,
        session_id: str,
        is_demo: bool = False,
    ) -> dict[str, Any] | None:
        if pkt_ev.kind in ("ASSOC_REQ", "PROBE_REQ"):
            record_device_observation(pkt_ev.src_mac, "CLIENT", associated_bssid=pkt_ev.bssid)

        alert = self.attack_detector.process_packet(pkt_ev)
        if alert is None:
            return None

        ev_id = str(uuid.uuid4())
        now = _now()
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO SecurityEvents (
                    event_id, session_id, event_type, severity, ssid, bssid,
                    source_mac, dest_mac, channel, frequency, summary, evidence_json, is_demo, acknowledged, created_at
                ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (
                    ev_id,
                    session_id,
                    alert.event_type,
                    alert.severity,
                    alert.bssid,
                    alert.source_mac,
                    alert.dest_mac,
                    alert.channel,
                    alert.frequency,
                    alert.summary,
                    json.dumps(alert.evidence),
                    1 if is_demo else 0,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO ThreatDetections (event_id, detector, bssid, ssid, suspicion_score, indicators_json, explanation, created_at)
                VALUES (?, 'ATTACK_ENGINE', ?, '', ?, ?, ?, ?)
                """,
                (
                    ev_id,
                    alert.bssid,
                    90 if alert.severity == "CRITICAL" else 70,
                    json.dumps([alert.event_type]),
                    alert.summary,
                    now,
                ),
            )
            conn.commit()

        payload = {
            "type": "security_event",
            "event_id": ev_id,
            "event_type": alert.event_type,
            "severity": alert.severity,
            "bssid": alert.bssid,
            "source_mac": alert.source_mac,
            "dest_mac": alert.dest_mac,
            "frequency": alert.frequency,
            "summary": alert.summary,
            "recommendations": get_recommendations(alert.event_type),
            "is_demo": is_demo,
            "created_at": now,
        }
        await self.broadcaster.broadcast(payload)
        return payload

    async def run_one_shot_os_scan(self) -> dict[str, Any]:
        ifaces = self.refresh_interfaces()
        iface_name = ifaces[0]["name"] if ifaces else "none"
        sid = str(uuid.uuid4())
        now = _now()
        aps, err = await asyncio.to_thread(scan_os_networks)
        with get_conn() as conn:
            conn.execute(
                "INSERT INTO ScanSessions (session_id, interface_name, mode, status, started_at, ended_at) VALUES (?, ?, 'OS_DISCOVERY', ?, ?, ?)",
                (sid, iface_name, "FAILED" if err else "STOPPED", now, _now()),
            )
            conn.commit()
        if err:
            self.last_error = err
            return {"session_id": sid, "aps_observed": 0, "events_generated": 0, "error": err}

        self.last_error = None
        res = await self.process_observed_aps(aps, sid, is_demo=False)
        with get_conn() as conn:
            conn.execute(
                "UPDATE ScanSessions SET aps_observed = ?, events_generated = ? WHERE session_id = ?",
                (res["aps_observed"], res["events_generated"], sid),
            )
            conn.commit()
        await self.broadcaster.broadcast({"type": "scan_updated", "session_id": sid, **res, "is_demo": False})
        return {"session_id": sid, **res, "error": None}

    async def run_demo_pcap_replay(self) -> dict[str, Any]:
        sid = str(uuid.uuid4())
        now = _now()
        with get_conn() as conn:
            conn.execute(
                "INSERT INTO ScanSessions (session_id, interface_name, mode, status, started_at) VALUES (?, 'demo-pcap0', 'DEMO_PCAP', 'RUNNING', ?)",
                (sid, now),
            )
            # Register CorpNet_5G as trusted baseline so the Evil Twin frame triggers real correlation
            conn.execute(
                "INSERT OR IGNORE INTO TrustedNetworks (ssid, bssid, security, channel, vendor, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ("CorpNet_5G", "A4:56:02:11:22:33", "WPA2/WPA3", 36, "Cisco", "Authorized demo baseline AP", now),
            )
            conn.commit()

        frames = build_demo_capture_packets()
        aps: list[ObservedAP] = []
        attack_events = 0
        for pkt in frames:
            ev = parse_dot11_packet(pkt)
            if ev is None:
                continue
            if ev.kind == "BEACON":
                aps.append(beacon_to_ap(ev))
            else:
                res = await self.process_packet_event(ev, sid, is_demo=True)
                if res is not None:
                    attack_events += 1

        ap_res = await self.process_observed_aps(aps, sid, is_demo=True)
        total_events = ap_res["events_generated"] + attack_events
        with get_conn() as conn:
            conn.execute(
                "UPDATE ScanSessions SET status = 'STOPPED', aps_observed = ?, events_generated = ?, ended_at = ? WHERE session_id = ?",
                (ap_res["aps_observed"], total_events, _now(), sid),
            )
            conn.commit()
        await self.broadcaster.broadcast({"type": "scan_updated", "session_id": sid, "aps_observed": ap_res["aps_observed"], "events_generated": total_events, "is_demo": True})
        return {"session_id": sid, "aps_observed": ap_res["aps_observed"], "events_generated": total_events, "mode": "DEMO_PCAP"}

    async def start_monitoring(self) -> dict[str, Any]:
        if self.monitoring:
            return {"monitoring": True, "session_id": self.active_session_id, "mode": self.active_mode}
        ifaces = self.refresh_interfaces()
        self.active_interface = ifaces[0]["name"] if ifaces else "none"
        self.active_session_id = str(uuid.uuid4())
        self.active_mode = "OS_DISCOVERY"
        self.monitoring = True
        self.last_error = None

        with get_conn() as conn:
            conn.execute(
                "INSERT INTO ScanSessions (session_id, interface_name, mode, status, started_at) VALUES (?, ?, ?, 'RUNNING', ?)",
                (self.active_session_id, self.active_interface, self.active_mode, _now()),
            )
            conn.commit()

        async def _loop() -> None:
            while self.monitoring:
                try:
                    aps, err = await asyncio.to_thread(scan_os_networks)
                    if err:
                        self.last_error = err
                    else:
                        self.last_error = None
                        res = await self.process_observed_aps(aps, self.active_session_id, is_demo=False)
                        await self.broadcaster.broadcast({"type": "scan_updated", "session_id": self.active_session_id, **res})
                except Exception as exc:
                    self.last_error = str(exc)
                await asyncio.sleep(settings.scan_interval_sec)

        self._task = asyncio.create_task(_loop())
        await self.broadcaster.broadcast({"type": "monitor_status", "monitoring": True, "session_id": self.active_session_id})
        return {"monitoring": True, "session_id": self.active_session_id, "mode": self.active_mode}

    async def stop_monitoring(self) -> dict[str, Any]:
        if not self.monitoring:
            return {"monitoring": False}
        self.monitoring = False
        if self._task is not None:
            self._task.cancel()
            self._task = None
        with get_conn() as conn:
            conn.execute(
                "UPDATE ScanSessions SET status = 'STOPPED', ended_at = ? WHERE session_id = ?",
                (_now(), self.active_session_id),
            )
            conn.commit()
        sid = self.active_session_id
        self.active_session_id = ""
        self.active_mode = "IDLE"
        await self.broadcaster.broadcast({"type": "monitor_status", "monitoring": False, "session_id": sid})
        return {"monitoring": False, "session_id": sid}


engine = WifiGuardEngine()
