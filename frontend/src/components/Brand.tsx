import { PIN, RAMP, WORDMARK, LOCKUP_WIDTH, WORDMARK_SHORT, LOCKUP_SHORT_WIDTH } from "../assets/brand/paths";

/** Marchio "Pin a rampa": il pin sul marciapiede che a destra scende in rampa (giallo tattile). */
export function Mark({ size = 28, color = "var(--asfalto)", ramp = "var(--giallo)" }: { size?: number; color?: string; ramp?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d={PIN} fill={color} fillRule="evenodd" />
      <path d={RAMP} fill={ramp} />
    </svg>
  );
}

/** `short`: nome corto "OAMap" per la barra in alto; il nome completo resta altrove. */
export function Lockup({ height = 28, ink = "var(--ink)", mark = "var(--asfalto)", ramp = "var(--giallo)", short = false }: { height?: number; ink?: string; mark?: string; ramp?: string; short?: boolean }) {
  return (
    <svg height={height} viewBox={`0 0 ${short ? LOCKUP_SHORT_WIDTH : LOCKUP_WIDTH} 64`} role="img" aria-label="OpenAccessMap" focusable="false">
      <path d={PIN} fill={mark} fillRule="evenodd" />
      <path d={RAMP} fill={ramp} />
      <path d={short ? WORDMARK_SHORT : WORDMARK} fill={ink} />
    </svg>
  );
}
