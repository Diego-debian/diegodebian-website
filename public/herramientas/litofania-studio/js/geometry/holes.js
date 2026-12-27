// Modelo de huecos de la caja. No usa el DOM.
// Coordenadas de cara: u a la derecha y v hacia arriba, vistas desde fuera, en mm desde el centro.
// La holgura es POR LADO: el corte mide nominal + 2 × holgura.

export const SHAPE_NAMES = {
  circle: 'Círculo', square: 'Cuadrado', rect: 'Rectángulo', rounded: 'Redondeado', usbc: 'USB-C', switch: 'Interruptor'
};

// Plantillas. USB-C e interruptor son PROVISIONALES hasta medir las piezas reales.
const PRESETS = {
  circle: { d: 8, clearance: 0 },
  square: { w: 10, clearance: 0 },
  rect: { w: 14, h: 8, clearance: 0 },
  rounded: { w: 14, h: 8, r: 2, clearance: 0 },
  usbc: { w: 9, h: 3.3, r: 1.6, clearance: 0.3 },
  switch: { w: 13.5, h: 8.8, clearance: 0.2 }
};
export const PROVISIONAL_SHAPES = ['usbc', 'switch'];
export const hasRadius = shape => shape === 'rounded' || shape === 'usbc';

export const EDGE_MIN = 1.5;  // material mínimo hasta el borde de la cara
export const GAP_MIN = 0.8;   // entre huecos: por debajo, error
export const GAP_OK = 1.5;    // por debajo, aviso
const LIMIT = { size: [1, 120], clearance: [0, 1.5] };

const round = v => Math.round(v * 100) / 100;
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, round(v)));

let counter = 0;
export function createHole(shape, face) {
  if (!PRESETS[shape]) throw new Error(`Forma de hueco desconocida: ${shape}`);
  return { id: `h${Date.now().toString(36)}${counter++}`, face, shape, x: 0, y: 0, rot: 0, ...PRESETS[shape] };
}

export function holeSize(h) {
  if (h.shape === 'circle') return [h.d, h.d];
  if (h.shape === 'square') return [h.w, h.w];
  return [h.w, h.h];
}

export function resizeHole(h, patch) {
  const next = { ...h };
  for (const key of ['d', 'w', 'h']) if (patch[key] !== undefined && key in next) next[key] = clamp(patch[key], LIMIT.size);
  if (patch.clearance !== undefined) next.clearance = clamp(patch.clearance, LIMIT.clearance);
  if (patch.rot !== undefined) next.rot = ((round(patch.rot) % 360) + 360) % 360;
  if (patch.x !== undefined) next.x = round(patch.x);
  if (patch.y !== undefined) next.y = round(patch.y);
  if (hasRadius(next.shape)) next.r = clamp(patch.r ?? next.r, [0, Math.min(...holeSize(next)) / 2]);
  return next;
}

// Cambia la forma sin borrar el hueco: conserva id, cara, posición, giro, holgura y tamaño aproximado.
export function convertHole(h, shape) {
  if (shape === h.shape) return { ...h };
  const [w, v] = holeSize(h), base = { id: h.id, face: h.face, shape, x: h.x, y: h.y, rot: h.rot, clearance: h.clearance };
  if (shape === 'circle') return { ...base, d: Math.min(w, v) };
  if (shape === 'square') return { ...base, w: Math.min(w, v) };
  const sized = { ...base, w, h: v };
  if (hasRadius(shape)) sized.r = round(Math.min(h.r ?? Math.min(w, v) / 4, Math.min(w, v) / 2));
  return sized;
}

