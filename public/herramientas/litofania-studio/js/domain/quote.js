// Mensaje de cotización por WhatsApp. No envía nada: solo prepara el enlace. No usa el DOM.
import { DEFAULT_COLORS, colorName } from '../config/colors.js';

const n = v => String(+(+v).toFixed(2)).replace('.', ',');

export function quoteMessage({ product, width, height, tMax, colors = DEFAULT_COLORS }) {
  const lamp = product === 'lamp';
  const colour = lamp && colorName(colors.body) + (colors.lid !== colors.body ? ` (tapa: ${colorName(colors.lid)})` : '');
  return [
    'Hola, DiegoDebian. Me interesa solicitar una litofanía personalizada.',
    'Quisiera información sobre precio y fabricación.',
    `Medidas seleccionadas\n${n(width)} × ${n(height)} mm`,
    `Espesor máximo\n${n(tMax)} mm`,
    `Modelo\n${lamp ? 'Carcasa integral con tapa deslizante' : 'Litofanía plana'}`,
    lamp ? `Color de carcasa\n${colour}` : null,
    `Producto\n${lamp ? 'lámpara' : 'litofanía sola'}`,
    '¿Me pueden ayudar con la cotización?'
  ].filter(Boolean).join('\n\n');
}

// null si el número no está configurado o no es válido.
export const whatsappUrl = (number, text) => (/^\d{8,15}$/.test(number ?? '') ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null);
