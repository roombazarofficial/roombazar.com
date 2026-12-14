/*
  Line icons for the sidebar, the tab bar and the stat tiles. 24px grid,
  1.8px stroke, drawn in currentColor so they take the text color around them.
  Always decorative: every icon sits next to its words.
*/

const PATHS = {
  dashboard: "M4 13h6V4H4zM14 20h6v-9h-6zM14 4v4h6V4zM4 20h6v-4H4z",
  leads: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  add: "M12 5v14M5 12h14",
  plans: "M6 3h12l3 6-9 12L3 9zM3 9h18M12 21 8.5 9 12 3l3.5 6z",
  agents:
    "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.6a3 3 0 0 1 0 5.8",
  store: "M4 10v10h16V10M3 5l1.5-2h15L21 5v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5",
  phone:
    "M5 4h3.5l1.5 4.5-2.25 1.5a11 11 0 0 0 6.25 6.25L15.5 14l4.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5A15.5 15.5 0 0 1 3.5 5.5 1.5 1.5 0 0 1 5 4",
  heart:
    "M12 20s-7.5-4.35-7.5-10A4.25 4.25 0 0 1 12 7.5 4.25 4.25 0 0 1 19.5 10c0 5.65-7.5 10-7.5 10",
  rocket:
    "M5 15c-1.5 1.5-2 4.5-2 4.5s3-.5 4.5-2M9.5 14.5l-2-2a14 14 0 0 1 9-8.5c1.5-.5 3 0 3 0s.5 1.5 0 3a14 14 0 0 1-8.5 9zM14.5 9.5h.01M8 12.5H4.5L7 9h4M11.5 16v3.5L15 17v-4",
  wallet: "M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7V6a2 2 0 0 1 2-2h11v3M16 13.5h.01",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12M8.5 13.9 7 21l5-3 5 3-1.5-7.1",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10",
  chart: "M4 20V4M4 20h16M8 16l4-5 3 3 5-7",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
