import type { APIRoute } from 'astro';
import { catalogItems } from '../data/catalog';
import { services } from '../data/commercial';
import { tools } from '../data/tools';

const fixedRoutes = [
  '/', '/servicios/', '/productos/', '/herramientas/', '/nebula/', '/perfil/',
  '/contacto/', '/condiciones/', '/privacidad/', '/herramientas/figure-studio/privacidad/',
];

export const GET: APIRoute = ({ site }) => {
  const paths = new Set([
    ...fixedRoutes,
    ...services.map((service) => `/servicios/${service.id}/`),
    ...catalogItems.map((item) => `/productos/${item.id}/`),
    ...tools.map((tool) => tool.href),
  ]);
  const origin = site?.origin ?? 'https://diegodebian.online';
  const urls = [...paths].map((path) => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
