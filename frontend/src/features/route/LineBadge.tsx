import { lineInfo } from "../../lib/lines";

/** Distintivo della linea con il suo colore: M1 rossa, M2 verde, M3 gialla, M4 blu, M5 lilla. */
export function LineBadge({ mode, line, size = "md" }: { mode: string; line: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const l = lineInfo(mode, line);
  return (
    <span className={`line line--${size} line--${l.kind}`} style={{ background: l.bg, color: l.fg }} aria-label={l.label} role="img">
      {l.code}
    </span>
  );
}
