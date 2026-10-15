export function Icon({
  name,
  size = 20,
}: {
  name:
    'star' | 'arrow' | 'grid' | 'sliders' | 'refresh' | 'back-list' | 'chart' | 'link' | 'check';
  size?: number;
}) {
  const paths = {
    star: 'M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5Z',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    sliders: 'M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6',
    refresh: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5',
    'back-list': 'M10 6h10M10 12h10M10 18h10M6 9l-3 3 3 3M3 12h4',
    chart: 'M4 4v16h16M8 14l4-5 4 3 4-7',
    link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
    check: 'M5 12l4 4L19 6',
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
