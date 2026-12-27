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
};

/** One color per family member, chosen to stay readable as white text and as a tint. */
export const memberPalette = [
  '#D9534F', '#3B7DD8', '#E0A21B', '#5BA55B', '#9B59B6', '#E67E22',
  '#16A2A2', '#D6458F', '#6B7A8F', '#8C5A3C', '#4C54C8', '#7A9A1E',
];

export const radius = { sm: 6, md: 10, lg: 16 };

/** Screens at least this wide (in dp) get the wall-tablet layout. The Lenovo M10 is 1280 x 800 dp. */
export const TABLET_MIN_WIDTH = 900;

/** Adds transparency to a #RRGGBB color, for tinted event backgrounds. */
export function tint(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return `${hex}${a}`;
}
