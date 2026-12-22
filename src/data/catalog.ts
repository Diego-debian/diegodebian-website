import { accessories } from './accessories';
import { products } from './commercial';
import { designs } from './designs';
import type { DiagramName } from '../lib/design-d/diagramas.js';

export type CommercialAction = 'comprar' | 'fabricar' | 'cotizar';
export type CatalogAvailability = 'available' | 'made-to-order' | 'example';

export interface CatalogImage {
  src: string;
  srcset?: string | undefined;
  width: number;
  height: number;
  alt: string;
}

export interface CatalogVariant {
  id: string;
  label: string;
  colorVar?: string | undefined;
}

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  /** Etiqueta del filtro del catálogo. */
  group: string;
  /** Product-type filters for the catalog. */
  productTypes: string[];
  /** Real editorial collections represented by this design. */
  collections: string[];
  /** La imagen es la vista digital de un diseño, no una fotografía. */
  digitalPreview?: boolean | undefined;
  /** Etiqueta y nota para imágenes comerciales de referencia. */
  imageLabel?: string | undefined;
  imageNote?: string | undefined;
  /** Sale primero en los destacados de Inicio. */
  featured?: boolean | undefined;
  variantLabel?: string | undefined;
  images?: CatalogImage[] | undefined;
  diagram?: DiagramName | undefined;
  tint?: { top: string; side: string } | undefined;
  /** Precio confirmado en pesos colombianos (COP). Omitir si aún no está confirmado. */
  priceCop?: number | undefined;
  priceNote: string;
  shortDescription: string;
  description: string;
  dimensions?: string | undefined;
  material?: string | undefined;
  variants?: CatalogVariant[] | undefined;
  availability: CatalogAvailability;
  availabilityLabel: string;
  customizable?: {
    label: string;
    placeholder: string;
    helper?: string;
  } | undefined;
  commercialAction: CommercialAction;
  commercialActionLabel: string;
  quoteNeeds?: string[] | undefined;
  toolHref?: string | undefined;
  toolCtaLabel?: string | undefined;
}

export function formatCop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

const stableSku = (family: 'ACC' | 'DIS' | '3D', id: string) =>
  `DD-${family}-${id.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`;

const default3dColors: CatalogVariant[] = [
  { id: 'titanio', label: 'Titanio', colorVar: '--titanium-100' },
  { id: 'grafito', label: 'Grafito', colorVar: '--graphite-600' },
  { id: 'carmesi', label: 'Carmesí', colorVar: '--crimson-300' },
  { id: 'verde', label: 'Verde', colorVar: '--green-300' },
  { id: 'marfil', label: 'Marfil', colorVar: '--white' },
];

const accessoryItems: CatalogItem[] = accessories.map((item) => ({
  id: item.id,
  sku: stableSku('ACC', item.id),
  name: item.name,
  category: 'Accesorios para celulares',
  group: 'Accesorios',
  productTypes: ['Accesorios', 'Tecnología'],
  collections: [],
  images: item.image
    ? [
        {
          src: `/images/accesorios/${item.image.slug}-400.webp`,
          srcset: `/images/accesorios/${item.image.slug}-400.webp 400w, /images/accesorios/${item.image.slug}-800.webp 800w`,
          width: 800,
          height: 800,
          alt: item.image.alt,
        },
      ]
    : undefined,
  diagram: item.diagram,
  tint: item.tint,
  priceNote: 'Consultar precio en COP según modelo',
  shortDescription: item.summary,
  description: `${item.summary} Confirmamos disponibilidad, referencia y valor para tu dispositivo antes de acordar la entrega.`,
  customizable: {
    label: 'Marca y modelo de tu celular',
    placeholder: 'Ej. Redmi Note 13, Galaxy A54, iPhone 13...',
    helper: 'Confirmamos compatibilidad exacta por WhatsApp antes de ordenar.',
  },
  availability: 'example',
  availabilityLabel: 'Consultar disponibilidad',
  commercialAction: 'comprar',
  commercialActionLabel: 'Comprar por WhatsApp',
  quoteNeeds: ['Marca y modelo exacto del celular'],
}));

const productVisualImages: Record<string, CatalogImage[]> = {
  llavero: [
    {
      src: '/images/products/llavero-diegodebian-960.webp',
      srcset: '/images/products/llavero-diegodebian-480.webp 480w, /images/products/llavero-diegodebian-960.webp 960w, /images/products/llavero-diegodebian-1400.webp 1400w',
      width: 960,
      height: 640,
      alt: 'Llavero 3D negro con el texto DiegoDebian como ejemplo de nombre personalizado.',
    },
  ],
  carcasa: [
    {
      src: '/images/products/carcasa-redonda-frontal-960.webp',
      srcset: '/images/products/carcasa-redonda-frontal-480.webp 480w, /images/products/carcasa-redonda-frontal-960.webp 960w',
      width: 917,
      height: 960,
      alt: 'Vista frontal ilustrativa de una carcasa redonda; la imagen incluye cotas de ese ejemplo.',
    },
    {
      src: '/images/products/carcasa-redonda-posterior-553.webp',
      srcset: '/images/products/carcasa-redonda-posterior-480.webp 480w, /images/products/carcasa-redonda-posterior-553.webp 553w',
      width: 553,
      height: 341,
      alt: 'Vista posterior ilustrativa de una carcasa redonda amarilla, negra y blanca.',
    },
    {
      src: '/images/products/carcasa-cuadrada-posterior-553.webp',
      srcset: '/images/products/carcasa-cuadrada-posterior-480.webp 480w, /images/products/carcasa-cuadrada-posterior-553.webp 553w',
      width: 553,
      height: 337,
      alt: 'Vista posterior ilustrativa de una carcasa cuadrada blanca y negra.',
    },
  ],
};

