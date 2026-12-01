import { PIN, RAMP, WORDMARK, LOCKUP_WIDTH } from "../brand/paths";

/** Marchio "Pin a rampa": il pin sul marciapiede che a destra scende in rampa. */
export function Mark({ size = 28, color = "var(--blu)" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d={PIN} fill={color} fillRule="evenodd" />
      <path d={RAMP} fill={color} />
    </svg>
  );
}

export function Lockup({ height = 28, ink = "var(--ink)", mark = "var(--blu)" }: { height?: number; ink?: string; mark?: string }) {
  return (
    <svg height={height} viewBox={`0 0 ${LOCKUP_WIDTH} 64`} role="img" aria-label="OpenAccessMap" focusable="false">
      <path d={PIN} fill={mark} fillRule="evenodd" />
      <path d={RAMP} fill={mark} />
      <path d={WORDMARK} fill={ink} />
    </svg>
  );
}
