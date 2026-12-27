// Sanea el diseño guardado en el navegador: tipos, rangos y listas cerradas. No usa el DOM.
import { BOX_DEFAULTS, SWITCH_DEFAULTS, FACE_NAMES } from '../geometry/slidebox.js';
import { SHAPE_NAMES } from '../geometry/holes.js';
import { USBC_DEFAULTS } from '../geometry/usbc-mount.js';
import { DEFAULT_COLORS, cleanColor } from './colors.js';

export const LIMITS = {
  litho: { width: [50, 200], height: [50, 200], border: [0, 8], resolution: [120, 360] },
  box: {
    clearance: [0.1, 0.8], engage: [1.2, 6], railT: [1.2, 5], lip: [1.2, 6], wall: [1.6, 5], lidGap: [0.1, 0.45],
    depth: [0, 140], mixing: [8, 80], cableSpace: [8, 60], trayT: [1, 5], fit: [0.1, 0.8], grip: [3, 12],
    stripW: [4, 20], stripT: [0.8, 6], rows: [1, 8], rowGap: [0, 80], rowLen: [0, 200], diffuserT: [0.4, 3]
  },
  holes: 40
};
const THICKNESS = [1, 1.5, 2, 2.5, 3];

const object = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const finite = v => typeof v === 'number' && Number.isFinite(v);
const num = (v, [lo, hi], fallback) => (finite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);

function cleanHole(h) {
  const hole = object(h);
  if (!/^[\w-]{1,40}$/.test(hole.id ?? '') || !Object.hasOwn(SHAPE_NAMES, hole.shape ?? '') || !Object.hasOwn(FACE_NAMES, hole.face ?? '')) return null;
  const out = { id: hole.id, face: hole.face, shape: hole.shape };
  for (const [key, range] of [['x', [-500, 500]], ['y', [-500, 500]], ['rot', [0, 360]], ['d', [1, 120]], ['w', [1, 120]], ['h', [1, 120]], ['r', [0, 60]], ['clearance', [0, 1.5]]]) {
    if (hole[key] === undefined) continue;
    if (!finite(hole[key])) return null;
    out[key] = num(hole[key], range);
  }
  return out;
}

// Medidas opcionales (USB-C, interruptor): solo las claves conocidas con número válido.
const known = (value, defaults) => Object.fromEntries(Object.entries(object(value)).filter(([k, v]) => Object.hasOwn(defaults, k) && finite(v) && v >= 0 && v <= 100));

export function cleanDesign(saved, base) {
  const s = object(saved), L = object(s.litho), B = object(s.box), light = object(s.light), colors = object(s.colors);
  const litho = { ...base.litho };
  for (const [key, range] of Object.entries(LIMITS.litho)) litho[key] = num(L[key], range, base.litho[key]);
  litho.tMax = oneOf(L.tMax, THICKNESS, base.litho.tMax);
  litho.tMin = finite(L.tMin) && L.tMin >= 0.4 && L.tMin < litho.tMax ? L.tMin : Math.min(base.litho.tMin, litho.tMax - 0.2);
  litho.print = oneOf(L.print, ['vertical', 'flat'], base.litho.print);
  litho.lock = bool(L.lock, base.litho.lock);

  const box = {};
  for (const [key, fallback] of Object.entries(BOX_DEFAULTS)) {
    if (key === 'openTo') box[key] = oneOf(B[key], ['left', 'right'], fallback);
    else if (typeof fallback === 'boolean') box[key] = bool(B[key], fallback);
    else box[key] = num(B[key], LIMITS.box[key] ?? [0, 200], fallback);
  }
  box.rows = Math.round(box.rows);

  const wpm = light.wattsPerM;
  return {
    litho, box,
    holes: (Array.isArray(s.holes) ? s.holes : base.holes).map(cleanHole).filter(Boolean).slice(0, LIMITS.holes),
    light: { type: oneOf(light.type, ['cob', 'smd'], base.light.type), wattsPerM: /^\d{0,4}([.,]\d{0,3})?$/.test(wpm ?? '') ? String(wpm ?? '') : base.light.wattsPerM },
    usb: known(s.usb, USBC_DEFAULTS),
    sw: { ...base.sw, ...known(s.sw, SWITCH_DEFAULTS) },
    colors: Object.fromEntries(Object.keys(DEFAULT_COLORS).map(k => [k, cleanColor(colors[k], base.colors[k])]))
  };
}
