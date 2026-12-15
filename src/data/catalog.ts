import { accessories } from './accessories';
import { products } from './commercial';
import type { DiagramName } from '../lib/design-d/diagramas.js';

export type CommercialAction = 'comprar' | 'fabricar' | 'cotizar';
export type CatalogAvailability = 'available' | 'made-to-order' | 'example';

export interface CatalogImage {
  src: string;
  srcset?: string;
  width: number;
  height: number;
  alt: string;
}

export interface CatalogVariant {
  id: string;
  label: string;
  colorVar?: string;
}

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  images?: CatalogImage[];
  diagram?: DiagramName;
  tint?: { top: string; side: string };
  /** Precio confirmado en pesos colombianos (COP). Omitir si aún no está confirmado. */
  priceCop?: number;
  priceNote: string;
  shortDescription: string;
  description: string;
  dimensions?: string;
  material?: string;
  variants?: CatalogVariant[];
  availability: CatalogAvailability;
  availabilityLabel: string;
  customizable?: {
    label: string;
    placeholder: string;
    helper?: string;
  };
  commercialAction: CommercialAction;
  commercialActionLabel: string;
  quoteNeeds?: string[];
  toolHref?: string;
  toolCtaLabel?: string;
}

export function formatCop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

const default3dColors: CatalogVariant[] = [
  { id: 'titanio', label: 'Titanio', colorVar: '--titanium-100' },
  { id: 'grafito', label: 'Grafito', colorVar: '--graphite-600' },
  { id: 'carmesi', label: 'Carmesí', colorVar: '--crimson-300' },
  { id: 'verde', label: 'Verde', colorVar: '--green-300' },
  { id: 'marfil', label: 'Marfil', colorVar: '--white' },
];

const accessoryItems: CatalogItem[] = accessories.map((item, idx) => ({
  id: item.id,
  sku: `DD-ACC-${String(idx + 1).padStart(3, '0')}`,
  name: item.name,
  category: 'Accesorios para celulares',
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

const product3dItems: CatalogItem[] = products.map((product, idx) => ({
  id: product.id,
  sku: `DD-3D-${String(idx + 1).padStart(3, '0')}`,
  name: product.name,
  category: product.category,
  diagram: product.diagram as DiagramName,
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

export const catalogItems: CatalogItem[] = [...accessoryItems, ...product3dItems];

export const catalogCategories = Array.from(
  new Set(catalogItems.map((item) => item.category))
);

export const catalogSections = [
  { id: 'accesorios', title: 'Accesorios para celulares', count: accessoryItems.length },
  { id: 'fabricacion-3d', title: 'Diseño y fabricación 3D', count: product3dItems.length },
].filter((section) => section.count > 0);
