export function SeverityBadge({ level }: { level: string }) {
  const s = level.toUpperCase();
  if (s === "CRITICAL" || s === "ROGUE") {
    return (
      <span className="inline-block border-2 border-[#111111] bg-[#D91E18] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
        ! {s}
      </span>
    );
  }
  if (s === "HIGH" || s === "MEDIUM" || s === "SUSPICIOUS") {
    return (
      <span className="inline-block border-2 border-[#111111] bg-[#FF551A] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#111111]">
        ? {s}
      </span>
    );
  }
  if (s === "TRUSTED" || s === "INFO" || s === "LOW") {
    return (
      <span className="inline-block border-2 border-[#111111] bg-[#111111] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
        OK {s}
      </span>
    );
  }
  return (
    <span className="inline-block border-2 border-[#111111] bg-[#F5F5F0] px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
      -- {s}
    </span>
  );
}