const product3dItems: CatalogItem[] = products.map((product) => ({
  id: product.id,
  sku: stableSku('3D', product.id),
  name: product.name,
  category: product.category,
  group: 'Piezas 3D',
  productTypes: [
    'Piezas 3D',
    ...(product.catalogTypes ?? []),
  ],
  collections: [],
  diagram: product.diagram as DiagramName,
  images: productVisualImages[product.id],
  imageLabel: productVisualImages[product.id] ? 'Visualización ilustrativa' : undefined,
  imageNote: product.id === 'llavero'
    ? 'Visualización ilustrativa. El texto DiegoDebian es un ejemplo; el nombre se define para cada pedido. Las cotas impresas corresponden solo a la imagen de ejemplo.'
    : product.id === 'carcasa'
      ? 'Visualización ilustrativa. Son ejemplos de carcasas; las cotas impresas corresponden solo a una de ellas. Medidas y compatibilidad se confirman para cada encargo.'
      : undefined,
  priceNote: 'Se cotiza en COP según medidas y material',
  shortDescription: product.summary,
  description: product.summary,
  material: product.material,
  variants: product.tintable ? default3dColors : undefined,
  availability: product.status,
  availabilityLabel: product.statusLabel,
  customizable:
    product.status === 'made-to-order'
      ? {
          label: 'Medidas, texto o referencia',
          placeholder: product.quoteNeeds.join(' · '),
          helper: 'Puedes enviar medidas en milímetros, foto o archivo STL/3MF por WhatsApp.',
        }
      : undefined,
  commercialAction: 'fabricar',
  commercialActionLabel: 'Solicitar fabricación',
  quoteNeeds: product.quoteNeeds,
  toolHref: product.id === 'llavero' ? '/herramientas/keychain-studio/' : undefined,
  toolCtaLabel: product.id === 'llavero' ? 'Diseñar y descargar gratis' : undefined,
}));

function designImage(slug: string, alt: string): CatalogImage {
  return {
    src: `/images/disenos/${slug}-480.webp`,
    srcset: `/images/disenos/${slug}-480.webp 480w, /images/disenos/${slug}-960.webp 960w`,
    width: 960,
    height: 960,
    alt,
  };
}

function designCollections(category: string, id: string): string[] {
  if (category === 'Fauna colombiana') return ['Colombia', 'Navidad'];
  if (category === 'Navidad') return ['Navidad'];
  if (category === 'Mascotas') return ['Mascotas', 'Navidad'];
  if (category === 'Mensajes familiares') return ['Familia', ...(id === 'mi-mayor-tesoro' || id === 'juntos-es-mejor' ? ['Navidad'] : [])];
  if (category === 'Profesiones') return ['Profesiones', 'Navidad'];
  if (category === 'Personalizados') return ['Familia', 'Personalizados'];
  return [];
}

const designItems: CatalogItem[] = designs.map((design) => ({
  id: design.id,
  sku: stableSku('DIS', design.id),
  name: design.name,
  category: design.category,
  group: design.category,
  productTypes: ['Llaveros', 'Adornos'],
  collections: designCollections(design.category, design.id),
  digitalPreview: true,
  featured: design.featured,
  images: [
    designImage(design.id, `Diseño digital: ${design.name}`),
    ...(design.hasAlternate ? [designImage(`${design.id}-b`, `Diseño digital: ${design.name}, segunda versión`)] : []),
  ],
  priceNote: 'Precio por cotización',
  shortDescription: design.summary,
  description: `${design.summary} Se fabrica por encargo como llavero o adorno colgante.`,
  variantLabel: 'Formato',
  variants: [
    { id: 'llavero', label: 'Llavero' },
    { id: 'adorno', label: 'Adorno colgante' },
  ],
  availability: 'made-to-order',
  availabilityLabel: 'Diseño por encargo',
  customizable: {
    label: 'Nombre o detalle (opcional)',
    placeholder: 'Ej. un nombre, una fecha, un color',
    helper: 'Confirmamos por WhatsApp si el diseño admite el cambio.',
  },
  commercialAction: 'fabricar',
  commercialActionLabel: 'Solicitar fabricación',
  quoteNeeds: ['Formato: llavero o adorno', 'Tamaño aproximado', 'Cantidad', 'Nombre o mensaje, si lo quieres'],
}));

export const catalogItems: CatalogItem[] = [...designItems, ...accessoryItems, ...product3dItems];

export const catalogCategories = Array.from(
  new Set(catalogItems.map((item) => item.group))
);

export const catalogTypes = ['Llaveros', 'Adornos', 'Accesorios', 'Piezas 3D', 'Tecnología']
  .filter((type) => catalogItems.some((item) => item.productTypes.includes(type)));

export const catalogCollections = Array.from(
  new Set(catalogItems.flatMap((item) => item.collections))
);

export const catalogSections = [
  { id: 'accesorios', title: 'Accesorios para celulares', count: accessoryItems.length },
  { id: 'fabricacion-3d', title: 'Diseño y fabricación 3D', count: product3dItems.length },
].filter((section) => section.count > 0);
