import { useEffect, useState } from "react";

interface AccessPoint {
  bssid: string;
  ssid: string;
  security: string;
  trust_status: string;
  is_demo: number;
}

interface SecurityEvent {
  event_id: string;
  severity: string;
  ssid: string;
  bssid: string;
  summary: string;
}

interface TrustedNetwork {
  id: number;
  ssid: string;
  bssid: string;
}

const API_BASE = "";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as T;
}

export default function App() {
  const [aps, setAps] = useState<AccessPoint[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [trusted, setTrusted] = useState<TrustedNetwork[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [ssid, setSsid] = useState("FreeAirport_EvilTwin");
  const [bssid, setBssid] = useState("DE:AD:BE:EF:99:01");
  const [security, setSecurity] = useState("OPEN");
  const [channel, setChannel] = useState(6);
  const [verdict, setVerdict] = useState<"ROGUE" | "SUSPICIOUS" | "UNKNOWN">("ROGUE");

  const load = async () => {
    try {
      const [a, e, t] = await Promise.all([
        req<AccessPoint[]>("/api/access-points"),
        req<SecurityEvent[]>("/api/events"),
        req<TrustedNetwork[]>("/api/trusted-networks"),
      ]);
      setAps(a);
      setEvents(e);
      setTrusted(t);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Backend not reachable.");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const generatePreset = async () => {
    await req("/api/admin/generate-mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setStatusMsg("Generated preset malicious Evil Twin & Deauth mock Wi-Fi data.");
    await load();
  };

  const injectCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ssid.trim()) return;
    await req("/api/admin/generate-mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ssid: ssid.trim(),
        bssid: bssid.trim() || "DE:AD:BE:EF:13:37",
        security,
        channel,
        trust_status: verdict,
        reason: `Admin mock ${verdict} Wi-Fi (${security}) on CH ${channel}`,
      }),
    });
    setStatusMsg(`Injected mock ${verdict} Wi-Fi "${ssid.trim()}".`);
    await load();
  };

  const clearDemo = async () => {
    await req("/api/monitor/demo-data", { method: "DELETE" });
    setStatusMsg("Cleared mock/demo data. Real scan records preserved.");
    await load();
  };

  const clearAll = async (includeTrusted: boolean) => {
    await req(`/api/admin/clear-all?include_trusted=${includeTrusted}`, { method: "DELETE" });
    setStatusMsg(
      includeTrusted
        ? "Deleted ALL data including trusted baseline."
        : "Deleted all scan history and alerts (trusted baseline kept)."
    );
    await load();
  };

  return (
    <div className="min-h-screen text-[#111111]">
      <header className="border-b-2 border-[#111111] bg-[#111111] px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-dos text-xl font-extrabold uppercase tracking-tight">
            WIFI GUARD // SEPARATE ADMIN CONSOLE
          </h1>
          <p className="mt-0.5 font-mono text-[11px] text-white/70">
            STANDALONE ADMIN FRONTEND (PORT 5174) — MANAGE DATA, DELETE RECORDS &amp; GENERATE MOCK WI-FI
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="dos-btn-primary px-4 py-1.5 text-xs">
          REFRESH DATA
        </button>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-6 text-xs">
        {statusMsg && (
          <div className="border-2 border-[#111111] bg-[#111111] p-3 font-mono font-bold text-[#FF551A]">
            &gt; {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="crt-panel p-4 space-y-3">
            <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
              1. GENERATE MOCK MALICIOUS WI-FI
            </h2>
            <button type="button" onClick={() => void generatePreset()} className="dos-btn-primary px-4 py-2">
              + GENERATE PRESET MALICIOUS WI-FI
            </button>

            <form onSubmit={injectCustom} className="mt-3 space-y-2 border-t-2 border-[#111111] pt-3 font-mono">
              <div className="font-bold uppercase">INJECT CUSTOM MOCK WI-FI</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="Mock SSID" className="dos-input" />
                <input value={bssid} onChange={(e) => setBssid(e.target.value)} placeholder="DE:AD:BE:EF:99:01" className="dos-input" />
                <select value={security} onChange={(e) => setSecurity(e.target.value)} className="dos-input font-bold">
                  <option value="OPEN">OPEN (UNENCRYPTED)</option>
                  <option value="WEP">WEP (WEAK)</option>
                  <option value="WPA2">WPA2</option>
                  <option value="WPA3">WPA3</option>
                </select>
                <select value={verdict} onChange={(e) => setVerdict(e.target.value as "ROGUE" | "SUSPICIOUS" | "UNKNOWN")} className="dos-input font-bold">
                  <option value="ROGUE">ROGUE (MALICIOUS)</option>
                  <option value="SUSPICIOUS">SUSPICIOUS</option>
                  <option value="UNKNOWN">UNKNOWN</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input type="number" min={1} max={177} value={channel} onChange={(e) => setChannel(Number(e.target.value))} className="dos-input w-24" />
                <button type="submit" className="dos-btn px-4 py-1.5">
                  + INJECT CUSTOM WI-FI
                </button>
              </div>
            </form>
          </div>

          <div className="crt-panel p-4 space-y-3">
            <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
              2. DELETE &amp; RESET DATA
            </h2>
            <div className="flex flex-col gap-2.5 pt-1">
              <button type="button" onClick={() => void clearDemo()} className="dos-btn px-4 py-2 text-left">
                CLEAR MOCK / DEMO DATA ONLY (KEEP REAL SCANS)
              </button>
              <button
                type="button"
                onClick={() => void clearAll(false)}
                className="dos-btn px-4 py-2 text-left bg-[#FF551A] text-[#111111]"
              >
                DELETE ALL SCAN HISTORY &amp; EVENTS (KEEP TRUSTED)
              </button>
              <button
                type="button"
                onClick={() => void clearAll(true)}
                className="border-2 border-[#111111] bg-[#D91E18] px-4 py-2 text-left font-extrabold uppercase text-white hover:bg-[#111111] cursor-pointer"
              >
                DELETE EVERYTHING (FACTORY RESET)
              </button>
            </div>
          </div>
        </div>

        <div className="crt-panel p-4">
          <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
            STORED WI-FI RECORDS ({aps.length})
          </h2>
          {aps.length === 0 ? (
            <p className="mt-3 font-mono text-[#575752]">No Wi-Fi records in database.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left font-mono">
                <thead className="border-b-2 border-[#111111] text-[#575752]">
                  <tr>
                    <th className="py-1.5 pr-3">SSID</th>
                    <th className="py-1.5 pr-3">BSSID</th>
                    <th className="py-1.5 pr-3">SECURITY</th>
                    <th className="py-1.5 pr-3">VERDICT</th>
                    <th className="py-1.5 pr-3">SOURCE</th>
                    <th className="py-1.5">DELETE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#111111]/20">
                  {aps.map((ap) => (
                    <tr key={ap.bssid}>
                      <td className="py-1.5 pr-3 font-bold">{ap.ssid || "<HIDDEN>"}</td>
                      <td className="py-1.5 pr-3">{ap.bssid}</td>
                      <td className="py-1.5 pr-3">{ap.security}</td>
                      <td className="py-1.5 pr-3 font-bold">{ap.trust_status}</td>
                      <td className="py-1.5 pr-3">{ap.is_demo ? "MOCK" : "REAL SCAN"}</td>
                      <td className="py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void req(`/api/admin/access-points/${encodeURIComponent(ap.bssid)}`, {
                              method: "DELETE",
                            }).then(load)
                          }
                          className="dos-btn px-2 py-0.5 text-[10px]"
                        >
                          DEL
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="crt-panel p-4">
            <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
              STORED ALERTS ({events.length})
            </h2>
            <div className="mt-3 max-h-56 overflow-y-auto space-y-1.5 font-mono">
              {events.map((ev) => (
                <div key={ev.event_id} className="flex items-center justify-between gap-2 border-2 border-[#111111] bg-[#F5F5F0] px-2.5 py-1.5">
                  <span className="truncate">
                    <strong>[{ev.severity}]</strong> {ev.ssid || ev.bssid} — {ev.summary}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void req(`/api/admin/events/${encodeURIComponent(ev.event_id)}`, {
                        method: "DELETE",
                      }).then(load)
                    }
                    className="dos-btn px-2 py-0.5 text-[10px] shrink-0"
                  >
                    DEL
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="crt-panel p-4">
            <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
              TRUSTED BASELINE ({trusted.length})
            </h2>
            <div className="mt-3 max-h-56 overflow-y-auto space-y-1.5 font-mono">
              {trusted.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 border-2 border-[#111111] bg-[#F5F5F0] px-2.5 py-1.5">
                  <span>
                    <strong>{t.ssid}</strong> ({t.bssid})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void req(`/api/trusted-networks/${t.id}`, { method: "DELETE" }).then(load)
                    }
                    className="dos-btn px-2 py-0.5 text-[10px]"
                  >
                    DEL
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
