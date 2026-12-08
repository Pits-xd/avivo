// Íconos propios (trazos simples) para las barras de herramientas.
const P: Record<string, string> = {
  play: 'M7 5l12 7-12 7z',
  next: 'M5 5l10 7-10 7zM17 5h2v14h-2z',
  addList: 'M3 6h12M3 12h12M3 18h8M18 15v6M15 18h6',
  check: 'M4 12l5 5L20 6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  rows: 'M4 6h16M4 12h16M4 18h16',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  chat: 'M4 5h16v11H9l-5 4z',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  plus: 'M12 5v14M5 12h14',
  prev: 'M19 5L9 12l10 7zM5 5h2v14H5z',
  search: 'M10 17a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM21 21l-6-6',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6',
  copy: 'M8 8h11v12H8zM5 16V4h11',
};
export function Icon({ name, size = 16 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={P[name] ?? ''} fill={name === 'play' || name === 'next' || name === 'prev' ? 'currentColor' : 'none'} />
    </svg>
  );
}
