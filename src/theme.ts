// Colors and sizes shared by every screen.
export const colors = {
  background: '#F7F4EF',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEBE4',
  border: '#E2DDD4',
  text: '#2B2A28',
  textMuted: '#7A756C',
  accent: '#2F6F62',
  accentText: '#FFFFFF',
  today: '#2F6F62',
  family: '#8A8378',
  overdue: '#B5443B',
};

/** One color per family member, chosen to stay readable as white text and as a tint. */
export const memberPalette = [
  '#D9534F', '#3B7DD8', '#E0A21B', '#5BA55B', '#9B59B6', '#E67E22',
  '#16A2A2', '#D6458F', '#6B7A8F', '#8C5A3C', '#4C54C8', '#7A9A1E',
];

export const radius = { sm: 6, md: 10, lg: 16 };

/** Screens at least this wide (in dp) get the wall-tablet layout. The Lenovo M10 is 1280 x 800 dp. */
export const TABLET_MIN_WIDTH = 900;

/** A #RRGGBB color mixed into white, for event backgrounds. Solid, so grid lines don't show through. */
export function tint(hex: string, amount: number): string {
  const part = (i: number) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * amount);
  return `rgb(${part(1)}, ${part(3)}, ${part(5)})`;
}
