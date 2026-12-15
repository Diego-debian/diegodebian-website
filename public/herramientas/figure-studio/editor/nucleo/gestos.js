/* InteractionCore: convierte punteros (ratón, dedo, lápiz) en trazos, clics y movimientos de vista. Sin DOM.
 * Eventos de entrada: { id, x, y, button, pan } en coordenadas de pantalla; quien llama las pasa a imagen.
 *  - un puntero traza; sin arrastre apreciable es un clic (tap)
 *  - un segundo dedo CANCELA el trazo y pasa a zoom/desplazamiento; no se vuelve a trazar hasta levantar todos
 *  - pointercancel o abort() descartan el trazo
 *  - botón central/derecho (o pan: true) desplaza */
(function (root) {
  'use strict';
  function create(on, { tap = 6, step = 2.5 } = {}) {
    const live = new Map();
    let mode = null, pts = null, start = null, moved = 0, prev = null, owner = null;
    const pair = () => {
      const [a, b] = [...live.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const dropStroke = () => { if (mode === 'stroke') { pts = null; on.cancel(); } };
    const end = id => { live.delete(id); if (!live.size) { mode = null; pts = null; prev = null; owner = null; } };
    return {
      down(e) {
        live.set(e.id, { x: e.x, y: e.y });
        if (live.size === 2 && (mode === 'stroke' || mode === 'blocked')) {
          dropStroke(); mode = 'pinch'; prev = pair(); return;
        }
        if (live.size > 1) return;
        owner = e.id;
        if (e.pan || e.button === 1 || e.button === 2) { mode = 'pan'; prev = { x: e.x, y: e.y }; return; }
        if (e.button > 0) { mode = 'blocked'; return; }
        mode = 'stroke'; start = [e.x, e.y]; pts = [start]; moved = 0;
        on.strokeStart(start);
      },
      move(e) {
        if (!live.has(e.id)) return;
        live.set(e.id, { x: e.x, y: e.y });
        if (mode === 'pinch') {
          if (live.size < 2) return;
          const now = pair();
          on.view({ scale: prev.d ? now.d / prev.d : 1, cx: now.x, cy: now.y, dx: now.x - prev.x, dy: now.y - prev.y });
          prev = now;
        } else if (e.id !== owner) return;
        else if (mode === 'pan') {
          on.view({ scale: 1, cx: e.x, cy: e.y, dx: e.x - prev.x, dy: e.y - prev.y });
          prev = { x: e.x, y: e.y };
        } else if (mode === 'stroke') {
          const last = pts[pts.length - 1];
          if (Math.hypot(e.x - last[0], e.y - last[1]) < step) return;
          pts.push([e.x, e.y]); moved = Math.max(moved, Math.hypot(e.x - start[0], e.y - start[1]));
          on.strokeMove(pts);
        }
      },
      up(e) {
        if (!live.has(e.id)) return;
        if (mode === 'stroke' && e.id === owner) {
          const done = pts; pts = null; mode = 'blocked';
          if (moved < tap || done.length < 4) on.tap(start, e); else on.strokeEnd(done);
        } else if (mode === 'pinch') mode = 'blocked';
        end(e.id);
      },
      cancel(e) { if (!live.has(e.id)) return; if (e.id === owner) { dropStroke(); mode = 'blocked'; } end(e.id); },
      abort() { dropStroke(); if (live.size) mode = 'blocked'; }
    };
  }
  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Gestures = api;
})(typeof window !== 'undefined' ? window : globalThis);
