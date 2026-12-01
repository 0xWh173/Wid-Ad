import { useEffect, useState } from "react";
import { api } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { SecurityEvent } from "../types";

const DEFENSIVE_PLAYBOOK = [
  "Disconnect endpoints from unverified or downgraded SSIDs immediately.",
  "Verify legitimate BSSIDs against physical AP labels or controller inventory.",
  "Enforce WPA2-AES (CCMP) or WPA3-SAE; disable legacy WEP/TKIP/Open profiles.",
  "Update AP/router firmware and rotate compromised PSK or RADIUS credentials.",
  "Enable client/AP isolation and management frame protection (802.11w) via authorized admin console.",
];

export function ResponseAndReportsPage({
  refreshSignal,
  onChanged,
}: {
  refreshSignal: number;
  onChanged: () => void;
}) {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [sessions, setSessions] = useState<Record<string, unknown>[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const [ev, hist, sess] = await Promise.all([
        api.events(),
        api.responseHistory(),
        api.sessions(),
      ]);
      setEvents(ev);
      setHistory(hist);
      setSessions(sess);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    void load();
  }, [refreshSignal]);

  const handleRespond = async (
    event: SecurityEvent,
    actionType: "ACKNOWLEDGE" | "RESOLVE" | "MITIGATION_APPLIED"
  ) => {
    try {
      await api.respondEvent(
        event.event_id,
        actionType,
        DEFENSIVE_PLAYBOOK[0],
        notesById[event.event_id] || ""
      );
      setStatusMsg(`RECORDED ${actionType} FOR EVENT ${event.event_id}.`);
      await load();
      onChanged();
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "RESPONSE_FAILED");
    }
  };

  const openAlerts = events.filter((e) => !e.acknowledged);

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="border border-[#244A29] bg-[#09110A] px-3 py-1.5 text-xs text-[#70FF80]">
          &gt; {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="crt-panel p-3 lg:col-span-2">
          <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
            DEFENSIVE RESPONSE QUEUE ({openAlerts.length} UNACKNOWLEDGED)
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {openAlerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#8BAF8C]">
                ALL SECURITY ALERTS ACKNOWLEDGED OR NO OPEN INCIDENTS.
              </div>
            ) : (
              openAlerts.map((ev) => (
                <div
                  key={ev.event_id}
                  className="border border-[#244A29] bg-[#050805] p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SeverityBadge level={ev.severity} />
                      <span className="font-bold">
                        {ev.event_id} // {ev.event_type}
                      </span>
                    </div>
                    <span className="text-[#8BAF8C]">{ev.created_at.slice(0, 19)}</span>
                  </div>
                  <div className="mt-1 text-[#8BAF8C]">{ev.summary}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      className="dos-input flex-1 text-xs"
                      placeholder="Analyst response note..."
                      value={notesById[ev.event_id] || ""}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [ev.event_id]: e.target.value,
                        }))
                      }
                    />
                    <button
                      className="dos-btn"
                      onClick={() => handleRespond(ev, "ACKNOWLEDGE")}
                    >
                      [ ACK ]
                    </button>
                    <button
                      className="dos-btn-primary"
                      onClick={() => handleRespond(ev, "RESOLVE")}
                    >
                      [ RESOLVE ]
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="crt-panel p-3">
            <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
              DEFENSIVE MITIGATION PLAYBOOK
            </div>
            <ul className="space-y-1.5 text-xs text-[#8BAF8C]">
              {DEFENSIVE_PLAYBOOK.map((item, idx) => (
                <li key={idx}>
                  {idx + 1}. {item}
                </li>
              ))}
            </ul>
            <div className="mt-3 border border-[#244A29] bg-[#050805] p-2 text-[11px] text-[#8BAF8C]">
              POLICY: PASSIVE DEFENSE ONLY. AUTOMATED DEAUTH/INJECTION IS PERMANENTLY DISABLED.
            </div>
          </div>

          <div className="crt-panel p-3">
            <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
              INCIDENT REPORTS &amp; EXPORTS
            </div>
            <div className="flex flex-col gap-2">
              <a
                href={api.exportJsonUrl()}
                target="_blank"
                rel="noreferrer"
                className="dos-btn text-center"
              >
                [ EXPORT JSON FORENSIC REPORT ]
              </a>
              <a
                href={api.exportPdfUrl()}
                target="_blank"
                rel="noreferrer"
                className="dos-btn-primary text-center"
              >
                [ EXPORT PDF SECURITY REPORT ]
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crt-panel p-3">
          <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
            RESPONSE HISTORY ({history.length})
          </div>
          <div className="max-h-56 overflow-y-auto text-xs">
            {history.length === 0 ? (
              <div className="text-[#8BAF8C]">NO RESPONSE ACTIONS LOGGED YET.</div>
            ) : (
              history.map((h) => (
                <div
                  key={String(h.id)}
                  className="border-b border-[#244A29]/40 py-1.5"
                >
                  <div className="flex justify-between">
                    <span className="font-bold">
                      {String(h.action_type)} // EVENT {String(h.event_id)}
                    </span>
                    <span className="text-[#8BAF8C]">
                      {String(h.created_at || "").slice(0, 19)}
                    </span>
                  </div>
                  {Boolean(h.notes) && (
                    <div className="text-[#8BAF8C]">NOTE: {String(h.notes)}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="crt-panel p-3">
          <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
            SCAN &amp; REPLAY SESSIONS ({sessions.length})
          </div>
          <div className="max-h-56 overflow-y-auto text-xs">
            {sessions.length === 0 ? (
              <div className="text-[#8BAF8C]">NO SCAN SESSIONS RECORDED YET.</div>
            ) : (
              sessions.map((s) => (
                <div
                  key={String(s.session_id || s.id)}
                  className="flex items-center justify-between border-b border-[#244A29]/40 py-1.5"
                >
                  <div>
                    <span className="font-bold">{String(s.session_id || s.id)}</span>{" "}
                    {String(s.mode)} on {String(s.interface_name)}
                  </div>
                  <div className="text-[#8BAF8C]">
                    APs: {String(s.ap_count ?? 0)} | EVENTS: {String(s.event_count ?? 0)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
