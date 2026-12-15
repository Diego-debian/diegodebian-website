import type { APIRoute } from 'astro';
import { contact } from '../../../../data/commercial';

export const prerender = true;

export const GET: APIRoute = () => {
  const whatsapp = contact.whatsappUrl.match(/^https:\/\/wa\.me\/(\d+)$/)?.[1] ?? '';
  const body = 'window.FIGURE_CONFIG = ' + JSON.stringify({ whatsapp }) + ';\n';
  return new Response(body, {
    headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
  });
};