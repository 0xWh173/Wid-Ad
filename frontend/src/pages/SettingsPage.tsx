import { useEffect, useState } from "react";
import { api } from "../api";

export function SettingsPage({
  onSettingsChanged,
}: {
  onSettingsChanged: (settings: Record<string, string>) => void;
}) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await api.settings();
      setSettings(res.settings);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateKey = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      onSettingsChanged(res.settings);
      setStatusMsg("CONFIGURATION SAVED TO SQLITE.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "SAVE_FAILED");
    }
  };

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="border border-[#244A29] bg-[#09110A] px-3 py-1.5 text-xs text-[#70FF80]">
          &gt; {statusMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crt-panel p-4 space-y-3">
          <div className="border-b border-[#244A29] pb-1 text-xs font-bold">
            CRT / DOS DISPLAY PREFERENCES
          </div>

          <label className="flex items-center justify-between text-xs">
            <span>CRT SCANLINES &amp; PHOSPHOR GLOW</span>
            <input
              type="checkbox"
              checked={settings.crt_effects === "true"}
              onChange={(e) =>
                updateKey("crt_effects", e.target.checked ? "true" : "false")
              }
            />
          </label>

          <label className="flex items-center justify-between text-xs">
            <span>CRT SCREEN FLICKER EFFECT</span>
            <input
              type="checkbox"
              checked={settings.crt_flicker === "true"}
              onChange={(e) =>
                updateKey("crt_flicker", e.target.checked ? "true" : "false")
              }
            />
          </label>

          <label className="flex items-center justify-between text-xs">
            <span>DOS BOOT SEQUENCE ON STARTUP</span>
            <input
              type="checkbox"
              checked={settings.boot_sequence === "true"}
              onChange={(e) =>
                updateKey("boot_sequence", e.target.checked ? "true" : "false")
              }
            />
          </label>
        </div>

        <div className="crt-panel p-4 space-y-3">
          <div className="border-b border-[#244A29] pb-1 text-xs font-bold">
            DETECTION ENGINE THRESHOLDS &amp; SCANNING
          </div>

          <label className="block text-xs">
            <span className="text-[#8BAF8C]">SCAN INTERVAL (SECONDS)</span>
            <input
              className="dos-input mt-1 w-full"
              type="number"
              min={2}
              max={60}
              value={settings.scan_interval_sec || "5"}
              onChange={(e) => updateKey("scan_interval_sec", e.target.value)}
            />
          </label>

          <label className="block text-xs">
            <span className="text-[#8BAF8C]">DEAUTH FLOOD THRESHOLD (FRAMES / WINDOW)</span>
            <input
              className="dos-input mt-1 w-full"
              type="number"
              min={3}
              max={500}
              value={settings.deauth_threshold || "12"}
              onChange={(e) => updateKey("deauth_threshold", e.target.value)}
            />
          </label>

          <label className="block text-xs">
            <span className="text-[#8BAF8C]">DISASSOC FLOOD THRESHOLD (FRAMES / WINDOW)</span>
            <input
              className="dos-input mt-1 w-full"
              type="number"
              min={3}
              max={500}
              value={settings.disassoc_threshold || "10"}
              onChange={(e) => updateKey("disassoc_threshold", e.target.value)}
            />
          </label>

          <label className="block text-xs">
            <span className="text-[#8BAF8C]">BEACON ANOMALY THRESHOLD (FRAMES / WINDOW)</span>
            <input
              className="dos-input mt-1 w-full"
              type="number"
              min={10}
              max={1000}
              value={settings.beacon_anomaly_threshold || "45"}
              onChange={(e) => updateKey("beacon_anomaly_threshold", e.target.value)}
            />
          </label>

          <label className="block text-xs">
            <span className="text-[#8BAF8C]">PROBE ANOMALY THRESHOLD (FRAMES / WINDOW)</span>
            <input
              className="dos-input mt-1 w-full"
              type="number"
              min={5}
              max={500}
              value={settings.probe_anomaly_threshold || "25"}
              onChange={(e) => updateKey("probe_anomaly_threshold", e.target.value)}
            />
          </label>
        </div>

        <div className="lg:col-span-2 flex justify-end">
          <button type="submit" className="dos-btn-primary">
            [ SAVE SETTINGS ]
          </button>
        </div>
      </form>
    </div>
  );
}
