import io
from typing import Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def build_wireless_pdf_report(summary: dict[str, Any], aps: list[dict[str, Any]], events: list[dict[str, Any]]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, title="WIFI GUARD Wireless Security Report")
    styles = getSampleStyleSheet()
    story = [
        Paragraph("<b>WIFI GUARD // WIRELESS SECURITY REPORT</b>", styles["Title"]),
        Spacer(1, 12),
    ]

    overview = [
        ["Total APs Observed", str(summary.get("total_aps", 0))],
        ["Trusted APs", str(summary.get("trusted_aps", 0))],
        ["Unknown APs", str(summary.get("unknown_aps", 0))],
        ["Suspicious APs", str(summary.get("suspicious_aps", 0))],
        ["Confirmed Rogue APs", str(summary.get("rogue_aps", 0))],
        ["Total Security Events", str(summary.get("total_events", 0))],
        ["Critical Alerts", str(summary.get("critical_events", 0))],
    ]
    tbl = Table(overview, colWidths=[180, 340])
    tbl.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Courier"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#EEEEEE")),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 14))

    story.append(Paragraph(f"<b>Observed Access Points ({len(aps)})</b>", styles["Heading3"]))
    for ap in aps[:30]:
        tag = "[DEMO] " if ap.get("is_demo") else ""
        story.append(
            Paragraph(
                f"{tag}<b>{ap['ssid']}</b> ({ap['bssid']}) | CH {ap['channel']} | {ap['security']} | {ap['trust_status']} (score={ap['suspicion_score']})",
                styles["Normal"],
            )
        )
    story.append(Spacer(1, 14))

    story.append(Paragraph(f"<b>Security Events ({len(events)})</b>", styles["Heading3"]))
    for ev in events[:30]:
        tag = "[DEMO] " if ev.get("is_demo") else ""
        story.append(
            Paragraph(
                f"{tag}[{ev['severity']}] <b>{ev['event_type']}</b> — {ev['summary']} ({ev['created_at']})",
                styles["Normal"],
            )
        )

    doc.build(story)
    return buf.getvalue()
