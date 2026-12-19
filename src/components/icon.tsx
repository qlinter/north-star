const paths = {
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l6 6',
  panel: 'M3 4h18v16H3zM9 4v16M16 9l-3 3 3 3',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',
  moon: 'M21 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11Z',
  system: 'M2 4h20v13H2zM12 17v4M8 21h8',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
  follow: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  bookmark: 'M6 3h12v18l-6-4-6 4Z',
  close: 'M5 5l14 14M5 19 19 5',

  calendar:
    'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM7 2v5M17 2v5M3 10h18M7 14h2m3 0h1m3 0h1M7 17h2m3 0h1',
  news: 'M5 20a2 2 0 0 1-2-2V4h15v14a2 2 0 1 0 4 0V9h-4M5 20h15M7 8h7M7 12h7M7 16h4',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  stack: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  database: 'M3 6a9 3.5 0 1 0 18 0A9 3.5 0 1 0 3 6M3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  rows: 'M3 5h18M3 12h18M3 19h18',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  rise: 'm3 17 6-6 4 4 8-9m-6 0h6v6',
  previous: 'm15 5-7 7 7 7',
  enter: 'M20 5v8H4m6-6-6 6 6 6',
  alert: 'M12 9v4m0 4v.1M10 4a2.25 2.25 0 0 1 4 0l8 14a2 2 0 0 1-2 3H4a2 2 0 0 1-2-3Z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  sliders: 'M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6',
  refresh: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5',
  'back-list': 'M10 6h10M10 12h10M10 18h10M6 9l-3 3 3 3M3 12h4',
  chart: 'M4 4v16h16M8 14l4-5 4 3 4-7',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  check: 'M5 12l4 4L19 6',
};
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
