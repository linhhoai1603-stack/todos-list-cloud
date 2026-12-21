const paths = {
  add: 'M12 5v14M5 12h14',
  edit: 'm15 5 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z',
  delete: 'M3 6h18M9 6V3h6v3M5 6l1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M6 18 18 6',
  refresh: 'M20 4v6h-6M4 20v-6h6M20 10a8.2 8.2 0 0 0-15-3M4 14a8.2 8.2 0 0 0 15 3',
  calendar: 'M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2',
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function EmptyList() {
  return (
    <svg viewBox="0 0 130 96" width="116" aria-hidden="true">
      <ellipse cx="65" cy="84" rx="49" ry="6" fill="#ecf4ed" />
      <g transform="rotate(9 65 48)" strokeLinejoin="round" stroke="#286d58" strokeWidth="2.5">
        <rect x="42" y="15" width="54" height="67" rx="8" fill="#a7d9b5" />
        <rect x="36" y="15" width="54" height="67" rx="8" fill="#f8fff5" />
        <rect x="50" y="10" width="25" height="11" rx="4" fill="#ffdb82" />
        <path d="m45 38 3 3 6-7m-9 16 3 3 6-7" fill="none" strokeLinecap="round" />
        <path d="M61 38h19M61 50h15M46 65h26" strokeLinecap="round" stroke="#9bc9ac" />
      </g>
      <path d="m18 25 3 8 8 3-8 3-3 8-3-8-8-3 8-3zm90 28 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f7bc42" />
      <circle cx="111" cy="24" r="3" fill="#7fb99f" />
    </svg>
  )
}
