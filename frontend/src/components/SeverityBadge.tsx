export function SeverityBadge({ level }: { level: string }) {
  const s = level.toUpperCase();
  if (s === "CRITICAL" || s === "ROGUE") {
    return (
      <span className="crt-critical-distort inline-block border border-[#FF4D4D] bg-[#2a0808] px-2 py-0.5 text-[10px] font-bold text-[#FF4D4D]">
        [!] {s}
      </span>
    );
  }
  if (s === "HIGH" || s === "MEDIUM" || s === "SUSPICIOUS") {
    return (
      <span className="inline-block border border-[#FFB000] bg-[#241800] px-2 py-0.5 text-[10px] font-bold text-[#FFB000]">
        [?] {s}
      </span>
    );
  }
  if (s === "TRUSTED" || s === "INFO" || s === "LOW") {
    return (
      <span className="inline-block border border-[#70FF80] bg-[#0a1d0c] px-2 py-0.5 text-[10px] font-bold text-[#70FF80]">
        [OK] {s}
      </span>
    );
  }
  return (
    <span className="inline-block border border-[#244A29] bg-[#050805] px-2 py-0.5 text-[10px] text-[#8BAF8C]">
      [--] {s}
    </span>
  );
}
