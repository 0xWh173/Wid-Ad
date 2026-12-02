import time
from collections import defaultdict, deque
from dataclasses import dataclass

from ..wireless.packet_monitor import ParsedPacketEvent


@dataclass
class AttackAlert:
    event_type: str
    severity: str
    bssid: str
    source_mac: str
    dest_mac: str
    channel: int
    frequency: int
    summary: str
    evidence: dict


class AttackDetector:
    """Sliding-window passive 802.11 anomaly detector with configurable thresholds."""

    def __init__(
        self,
        window_seconds: int = 10,
        deauth_threshold: int = 8,
        disassoc_threshold: int = 8,
        beacon_flood_threshold: int = 25,
        auth_anomaly_threshold: int = 10,
        probe_anomaly_threshold: int = 20,
    ) -> None:
        self.window_seconds = window_seconds
        self.deauth_threshold = deauth_threshold
        self.disassoc_threshold = disassoc_threshold
        self.beacon_flood_threshold = beacon_flood_threshold
        self.auth_anomaly_threshold = auth_anomaly_threshold
        self.probe_anomaly_threshold = probe_anomaly_threshold

        self._deauth: dict[str, deque[float]] = defaultdict(deque)
        self._disassoc: dict[str, deque[float]] = defaultdict(deque)
        self._beacons: dict[str, deque[tuple[float, str]]] = defaultdict(deque)
        self._auth_fail: dict[str, deque[float]] = defaultdict(deque)
        self._probes: dict[str, deque[float]] = defaultdict(deque)
        self._last_alert: dict[tuple[str, str], float] = {}

    def update_thresholds(self, cfg: dict[str, str]) -> None:
        self.window_seconds = int(cfg.get("window_seconds", self.window_seconds))
        self.deauth_threshold = int(cfg.get("deauth_threshold", self.deauth_threshold))
        self.disassoc_threshold = int(cfg.get("disassoc_threshold", self.disassoc_threshold))
        self.beacon_flood_threshold = int(cfg.get("beacon_flood_threshold", self.beacon_flood_threshold))
        self.auth_anomaly_threshold = int(cfg.get("auth_anomaly_threshold", self.auth_anomaly_threshold))
        self.probe_anomaly_threshold = int(cfg.get("probe_anomaly_threshold", self.probe_anomaly_threshold))

    def _prune(self, dq: deque[float], now: float) -> None:
        while dq and now - dq[0] > self.window_seconds:
            dq.popleft()

    def _cooldown_ok(self, kind: str, key: str, now: float) -> bool:
        last = self._last_alert.get((kind, key), 0.0)
        if now - last < max(2.0, self.window_seconds / 2):
            return False
        self._last_alert[(kind, key)] = now
        return True

    def process_packet(self, ev: ParsedPacketEvent, now: float | None = None) -> AttackAlert | None:
        t = now if now is not None else time.monotonic()

        if ev.kind == "DEAUTH":
            dq = self._deauth[ev.bssid]
            dq.append(t)
            self._prune(dq, t)
            if len(dq) >= self.deauth_threshold and self._cooldown_ok("DEAUTH_FLOOD", ev.bssid, t):
                return AttackAlert(
                    event_type="DEAUTH_FLOOD",
                    severity="CRITICAL",
                    bssid=ev.bssid,
                    source_mac=ev.src_mac,
                    dest_mac=ev.dst_mac,
                    channel=ev.channel,
                    frequency=len(dq),
                    summary=f"Deauthentication flood detected against {ev.bssid} ({len(dq)} frames in {self.window_seconds}s).",
                    evidence={"threshold": self.deauth_threshold, "observed_frames": len(dq), "window_sec": self.window_seconds},
                )

        elif ev.kind == "DISASSOC":
            dq = self._disassoc[ev.bssid]
            dq.append(t)
            self._prune(dq, t)
            if len(dq) >= self.disassoc_threshold and self._cooldown_ok("DISASSOC_FLOOD", ev.bssid, t):
                return AttackAlert(
                    event_type="DISASSOC_FLOOD",
                    severity="HIGH",
                    bssid=ev.bssid,
                    source_mac=ev.src_mac,
                    dest_mac=ev.dst_mac,
                    channel=ev.channel,
                    frequency=len(dq),
                    summary=f"Disassociation flood detected on BSSID {ev.bssid} ({len(dq)} frames in {self.window_seconds}s).",
                    evidence={"threshold": self.disassoc_threshold, "observed_frames": len(dq), "window_sec": self.window_seconds},
                )

        elif ev.kind == "AUTH" and ev.status_code != 0:
            dq = self._auth_fail[ev.bssid]
            dq.append(t)
            self._prune(dq, t)
            if len(dq) >= self.auth_anomaly_threshold and self._cooldown_ok("AUTH_ANOMALY", ev.bssid, t):
                return AttackAlert(
                    event_type="AUTH_FAILURE_ANOMALY",
                    severity="MEDIUM",
                    bssid=ev.bssid,
                    source_mac=ev.src_mac,
                    dest_mac=ev.dst_mac,
                    channel=ev.channel,
                    frequency=len(dq),
                    summary=f"Authentication failure spike on {ev.bssid} ({len(dq)} failed frames).",
                    evidence={"threshold": self.auth_anomaly_threshold, "observed_frames": len(dq), "status_code": ev.status_code},
                )

        elif ev.kind == "PROBE_REQ":
            dq = self._probes[ev.src_mac]
            dq.append(t)
            self._prune(dq, t)
            if len(dq) >= self.probe_anomaly_threshold and self._cooldown_ok("PROBE_ANOMALY", ev.src_mac, t):
                return AttackAlert(
                    event_type="PROBE_REQUEST_ANOMALY",
                    severity="LOW",
                    bssid=ev.bssid,
                    source_mac=ev.src_mac,
                    dest_mac=ev.dst_mac,
                    channel=ev.channel,
                    frequency=len(dq),
                    summary=f"High probe-request burst from {ev.src_mac} ({len(dq)} frames in {self.window_seconds}s).",
                    evidence={"threshold": self.probe_anomaly_threshold, "observed_frames": len(dq)},
                )

        elif ev.kind == "BEACON":
            dq_b = self._beacons[ev.src_mac]
            dq_b.append((t, ev.ssid))
            while dq_b and t - dq_b[0][0] > self.window_seconds:
                dq_b.popleft()
            distinct_ssids = {s for _, s in dq_b if s}
            if len(distinct_ssids) >= self.beacon_flood_threshold and self._cooldown_ok("BEACON_FLOOD", ev.src_mac, t):
                return AttackAlert(
                    event_type="BEACON_FLOOD",
                    severity="HIGH",
                    bssid=ev.bssid,
                    source_mac=ev.src_mac,
                    dest_mac=ev.dst_mac,
                    channel=ev.channel,
                    frequency=len(distinct_ssids),
                    summary=f"Suspicious beacon spam from {ev.src_mac} ({len(distinct_ssids)} distinct SSIDs).",
                    evidence={"distinct_ssids": len(distinct_ssids), "threshold": self.beacon_flood_threshold},
                )

        return None
