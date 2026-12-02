from fastapi.testclient import TestClient

from app.main import app


def test_health_dashboard_and_demo_replay_lifecycle(isolated_env):
    with TestClient(app) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ONLINE"

        d0 = client.get("/api/dashboard").json()
        assert d0["total_aps"] == 0

        # Explicit labelled DEMO PCAP replay
        rep = client.post("/api/monitor/demo-replay")
        assert rep.status_code == 200
        assert rep.json()["aps_observed"] == 2
        assert rep.json()["events_generated"] >= 2

        d1 = client.get("/api/dashboard").json()
        assert d1["total_aps"] == 2
        assert d1["rogue_aps"] == 1
        assert d1["critical_events"] >= 1

        # Topology includes observed APs & client
        topo = client.get("/api/topology").json()
        assert len(topo["nodes"]) >= 3
        assert len(topo["edges"]) >= 1

        # Acknowledge an event via Defensive Response Center
        evs = client.get("/api/events").json()
        ev_id = evs[0]["event_id"]
        resp = client.post(
            f"/api/events/{ev_id}/respond",
            json={"action_type": "ACKNOWLEDGE", "recommendation": "Enable PMF", "notes": "Verified"},
        )
        assert resp.status_code == 200

        # JSON & PDF report exports
        rj = client.get("/api/reports/export.json")
        assert rj.status_code == 200
        assert len(rj.json()["access_points"]) == 2

        rp = client.get("/api/reports/export.pdf")
        assert rp.status_code == 200
        assert rp.content.startswith(b"%PDF-")

        # Terminal command
        t = client.post("/api/terminal/exec", json={"command": "STATUS"})
        assert t.status_code == 200
        assert "APS=2" in t.json()["output"]

        # Clear demo data cleanly
        clr = client.delete("/api/monitor/demo-data")
        assert clr.status_code == 200
        assert client.get("/api/dashboard").json()["total_aps"] == 0
