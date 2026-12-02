MITIGATION_PLAYBOOKS: dict[str, list[str]] = {
    "EVIL_TWIN_DETECTED": [
        "Disconnect endpoints from the unverified/impersonating BSSID immediately.",
        "Verify the physical AP's legitimate BSSID against your Trusted Network Registry.",
        "Ensure WPA2-AES or WPA3-SAE is enforced on the authorized AP; disable legacy WEP/Open.",
        "Update router/AP firmware and rotate compromised PSK/RADIUS credentials.",
        "Enable wireless client isolation via authorized controller administration.",
    ],
    "ROGUE_AP_DETECTED": [
        "Locate and physically inspect the unauthorized access point broadcasting on your channel.",
        "Verify switch port / NAC authorization via your network controller.",
        "Block unauthorized MACs on authorized infrastructure switch ports (never inject deauth frames).",
    ],
    "DEAUTH_FLOOD": [
        "Enable 802.11w Protected Management Frames (PMF / MFP) on WPA2/WPA3 APs to defeat spoofed deauth.",
        "Check for nearby Evil Twin APs attempting to force clients onto a rogue network.",
        "Switch impacted clients to WPA3-SAE or 5GHz/6GHz channels with PMF mandatory.",
    ],
    "DISASSOC_FLOOD": [
        "Enable 802.11w Protected Management Frames (PMF) on the access point.",
        "Inspect channel utilization and correlate with any newly appeared BSSIDs.",
    ],
    "BEACON_FLOOD": [
        "Enable rogue AP / beacon-flood containment alerts in your authorized WIDS/controller.",
        "Verify client stability and filter anomalous SSIDs in authorized infrastructure.",
    ],
    "AUTH_FAILURE_ANOMALY": [
        "Review RADIUS / WPA2-Enterprise authentication logs for brute-force or credential stuffing.",
        "Enforce strong passphrases or 802.1X certificate authentication.",
    ],
    "PROBE_REQUEST_ANOMALY": [
        "Monitor for active reconnaissance tools scanning nearby SSIDs.",
        "Advise users to disable auto-connect to open/legacy networks.",
    ],
}


def get_recommendations(event_type: str) -> list[str]:
    return MITIGATION_PLAYBOOKS.get(
        event_type,
        [
            "Verify the observed BSSID and security configuration against your trusted baseline.",
            "Keep AP firmware updated and enforce WPA2-AES or WPA3 with PMF enabled.",
        ],
    )
