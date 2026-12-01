from datetime import datetime, timezone

from ..database import get_conn
from ..wireless.oui_lookup import is_randomized_mac, lookup_oui, normalize_mac


def record_device_observation(
    mac: str,
    device_type: str,
    associated_bssid: str = "",
    trust_status: str = "UNKNOWN",
) -> dict:
    norm = normalize_mac(mac)
    if not norm or norm == "FF:FF:FF:FF:FF:FF":
        return {}
    randomized = is_randomized_mac(norm)
    vendor = lookup_oui(norm)
    now = datetime.now(timezone.utc).isoformat()

    # Privacy requirement: avoid persistent tracking of randomized client MAC addresses
    if device_type == "CLIENT" and randomized:
        return {
            "mac": "RANDOMIZED_CLIENT",
            "vendor": vendor,
            "device_type": "CLIENT",
            "associated_bssid": associated_bssid,
            "is_randomized": True,
            "persisted": False,
        }

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO DeviceFingerprints (mac, vendor, device_type, associated_bssid, is_randomized, trust_status, first_seen, last_seen)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(mac) DO UPDATE SET
                vendor = excluded.vendor,
                device_type = CASE WHEN DeviceFingerprints.device_type = 'UNKNOWN' THEN excluded.device_type ELSE DeviceFingerprints.device_type END,
                associated_bssid = CASE WHEN excluded.associated_bssid <> '' THEN excluded.associated_bssid ELSE DeviceFingerprints.associated_bssid END,
                trust_status = CASE WHEN excluded.trust_status <> 'UNKNOWN' THEN excluded.trust_status ELSE DeviceFingerprints.trust_status END,
                last_seen = excluded.last_seen
            """,
            (norm, vendor, device_type, associated_bssid, 1 if randomized else 0, trust_status, now, now),
        )
        conn.commit()
    return {
        "mac": norm,
        "vendor": vendor,
        "device_type": device_type,
        "associated_bssid": associated_bssid,
        "is_randomized": randomized,
        "persisted": True,
    }
