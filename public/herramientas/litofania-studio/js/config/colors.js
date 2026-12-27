// Colores de las piezas impresas. Son presentación: nunca cambian la geometría.
export const PALETTE = [
  { name: 'Negro', hex: '#222426' },
  { name: 'Blanco', hex: '#f5f4ef' },
  { name: 'Rojo', hex: '#d32f2f' },
  { name: 'Amarillo', hex: '#f2c200' },
  { name: 'Azul', hex: '#1f5fbf' }
];
const WHITE = PALETTE[1].hex;
// La lámina y el difusor van en blanco translúcido: es el material que reproduce la foto.
export const TRANSLUCENT = { name: 'Blanco translúcido', hex: WHITE };
export const COLOR_PARTS = { body: 'Carcasa', lid: 'Tapa', tray: 'Soporte LED', key: 'Cuña USB-C' };
export const DEFAULT_COLORS = Object.freeze({ body: WHITE, lid: WHITE, tray: WHITE, key: WHITE });

export const cleanColor = (value, fallback) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback);
export const colorName = hex => PALETTE.find(c => c.hex === String(hex).toLowerCase())?.name ?? `Personalizado (${String(hex).toUpperCase()})`;
export const isDark = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 90;
};