// Contorno convexo del corte (con holgura), en coordenadas de cara, sentido antihorario.
export function outline(h, segments = 64) {
  const c = h.clearance;
  let [w, v] = holeSize(h).map(s => s + 2 * c);
  let points;
  if (h.shape === 'circle') {
    points = Array.from({ length: segments }, (_, i) => {
      const a = 2 * Math.PI * i / segments;
      return [w / 2 * Math.cos(a), w / 2 * Math.sin(a)];
    });
  } else {
    const r = hasRadius(h.shape) ? Math.min(h.r + c, w / 2, v / 2) : 0;
    const n = r > 0 ? segments / 4 : 0;
    points = [];
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => {
      for (let i = 0; i <= n; i++) {
        const a = Math.PI / 2 * (q + (n ? i / n : 0));
        points.push([sx * (w / 2 - r) + r * Math.cos(a), sy * (v / 2 - r) + r * Math.sin(a)]);
      }
    });
    // Sin puntos repetidos (radio máximo)
    points = points.filter((p, i) => { const q = points[(i + 1) % points.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  }
  const t = (h.rot || 0) * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
  return points.map(([x, y]) => [h.x + x * cos - y * sin, h.y + x * sin + y * cos]);
}

export function bbox(points) {
  const u = points.map(p => p[0]), v = points.map(p => p[1]);
  return { u0: Math.min(...u), u1: Math.max(...u), v0: Math.min(...v), v1: Math.max(...v) };
}

/* ---------- Distancias entre polígonos convexos ---------- */
function segmentDistance([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function overlaps(a, b) { // eje separador
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], nx = q[1] - p[1], ny = p[0] - q[0];
      const range = pts => pts.reduce(([lo, hi], [x, y]) => { const d = x * nx + y * ny; return [Math.min(lo, d), Math.max(hi, d)]; }, [Infinity, -Infinity]);
      const [a0, a1] = range(a), [b0, b1] = range(b);
      if (a1 <= b0 + 1e-9 || b1 <= a0 + 1e-9) return false;
    }
  }
  return true;
}

// 0 si se solapan; si no, la separación mínima.
export function polygonGap(a, b) {
  if (overlaps(a, b)) return 0;
  let min = Infinity;
  for (const [points, poly] of [[a, b], [b, a]]) {
    for (const p of points) for (let i = 0; i < poly.length; i++) min = Math.min(min, segmentDistance(p, poly[i], poly[(i + 1) % poly.length]));
  }
  return min;
}

const rectPolygon = ({ u0, u1, v0, v1 }) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const mm = v => (+v.toFixed(1)).toString().replace('.', ',');
export const holeLabel = (h, i) => `Hueco ${i + 1} (${SHAPE_NAMES[h.shape].toLowerCase()})`;

// Conflictos de los huecos de UNA cara. face: { w, h, keepouts: [{u0,u1,v0,v1,label,level,shapes?}] }
export function faceConflicts(face, holes, names = holes.map((h, i) => holeLabel(h, i))) {
  const out = [];
  const add = (level, i, text) => out.push({ level, id: holes[i].id, text: `${names[i]}: ${text}` });
  const polys = holes.map(h => outline(h));
  polys.forEach((poly, i) => {
    const b = bbox(poly);
    const margin = Math.min(b.u0 + face.w / 2, face.w / 2 - b.u1, b.v0 + face.h / 2, face.h / 2 - b.v1);
    if (margin < 0) add('error', i, 'se sale de la cara.');
    else if (margin < EDGE_MIN) add('error', i, `queda a ${mm(margin)} mm del borde (mínimo ${mm(EDGE_MIN)}).`);
    for (const k of face.keepouts) {
      if (k.shapes && !k.shapes.includes(holes[i].shape)) continue;
      if (overlaps(poly, rectPolygon(k))) add(k.level, i, `interfiere con ${k.label}.`);
    }
    for (let j = i + 1; j < polys.length; j++) {
      const gap = polygonGap(poly, polys[j]);
      if (gap === 0) add('error', i, `se superpone con ${names[j].toLowerCase()}.`);
      else if (gap < GAP_MIN) add('error', i, `solo ${mm(gap)} mm de material hasta ${names[j].toLowerCase()}.`);
      else if (gap < GAP_OK) add('warn', i, `pared fina de ${mm(gap)} mm junto a ${names[j].toLowerCase()}.`);
    }
  });
  return out;
}
