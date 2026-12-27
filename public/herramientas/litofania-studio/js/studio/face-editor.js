// Plano de una cara en milímetros: mover y redimensionar huecos con ratón, dedo o teclado.
// El giro del visor 3D vive en otra vista, así que girar nunca mueve un hueco.
import { outline, holeSize, bbox, resizeHole, holeLabel } from '../geometry/holes.js';
import { fmt } from './fields.js';

const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text !== undefined) n.textContent = text;
  return n;
};

export function createFaceEditor({ svg, getFace, getHoles, getSelected, select, change, commit }) {
  let drag = null, scale = 4, preview = null;

  // Coordenadas del puntero en mm de cara (v hacia arriba)
  const at = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, -p.y];
  };

  function render(conflictIds = preview) {
    preview = conflictIds;
    const face = getFace();
    const area = svg.getBoundingClientRect();
    if (!face || svg.hasAttribute('hidden') || !area.width || !area.height) return;
    const margin = Math.max(face.w, face.h) * 0.09 + 3;
    const vw = face.w + 2 * margin, vh = face.h + 2 * margin;
    svg.setAttribute('viewBox', `${-vw / 2} ${-vh / 2} ${vw} ${vh}`);
    scale = Math.min(area.width / vw, area.height / vh);
    const px = v => v / scale; // tamaño constante en pantalla
    const font = px(12);
    svg.replaceChildren();
    svg.append(node('rect', { x: -face.w / 2, y: -face.h / 2, width: face.w, height: face.h, fill: '#26323f', stroke: '#F5F4EF', 'stroke-width': px(1.5), 'data-face': '1' }));
    for (const k of face.keepouts) {
      if (k.shapes && getSelected() && !k.shapes.includes(getSelected().shape)) continue;
      const u0 = Math.max(k.u0, -face.w / 2), u1 = Math.min(k.u1, face.w / 2), v0 = Math.max(k.v0, -face.h / 2), v1 = Math.min(k.v1, face.h / 2);
      if (u1 <= u0 || v1 <= v0) continue;
      const rect = node('rect', { x: u0, y: -v1, width: u1 - u0, height: v1 - v0, fill: k.level === 'error' ? 'rgba(233,0,69,.16)' : 'rgba(160,32,192,.18)', 'pointer-events': 'none' });
      rect.append(node('title', {}, `Zona reservada: ${k.label}`));
      svg.append(rect);
    }
    svg.append(node('text', { x: -face.w / 2, y: face.h / 2 + font * 1.3, 'font-size': font }, `${fmt(face.w)} mm`));
    svg.append(node('text', { x: -face.w / 2 - font * 0.5, y: face.h / 2, 'font-size': font, transform: `rotate(-90 ${-face.w / 2 - font * 0.5} ${face.h / 2})` }, `${fmt(face.h)} mm`));

    const selected = getSelected();
    getHoles().forEach((h, i) => {
      const points = outline(h).map(([u, v]) => `${u},${-v}`).join(' ');
      const bad = conflictIds?.has(h.id);
      const poly = node('polygon', {
        points, fill: '#0b1117', 'data-hole': h.id, stroke: bad ? '#E90045' : h.id === selected?.id ? '#00C8E0' : '#F5F4EF',
        'stroke-width': px(h.id === selected?.id ? 3 : 1.5), 'data-move': '1'
      });
      poly.append(node('title', {}, holeLabel(h, i)));
      svg.append(poly, node('text', { x: h.x, y: -h.y + font * 0.35, 'font-size': font, 'text-anchor': 'middle', 'pointer-events': 'none' }, String(i + 1)));
    });
    if (!selected) return;

    const b = bbox(outline(selected)), [w, v] = holeSize(selected);
    const guide = (x1, y1, x2, y2) => svg.append(node('line', { x1, y1, x2, y2, stroke: '#00C8E0', 'stroke-width': px(1), 'stroke-dasharray': `${px(4)} ${px(3)}`, 'pointer-events': 'none' }));
    guide(-face.w / 2, -selected.y, selected.x, -selected.y);
    guide(selected.x, face.h / 2, selected.x, -selected.y);
    const label = (x, y, text, anchor = 'middle') => svg.append(node('text', { x, y, 'font-size': font, 'text-anchor': anchor, 'pointer-events': 'none' }, text));
    label((-face.w / 2 + b.u0) / 2, -selected.y - px(4), fmt(selected.x + face.w / 2));
    label(selected.x + px(6), (face.h / 2 - b.v0) / 2, fmt(selected.y + face.h / 2), 'start');
    label(selected.x, -b.v1 - px(8), selected.shape === 'circle' ? `Ø ${fmt(selected.d)}` : `${fmt(w)} × ${fmt(v)}`);
    // Tirador de tamaño: objetivo táctil de 44 px
    svg.append(node('circle', { cx: b.u1 + px(10), cy: -b.v0 + px(10), r: px(8), fill: '#00C8E0', 'pointer-events': 'none' }));
    svg.append(node('circle', { cx: b.u1 + px(10), cy: -b.v0 + px(10), r: px(22), fill: 'transparent', 'data-handle': '1' }));
  }

  svg.addEventListener('pointerdown', e => {
    const target = e.target;
    const [u, v] = at(e);
    if (target.dataset.handle) {
      drag = { mode: 'size', start: getSelected(), u, v };
    } else if (target.dataset.hole) {
      select(target.dataset.hole);
      drag = { mode: 'move', start: getSelected(), u, v, sx: e.clientX, sy: e.clientY, moved: false };
    } else {
      select(null);
      render();
      return;
    }
    svg.setPointerCapture(e.pointerId);
    svg.focus({ preventScroll: true });
    render();
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const [u, v] = at(e), h = drag.start;
    if (drag.mode === 'move') {
      // Umbral: un toque para seleccionar no desplaza el hueco
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      change(resizeHole(h, { x: Math.round((h.x + u - drag.u) * 2) / 2, y: Math.round((h.y + v - drag.v) * 2) / 2 }));
    } else {
      drag.moved = true;
      const t = (h.rot || 0) * Math.PI / 180, du = u - drag.u, dv = v - drag.v;
      const along = du * Math.cos(t) + dv * Math.sin(t), across = -du * Math.sin(t) + dv * Math.cos(t);
      const snap = x => Math.round(x * 2) / 2;
      const [w0, v0] = holeSize(h);
      change(resizeHole(h, h.shape === 'circle' ? { d: snap(h.d + 2 * Math.max(du, -dv)) } : { w: snap(w0 + 2 * along), h: snap(v0 - 2 * across) }));
    }
  });
  const end = () => { if (drag?.moved) commit(); drag = null; };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', e => {
    const h = getSelected(), dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!h || !dir) return;
    e.preventDefault();
    const step = e.shiftKey ? 5 : 0.5;
    change(resizeHole(h, { x: h.x + dir[0] * step, y: h.y + dir[1] * step }));
    commit();
  });
  new ResizeObserver(() => render()).observe(svg);
  return { render };
}
