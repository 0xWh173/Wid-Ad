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
        <h1 className="font-dos text-2xl font-extrabold uppercase text-[#FF551A]">
          LIVE SECURITY EVENT &amp; ATTACK CENTER
        </h1>
        <p className="mt-1 font-mono text-[#575752]">
          Real-time WebSocket stream of Deauth/Disassoc floods, Beacon spam, Auth anomalies, and Rogue AP correlations.
        </p>
      </div>

      <div className="crt-panel flex flex-wrap gap-3 p-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search event type, SSID, BSSID..."
          className="dos-input flex-1 min-w-[200px] font-mono"
        />
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="dos-input font-mono font-bold"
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
          <div className="crt-panel p-6 text-center font-mono text-[#575752]">
            No security events match the filter.
          </div>
        ) : (
          events.map((ev) => (
            <div key={ev.event_id} className="crt-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SeverityBadge level={ev.severity} />
                  {Boolean(ev.is_demo) && (
                    <span className="border-2 border-[#111111] bg-[#FF551A] px-1 text-[9px] font-extrabold text-[#111111]">
                      DEMO
                    </span>
                  )}
                  <span className="font-bold uppercase text-[#111111]">{ev.event_type}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[#575752]">
                    {new Date(ev.created_at).toLocaleString()}
                  </span>
                  {!ev.acknowledged ? (
                    <button
                      type="button"
                      onClick={() => void ack(ev.event_id)}
                      className="dos-btn px-2 py-0.5 text-[10px]"
                    >
                      ACK
                    </button>
                  ) : (
                    <span className="border border-[#111111] bg-[#F5F5F0] px-1.5 py-0.5 text-[10px] font-bold text-[#575752]">
                      ACKNOWLEDGED
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-2 font-bold text-[#111111]">{ev.summary}</p>
              <p className="mt-1 font-mono text-[#575752]">
                BSSID: {ev.bssid || "-"} · SRC: {ev.source_mac || "-"} · DST: {ev.dest_mac || "-"} ·
                CH: {ev.channel || "-"} · FREQ: {ev.frequency}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
