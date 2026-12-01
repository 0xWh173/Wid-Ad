import { useEffect, useState } from "react";
import { api, getWsUrl } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { SecurityEvent } from "../types";

export function AttacksAndEventsPage() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [severity, setSeverity] = useState("ALL");
  const [search, setSearch] = useState("");

  const load = async () => {
    setEvents(await api.events(severity, search));
  };

  useEffect(() => {
    void load();
    const ws = new WebSocket(getWsUrl());
    ws.onmessage = () => void load();
    return () => ws.close();
  }, [severity, search]);

  const ack = async (id: string) => {
    await api.respondEvent(id, "ACKNOWLEDGE", "Operator acknowledged alert");
    await load();
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="crt-panel p-4">
        <h1 className="font-dos text-xs text-[#70FF80]">LIVE SECURITY EVENT &amp; ATTACK CENTER</h1>
        <p className="mt-1 text-[#8BAF8C]">
          Real-time WebSocket stream of Deauth/Disassoc floods, Beacon spam, Auth anomalies, and Rogue AP correlations.
        </p>
      </div>

      <div className="crt-panel flex flex-wrap gap-3 p-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search event type, SSID, BSSID..."
          className="flex-1 min-w-[200px] border border-[#244A29] bg-[#050805] px-3 py-1.5 text-[#70FF80] outline-none"
        />
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="border border-[#244A29] bg-[#050805] px-3 py-1.5 text-[#70FF80]"
        >
          <option value="ALL">ALL SEVERITIES</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
          <option value="INFO">INFO</option>
        </select>
      </div>

      <div className="space-y-2">
        {events.length === 0 ? (
          <div className="crt-panel p-6 text-center text-[#8BAF8C]">No security events match the filter.</div>
        ) : (
          events.map((ev) => (
            <div key={ev.event_id} className="crt-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SeverityBadge level={ev.severity} />
                  {Boolean(ev.is_demo) && <span className="border border-[#FFB000] px-1 text-[9px] text-[#FFB000]">DEMO</span>}
                  <span className="font-bold text-[#70FF80]">{ev.event_type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#8BAF8C]">{new Date(ev.created_at).toLocaleString()}</span>
                  {!ev.acknowledged ? (
                    <button type="button" onClick={() => void ack(ev.event_id)} className="dos-btn px-2 py-0.5 text-[10px]">
                      [ACK]
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#8BAF8C]">[ACKNOWLEDGED]</span>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[#70FF80]">{ev.summary}</p>
              <p className="mt-1 text-[#8BAF8C]">
                BSSID: {ev.bssid || "-"} · SRC: {ev.source_mac || "-"} · DST: {ev.dest_mac || "-"} · CH: {ev.channel || "-"} · FREQ: {ev.frequency}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
