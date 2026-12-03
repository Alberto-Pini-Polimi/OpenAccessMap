// Icone dell'interfaccia: disegnate su griglia 24, tratto 1.8, estremità tonde. Decorative per
// default (aria-hidden): il nome dell'azione sta sempre nel testo o in aria-label del controllo.

const P: Record<string, string> = {
  search: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5 20 20",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16",
  places: "M7 3.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V4.5a1 1 0 0 1 1-1Z",
  pin: "M12 21s-6.5-6.2-6.5-11.3A6.5 6.5 0 0 1 12 3.2a6.5 6.5 0 0 1 6.5 6.5C18.5 14.8 12 21 12 21Zm0-8.8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  globe: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm-9 9h18M12 3c2.6 2.6 3.6 5.6 3.6 9s-1 6.4-3.6 9c-2.6-2.6-3.6-5.6-3.6-9S9.4 5.6 12 3Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8.5c.6-3.6 3.7-6 7.5-6s6.9 2.4 7.5 6",
  close: "M6 6l12 12M18 6 6 18",
  arrow: "M4.5 12h15m-6-6 6 6-6 6",
  back: "M19.5 12h-15m6-6-6 6 6 6",
  swap: "M7 4v16m0 0-3.5-3.5M7 20l3.5-3.5M17 20V4m0 0-3.5 3.5M17 4l3.5 3.5",
  speed: "M4.6 17a8.5 8.5 0 1 1 14.8 0M12 14l4-5M12 15.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 3.8 2.8 19.5h18.4L12 3.8ZM12 9.5v4.5m0 2.8v.2",
  info: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 8v5.5m0-9v.3",
  logout: "M14 4.5h3.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14M10 16l-4-4 4-4m-4 4h10",
  plus: "M12 5v14M5 12h14",
  edit: "M4 20h4L19.3 8.7a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4 16v4Zm10-14 4 4",
  trash: "M4.5 7h15M9.5 7V4.5h5V7m-8 0 .8 12a1.5 1.5 0 0 0 1.5 1.5h6.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 11v6m4-6v6",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  eyeOff: "M4 4l16 16M10 6c.6-.1 1.3-.2 2-.2C18 5.8 21.5 12 21.5 12a17 17 0 0 1-2.6 3.4M6.5 7.2C4 9 2.5 12 2.5 12s3.5 6.2 9.5 6.2c1.4 0 2.7-.3 3.8-.8M9.9 9.9a3 3 0 0 0 4.2 4.2",
  layers: "M12 4 3 8.5l9 4.5 9-4.5L12 4Zm-9 8 9 4.5 9-4.5M3 15.5 12 20l9-4.5",
  cube: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Zm0 9L4 7.5M12 12l8-4.5M12 12v9",
  fit: "M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4",
  external: "M14 4h6v6m0-6-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10",
  menu: "M4 7h16M4 12h16M4 17h16",
  down: "M6 9l6 6 6-6",
  clock: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4.5V12l3 2",
  ruler: "M3.5 15.5 15.5 3.5l5 5-12 12-5-5ZM7 12l2 2m1-5 2 2m1-5 2 2",
  home: "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-8.5Z",
  login: "M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10M14 16l4-4-4-4m4 4H8",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13a.5.5 0 0 1 .5.5v8a.5.5 0 0 1-.5.5h-13a.5.5 0 0 1-.5-.5v-8a.5.5 0 0 1 .5-.5ZM12 15v2",
  key: "M14.5 9.5a4.5 4.5 0 1 1-3.4 4.4L4 7V4h3l1 1v2h2l1.2 1.2a4.5 4.5 0 0 1 3.3-1.2Zm1.5 3.5v.2",
  book: "M5 4.5h5.5A2.5 2.5 0 0 1 13 7v13a2 2 0 0 0-2-2H5V4.5Zm14 0h-5.5A2.5 2.5 0 0 0 11 7v13a2 2 0 0 1 2-2h6V4.5Z",
  shield: "M12 3 5 6v5.5c0 4.3 3 7.7 7 9.5 4-1.8 7-5.2 7-9.5V6l-7-3Zm-3 9 2.2 2.2L15.5 10",
  station: "M7 3.5h10a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2ZM5 11h14M8.5 14h.1m6.8 0h.1M8 17l-2 3.5m10-3.5 2 3.5",
  mail: "M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm-.5 1.5 8 6 8-6",
  rotL: "M4.5 9.5A8 8 0 1 1 4 14M4.5 4.5v5h5",
  rotR: "M19.5 9.5A8 8 0 1 0 20 14M19.5 4.5v5h-5",
  compass: "M12 3l3.5 9H8.5L12 3Zm0 18-3.5-9h7L12 21Z",
  building: "M4 20.5h16M6 20.5V7l6-3v16.5M12 9h6v11.5M8.5 9.5h1m-1 3h1m-1 3h1m5-3h1m-1 3h1",
  minus: "M5 12h14",
  locate: "M12 3v3m0 12v3M3 12h3m12 0h3M12 17.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm0-3a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 22, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
    >
      <path d={P[name]} />
    </svg>
  );
}
