from dataclasses import dataclass, field

from ..wireless.ap_discovery import ObservedAP


@dataclass
class RogueAnalysisResult:
    trust_status: str  # TRUSTED | UNKNOWN | SUSPICIOUS | ROGUE
    suspicion_score: int
    indicators: list[str] = field(default_factory=list)
    explanation: str = ""


def _security_rank(sec: str) -> int:
    s = sec.upper()
    if "WPA3" in s:
        return 4
    if "WPA2" in s:
        return 3
    if "WPA" in s:
        return 2
    if "WEP" in s:
        return 1
    if "OPEN" in s:
        return 0
    return 2


def evaluate_ap_against_fingerprints(
    ap: ObservedAP,
    all_observed_same_ssid: list[ObservedAP],
    trusted_for_ssid: list[dict],
    prior_signal: int | None = None,
) -> RogueAnalysisResult:
    score = 0
    indicators: list[str] = []

    # 1. Exact trusted fingerprint match
    exact_trusted = [t for t in trusted_for_ssid if t["bssid"].upper() == ap.bssid.upper()]
    if exact_trusted:
        t = exact_trusted[0]
        if _security_rank(ap.security) < _security_rank(t["security"]):
            score += 40
            indicators.append(f"SECURITY_DOWNGRADE: Trusted '{t['security']}' downgraded to '{ap.security}'.")
        if t.get("channel") and ap.channel != int(t["channel"]):
            score += 15
            indicators.append(f"CHANNEL_DRIFT: Expected channel {t['channel']}, observed {ap.channel}.")
        if prior_signal is not None and ap.signal_strength - prior_signal >= 25:
            score += 20
            indicators.append(f"SIGNAL_SPIKE: Signal jumped from {prior_signal}% to {ap.signal_strength}%.")

        if score >= 50:
            return RogueAnalysisResult("SUSPICIOUS", min(100, score), indicators, " ".join(indicators))
        return RogueAnalysisResult("TRUSTED", score, indicators, "Matches registered trusted network fingerprint.")

    # 2. SSID is registered as trusted, but this BSSID is NOT in the trusted list -> strong Evil Twin indicator
    if trusted_for_ssid:
        t = trusted_for_ssid[0]
        score += 45
        indicators.append(
            f"UNEXPECTED_BSSID: SSID '{ap.ssid}' is registered to trusted BSSID {t['bssid']}, not {ap.bssid}."
        )
        if _security_rank(ap.security) < _security_rank(t["security"]):
            score += 30
            indicators.append(
                f"SECURITY_DOWNGRADE: Trusted network uses '{t['security']}' but this AP advertises '{ap.security}'."
            )
        if t.get("vendor") and t["vendor"] != "Unknown" and ap.vendor != t["vendor"]:
            score += 15
            indicators.append(
                f"VENDOR_MISMATCH: Trusted vendor '{t['vendor']}' vs observed '{ap.vendor}'."
            )
        if t.get("channel") and ap.channel != int(t["channel"]):
            score += 10
            indicators.append(f"CHANNEL_MISMATCH: Trusted channel {t['channel']} vs observed {ap.channel}.")
        if ap.signal_strength >= 88:
            score += 10
            indicators.append(f"HIGH_SIGNAL_PROXIMITY: Unusually strong signal ({ap.signal_strength}%).")

        score = min(100, score)
        status = "ROGUE" if score >= 70 else "SUSPICIOUS"
        return RogueAnalysisResult(status, score, indicators, " ".join(indicators))

    # 3. Untrusted SSID: check duplicate SSID across multiple distinct BSSIDs
    distinct_bssids = {a.bssid for a in all_observed_same_ssid}
    if len(distinct_bssids) > 1 and ap.ssid != "<HIDDEN>":
        # Enterprise / mesh networks legitimately have multiple BSSIDs; do NOT label Rogue on duplicate SSID alone!
        score += 20
        indicators.append(
            f"DUPLICATE_SSID: '{ap.ssid}' broadcast by {len(distinct_bssids)} distinct BSSIDs ({', '.join(sorted(distinct_bssids)[:4])})."
        )
        securities = {a.security for a in all_observed_same_ssid}
        vendors = {a.vendor for a in all_observed_same_ssid if a.vendor != "Unknown"}
        if len(securities) > 1:
            score += 30
            indicators.append(f"MIXED_SECURITY_PROFILES: Conflicting security modes on same SSID ({', '.join(sorted(securities))}).")
        if len(vendors) > 1:
            score += 20
            indicators.append(f"MIXED_VENDORS: Multiple hardware vendors on same SSID ({', '.join(sorted(vendors))}).")
        if ap.security.upper() in {"OPEN", "WEP"} and len(securities) > 1:
            score += 15
            indicators.append(f"WEAK_ENCRYPTION_OUTLIER: This AP advertises weak/open security ({ap.security}).")

        score = min(100, score)
        if score >= 70:
            return RogueAnalysisResult("ROGUE", score, indicators, " ".join(indicators))
        if score >= 35:
            return RogueAnalysisResult("SUSPICIOUS", score, indicators, " ".join(indicators))
        return RogueAnalysisResult(
            "UNKNOWN",
            score,
            indicators,
            "Duplicate SSID observed (common in mesh/enterprise Wi-Fi); insufficient indicators for Evil Twin.",
        )

    if ap.security.upper() == "WEP":
        score += 25
        indicators.append("DEPRECATED_ENCRYPTION: AP uses broken WEP encryption.")
        return RogueAnalysisResult("SUSPICIOUS", score, indicators, " ".join(indicators))

    return RogueAnalysisResult("UNKNOWN", 0, [], "Unregistered access point; no rogue indicators observed.")
