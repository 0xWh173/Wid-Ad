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
    <div className="crt-panel mt-6 p-3 text-xs">
      <div className="mb-2 whitespace-pre-wrap text-[#8BAF8C]">{output}</div>
      <form onSubmit={run} className="flex items-center gap-2 border-t border-[#244A29] pt-2">
        <span className="font-bold text-[#70FF80]">C:\WIFIGUARD&gt;</span>
        <input
          type="text"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          placeholder="HELP | STATUS | INTERFACES | SCAN | START | STOP | DEMO"
          className="flex-1 bg-transparent text-[#70FF80] placeholder-[#3c6b42] outline-none"
        />
        <button type="submit" disabled={busy} className="dos-btn px-3 py-1 text-[10px]">
          EXEC
        </button>
      </form>
    </div>
  );
}
