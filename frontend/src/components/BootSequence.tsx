import { useEffect, useState } from "react";

const LINES = [
  "WIFI GUARD BIOS v2.0 (C) 2026 DEFENSIVE WIRELESS SYSTEMS",
  "CHECKING MEMORY................ 640K OK",
  "LOADING SCAPY 802.11 PARSER.... OK",
  "MOUNTING SQLITE TELEMETRY...... OK",
  "STARTING ROGUE AP / EVIL TWIN.. READY",
];

export function BootSequence({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);

  useEffect(() => {
    if (shown >= LINES.length) {
      const t = setTimeout(onDone, 350);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown((s) => s + 1), 160);
    return () => clearTimeout(t);
  }, [shown, onDone]);

  return (
    <div className="fixed inset-0 z-[9500] flex items-center justify-center bg-[#050805] p-6">
      <div className="crt-panel w-full max-w-2xl p-6 text-xs text-[#70FF80]">
        <div className="space-y-1.5 font-mono">
          {LINES.slice(0, shown).map((ln, idx) => (
            <div key={idx} className="crt-glow">
              &gt; {ln}
            </div>
          ))}
          <div>
            &gt; <span className="dos-cursor" />
          </div>
        </div>
        <button type="button" onClick={onDone} className="dos-btn mt-5 px-3 py-1 text-[10px]">
          [ESC] SKIP BOOT
        </button>
      </div>
    </div>
  );
}
