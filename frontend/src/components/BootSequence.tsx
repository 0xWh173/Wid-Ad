import { useEffect, useState } from "react";

const LINES = [
  "WIFI GUARD KERNEL v2.0 // BRUTALIST SEC-OPS",
  "CHECKING TELEMETRY SUBSYSTEM... OK",
  "LOADING SCAPY 802.11 PARSER.... OK",
  "MOUNTING SQLITE STORE.......... OK",
  "ARMING ROGUE AP / EVIL TWIN.... READY",
];

export function BootSequence({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(1);

  useEffect(() => {
    if (shown >= LINES.length) {
      const t = setTimeout(onDone, 300);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown((s) => s + 1), 130);
    return () => clearTimeout(t);
  }, [shown, onDone]);

  return (
    <div className="fixed inset-0 z-[9500] flex items-center justify-center bg-[#F5F5F0]/95 p-6">
      <div className="w-full max-w-2xl border-2 border-[#111111] bg-[#111111] p-6 text-xs text-white shadow-[6px_6px_0px_#FF551A]">
        <div className="mb-3 border-b border-white/20 pb-2 font-dos text-sm uppercase text-[#FF551A]">
          WIFI GUARD // SYSTEM INITIALIZATION
        </div>
        <div className="space-y-1.5 font-mono">
          {LINES.slice(0, shown).map((ln, idx) => (
            <div key={idx}>&gt; {ln}</div>
          ))}
          <div>
            &gt; <span className="dos-cursor" />
          </div>
        </div>
        <button
          type="button"
          onClick={onDone}
          className="mt-5 border-2 border-[#FF551A] bg-[#FF551A] px-3 py-1 text-[10px] font-extrabold text-[#111111] hover:bg-white"
        >
          [ESC] SKIP INIT
        </button>
      </div>
    </div>
  );
}
