// Única fuente de los accesorios: la usan Productos (catálogo) y Reparación (acceso compacto).
// Sin existencias, precios ni compatibilidades hasta que haya inventario aprobado.
export interface Accessory {
  id: string;
  name: string;
  summary: string;
  /** Imagen cuadrada en /images/accesorios/<slug>-400.webp y -800.webp. */
  image?: { slug: string; alt: string };
  /** Sin imagen publicable: diagrama técnico que la sustituye y su color. */
  diagram?: 'carcasa' | 'protector';
  tint?: { top: string; side: string };
}

export const accessoriesTitle = 'Accesorios para celulares';
export const accessoriesHref = '/productos/#accesorios';
export const accessoriesImageNote = 'Imágenes ilustrativas, algunas generadas o mejoradas mediante IA. Consulta los diseños, colores y referencias disponibles para tu dispositivo. Los modelos indicados en las imágenes no confirman compatibilidad.';

export const accessories: Accessory[] = [
  { id: 'fundas-magneticas', name: 'Fundas magnéticas', summary: 'Con aro magnético en la parte trasera.', image: { slug: 'funda-magnetica', alt: 'Funda con aro magnético y borde plata en su empaque; en el recuadro, acabado rosa dorado.' } },
  { id: 'fundas-silicona', name: 'Fundas de silicona', summary: 'Flexibles y de color entero.', image: { slug: 'funda-silicona', alt: 'Funda de silicona azul claro; en el recuadro, variante azul oscuro.' } },
  { id: 'protectores-pantalla', name: 'Protectores de pantalla', summary: 'Cuidan la pantalla. No reparan una que ya está rota.', diagram: 'protector', tint: { top: '--titanium-100', side: '--titanium-300' } },
  { id: 'fundas-decorativas', name: 'Fundas decorativas', summary: 'Para darle tu estilo al teléfono.', diagram: 'carcasa', tint: { top: '--crimson-300', side: '--crimson-700' } },
  { id: 'fundas-transparentes', name: 'Fundas transparentes', summary: 'Protegen y dejan ver el color del equipo.', image: { slug: 'funda-transparente', alt: 'Detalle de una funda transparente en la zona de las cámaras.' } },
];
