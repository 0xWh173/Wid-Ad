import { useState } from "react";
import { api } from "../api";

export function DosTerminalBar({ onCommandExecuted }: { onCommandExecuted?: () => void }) {
  const [cmd, setCmd] = useState("");
  const [output, setOutput] = useState("TYPE 'HELP' FOR SUPPORTED DEFENSIVE COMMANDS.");
  const [busy, setBusy] = useState(false);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmd.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const res = await api.execTerminal(trimmed);
      setOutput(res.output);
      setCmd("");
      onCommandExecuted?.();
    } catch (err) {
      setOutput(`ERR: ${err instanceof Error ? err.message : "Command failed"}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-2 border-[#111111] bg-[#111111] p-3 text-xs text-white shadow-[3px_3px_0px_#FF551A]">
      <div className="mb-2 flex items-center justify-between border-b border-white/20 pb-1.5">
        <span className="font-bold uppercase tracking-wider text-[#FF551A]">
          COMMAND CONSOLE // SEC-OPS CLI
        </span>
        <span className="font-mono text-[10px] text-white/60">PASSIVE MODE</span>
      </div>
      <div className="mb-2 whitespace-pre-wrap font-mono text-white/80">{output}</div>
      <form onSubmit={run} className="flex items-center gap-2 border-t border-white/20 pt-2">
        <span className="font-mono font-bold text-[#FF551A]">WIFIGUARD&gt;</span>
        <input
          type="text"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="HELP | STATUS | INTERFACES | SCAN | START | STOP | DEMO"
          className="flex-1 bg-transparent font-mono text-white placeholder-white/40 outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="border-2 border-[#FF551A] bg-[#FF551A] px-3 py-1 text-[10px] font-extrabold text-[#111111] hover:bg-white"
        >
          EXEC
        </button>
      </form>
    </div>
  );
}
