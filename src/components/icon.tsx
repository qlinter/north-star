export function Icon({
  name,
  size = 20,
}: {
  name: 'star' | 'arrow' | 'grid' | 'sliders' | 'spark' | 'book' | 'close';
  size?: number;
}) {
  const paths = {
    star: 'M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5Z',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    sliders: 'M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6',
    spark: 'M12 3 14 9l6 2-6 2-2 6-2-6-6-2 6-2zM20 3v4M18 5h4',
    book: 'M4 3h13a3 3 0 0 1 3 3v15H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3M3 17h17M8 7h7M8 11h5',
    close: 'M6 6l12 12M18 6 6 18',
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
