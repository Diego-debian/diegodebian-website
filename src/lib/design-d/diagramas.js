/*
 * Diagramas técnicos originales de la propuesta D.
 * Se calculan en proyección isométrica (30 grados) a partir de medidas en 3D,
 * y el encuadre se ajusta a la geometría. Son esquemas ilustrativos.
 *
 * Clases: top, left, right (caras) | hi (pieza destacada) | wire (arista) |
 * hidden (eje u oculta) | dim (cota) | glass (pantalla) | cond (conexión)
 */
export function renderDiagram(name, opts = {}) {
  const C = Math.cos(Math.PI / 6);
  const S = 0.5;

  function sheet() {
    const out = [];
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    const track = (p) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); return p; };
    const iso = (x, y, z) => track([(x - y) * C, (x + y) * S - (z || 0)]);
    const d = (pts, close) => 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + (close ? 'Z' : '');
    const path = (pts, cls, close) => out.push('<path class="' + cls + '" d="' + d(pts, close) + '"/>');
    const poly = (pts3, cls) => path(pts3.map((p) => iso(p[0], p[1], p[2])), cls, true);
    const line = (pts3, cls) => path(pts3.map((p) => iso(p[0], p[1], p[2])), cls || 'wire', false);

    /* Prisma a partir de un contorno plano [x, y] (sentido horario en pantalla). */
    function prism(ring, z, h, mod) {
      const m = mod ? ' ' + mod : '';
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]; const b = ring[(i + 1) % ring.length];
        const nx = b[1] - a[1]; const ny = a[0] - b[0];
        if (nx + ny > 1e-6) {
          const face = (nx > ny ? 'right' : 'left') + m + (ring.length > 8 ? ' smooth' : '');
          poly([[a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z + h], [a[0], a[1], z + h]], face);
        }
      }
      poly(ring.map((p) => [p[0], p[1], z + h]), 'top' + m);
    }
    const rect = (x, y, w, dp) => [[x, y], [x + w, y], [x + w, y + dp], [x, y + dp]];
    const round = (x, y, w, dp, r) => {
      const pts = [];
      [[x + w - r, y + r, -90], [x + w - r, y + dp - r, 0], [x + r, y + dp - r, 90], [x + r, y + r, 180]].forEach((c) => {
        for (let i = 0; i <= 6; i++) { const a = (c[2] + i * 15) * Math.PI / 180; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
      });
      return pts;
    };
    const circle = (cx, cy, r, n) => { const k = n || 40; return Array.from({ length: k }, (_, i) => { const a = i * 2 * Math.PI / k; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); };
    const flat = (ring, z, cls) => poly(ring.map((p) => [p[0], p[1], z]), cls);
    const box = (x, y, z, w, dp, h, mod) => prism(rect(x, y, w, dp), z, h, mod);
    /* Cota paralela a un eje, con marcas en los extremos. */
    function dim(a, b, off) {
      const a2 = [a[0] + off[0], a[1] + off[1], a[2] + off[2]]; const b2 = [b[0] + off[0], b[1] + off[1], b[2] + off[2]];
      line([a, a2], 'dim'); line([b, b2], 'dim'); line([a2, b2], 'dim');
      [a2, b2].forEach((p) => { const q = iso(p[0], p[1], p[2]); out.push('<circle class="dimdot" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="2.2"/>'); });
    }
    const group = (attrs, fn) => { out.push('<g ' + attrs + '>'); fn(); out.push('</g>'); };
    const raw = (markup, pts) => { (pts || []).forEach(track); out.push(markup); };
    function svg(label, cls) {
      const pad = 8;
      const vb = [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2].map((n) => n.toFixed(1)).join(' ');
      const a11y = label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true" focusable="false"';
      return '<svg class="dg ' + (cls || '') + '" viewBox="' + vb + '" ' + a11y + '>' + out.join('') + '</svg>';
    }
    return { iso, path, poly, line, prism, rect, round, circle, flat, box, dim, group, raw, svg };
  }

  const draw = {
    /* Teléfono en despiece: tapa, placa, batería y pantalla. */
    telefono(s, o) {
      const layer = (key, z, fn) => s.group('class="layer' + (o.on === key ? ' on' : '') + '" data-layer="' + key + '" role="button" tabindex="0" aria-pressed="' + String(o.on === key) + '" aria-label="Seleccionar capa ' + key + '"', () => fn(z));
      [[6, 6], [80, 6], [80, 156], [6, 156]].forEach((p) => s.line([[p[0], p[1], 0], [p[0], p[1], 150]], 'hidden'));
      layer('tapa', 0, (z) => { s.prism(s.round(0, 0, 86, 164, 14), z, 7); s.flat(s.round(10, 10, 30, 30, 8), z + 7, 'wire'); s.flat(s.circle(19, 19, 5, 20), z + 7, 'glass'); s.flat(s.circle(31, 31, 5, 20), z + 7, 'glass'); });
      layer('placa', 48, (z) => { s.prism([[6, 8], [80, 8], [80, 60], [34, 60], [34, 156], [6, 156]], z, 4, 'board'); s.box(14, 18, z + 4, 24, 24, 5); s.box(46, 18, z + 4, 24, 14, 4); s.box(46, 40, z + 4, 14, 10, 3); s.box(12, 72, z + 4, 14, 26, 4); s.box(12, 112, z + 4, 14, 14, 3); s.line([[26, 98, z + 4], [26, 140, z + 4], [14, 140, z + 4]], 'cond'); });
      layer('bateria', 80, (z) => { s.prism(s.round(36, 62, 44, 92, 5), z, 10); s.line([[44, 74, z + 10], [72, 74, z + 10]]); s.line([[58, 62, z + 5], [58, 52, z + 5], [48, 52, z + 5]], 'cond'); });
      layer('pantalla', 140, (z) => { s.prism(s.round(0, 0, 86, 164, 14), z, 5); s.flat(s.round(6, 8, 74, 148, 9), z + 5, 'glass'); s.line([[30, 14, z + 5], [56, 14, z + 5]]); });
      s.dim([86, 0, 0], [86, 164, 0], [20, 0, 0]);
    },
    /* Escuadra impresa por capas sobre la cama, con la boquilla encima. */
    pieza(s) {
      s.box(-22, -22, -8, 156, 116, 8);
      for (let i = 1; i < 6; i++) { s.line([[-22 + i * 26, -22, 0], [-22 + i * 26, 94, 0]], 'grid'); }
      for (let j = 1; j < 4; j++) { s.line([[-22, -22 + j * 29, 0], [134, -22 + j * 29, 0]], 'grid'); }
      s.box(0, 0, 0, 22, 70, 62);
      for (let z = 8; z < 62; z += 8) s.line([[22, 0, z], [22, 70, z], [0, 70, z]], 'layers');
      s.box(22, 0, 0, 82, 70, 18);
      [6, 12].forEach((z) => s.line([[104, 0, z], [104, 70, z], [22, 70, z]], 'layers'));
      s.flat(s.circle(72, 35, 15), 18, 'glass');
      s.prism(s.circle(11, 40, 4, 16), 74, 12, 'hi');
      s.box(-1, 28, 86, 24, 24, 22);
      s.line([[11, 40, 62], [11, 40, 74]], 'cond');
      s.dim([104, 0, 0], [104, 70, 0], [46, 0, 0]);
      s.dim([0, 70, 0], [104, 70, 0], [0, 40, 0]);
    },
    /* Tres bloques de un sistema conectados: interfaz, servicio y datos. */
    sistema(s) {
      s.line([[-77, -18, 4], [-50, -18, 4], [-50, 0, 4], [-24, 0, 4]], 'cond');
      s.line([[24, 4, 4], [52, 4, 4], [52, 16, 4], [80, 16, 4]], 'cond');
      s.box(-133, -48, 0, 56, 60, 10);
      [-34, -18, -2].forEach((y) => s.line([[-123, y, 10], [-87, y, 10]]));
      s.box(-24, -24, 0, 48, 48, 40, 'hi');
      s.flat(s.rect(-14, -14, 28, 28), 40, 'wire');
      [0, 18, 36].forEach((z) => { s.prism(s.circle(108, 16, 28), z, 13); });
      s.flat(s.circle(108, 16, 14), 49, 'wire');
      s.dim([-133, 12, 0], [-77, 12, 0], [0, 20, 0]);
    },
    /* Plano inclinado con fuerzas: la clase de física. */
    plano(s) {
      const A = [0, 150]; const B = [230, 150]; const T = [230, 30];
      const t = Math.atan2(120, 230);
      const u = [Math.cos(t), -Math.sin(t)]; const n = [-Math.sin(t), -Math.cos(t)];
      const at = (p, a, b) => [p[0] + u[0] * a + n[0] * b, p[1] + u[1] * a + n[1] * b];
      const foot = [A[0] + u[0] * 138, A[1] + u[1] * 138];
      const block = [at(foot, -28, 0), at(foot, 28, 0), at(foot, 28, 38), at(foot, -28, 38)];
      const c = at(foot, 0, 19);
      const arrow = (from, to, cls) => {
        const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
        const h = [[to[0] - 9 * Math.cos(a - 0.42), to[1] - 9 * Math.sin(a - 0.42)], to, [to[0] - 9 * Math.cos(a + 0.42), to[1] - 9 * Math.sin(a + 0.42)]];
        s.raw(''); s.path([from, to], cls, false); s.path(h, cls, false);
      };
      [A, B, T, [0, 0], [240, 190]].forEach((p) => s.raw('', [p]));
      for (let x = 0; x <= 240; x += 30) s.path([[x, 0], [x, 190]], 'grid', false);
      for (let y = 10; y <= 190; y += 30) s.path([[0, y], [240, y]], 'grid', false);
      s.path([A, B, T], 'left', true);
      s.path(block, 'top hi', true);
      arrow(c, [c[0], c[1] + 72], 'vec');
      arrow(c, [c[0] + n[0] * 66, c[1] + n[1] * 66], 'vec2');
      arrow(c, [c[0] + u[0] * 70, c[1] + u[1] * 70], 'vec2');
      s.raw('<path class="dim" d="M52 150A52 52 0 0 0 ' + (52 * Math.cos(t)).toFixed(1) + ' ' + (150 - 52 * Math.sin(t)).toFixed(1) + '"/><circle class="dimdot" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="3.5"/><text x="62" y="143">θ</text><text x="' + (c[0] + 8).toFixed(1) + '" y="' + (c[1] + 72).toFixed(1) + '">mg</text><text x="' + (c[0] + n[0] * 72 - 14).toFixed(1) + '" y="' + (c[1] + n[1] * 72).toFixed(1) + '">N</text>');
    },
    carcasa(s) {
      s.prism(s.round(0, 0, 84, 164, 18), 0, 12, 'piece');
      s.flat(s.round(5, 5, 74, 154, 14), 12, 'wire');
      s.prism(s.round(12, 12, 40, 42, 11), 12, 4, 'hi');
      s.flat(s.circle(24, 24, 7, 24), 16, 'glass'); s.flat(s.circle(40, 40, 7, 24), 16, 'glass');
      s.box(84, 48, 2, 3, 26, 7, 'piece');
      s.dim([84, 0, 0], [84, 164, 0], [24, 0, 0]); s.dim([0, 164, 0], [84, 164, 0], [0, 22, 0]);
    },
    /* Teléfono y, encima, la lámina de vidrio que lo protege. */
    protector(s) {
      s.prism(s.round(0, 0, 84, 164, 16), 0, 10);
      s.flat(s.round(6, 8, 72, 148, 10), 10, 'glass');
      s.line([[30, 14, 10], [54, 14, 10]]);
      [[3, 14], [81, 14], [81, 150], [3, 150]].forEach((p) => s.line([[p[0], p[1], 10], [p[0], p[1], 56]], 'hidden'));
      s.prism(s.round(3, 3, 78, 158, 13), 56, 3, 'piece');
    },
    /* Base con labio y un teléfono delgado apoyado. */
    soporte(s) {
      s.box(0, 0, 0, 96, 92, 12, 'piece');
      s.box(30, 14, 12, 36, 16, 46, 'piece');
      const f = (x, t) => [x, 62 - 38 * t, 12 + 126 * t];
      const b = (x, t) => [x, 53 - 38 * t, 12 + 126 * t];
      s.poly([f(18, 0), f(78, 0), f(78, 1), f(18, 1)], 'left');
      s.poly([b(78, 0), f(78, 0), f(78, 1), b(78, 1)], 'right');
      s.poly([b(18, 1), b(78, 1), f(78, 1), f(18, 1)], 'top');
      s.poly([f(22, 0.07), f(74, 0.07), f(74, 0.94), f(22, 0.94)], 'glass');
      s.box(14, 66, 12, 68, 10, 14, 'piece');
      s.dim([96, 0, 0], [96, 92, 0], [22, 0, 0]); s.dim([0, 92, 0], [96, 92, 0], [0, 22, 0]);
    },
    repuesto(s) {
      s.prism(s.circle(0, 0, 58), 0, 14, 'piece');
      s.prism(s.circle(0, 0, 40), 14, 34, 'piece');
      for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9; if (Math.cos(a) + Math.sin(a) > -0.3) s.line([[40 * Math.cos(a), 40 * Math.sin(a), 14], [40 * Math.cos(a), 40 * Math.sin(a), 48]], 'layers'); }
      const bore = s.circle(0, 0, 18, 40).map((p) => [Math.min(p[0], 11), p[1]]);
      s.flat(bore, 48, 'glass');
      s.line([[0, 0, -26], [0, 0, 86]], 'hidden');
      s.flat(s.circle(0, 0, 27), 48, 'accentline');
      s.dim([-58, 58, 0], [58, 58, 0], [0, 20, 0]);
    },
    caja(s) {
      s.box(0, 0, 0, 128, 82, 36, 'piece');
      s.flat(s.rect(7, 7, 114, 68), 36, 'glass');
      s.box(20, 20, 36, 66, 42, 4, 'board'); s.box(30, 28, 40, 24, 22, 5);
      s.poly([[128, 28, 10], [128, 54, 10], [128, 54, 24], [128, 28, 24]], 'glass');
      [[8, 8], [120, 8], [120, 74], [8, 74]].forEach((p) => s.line([[p[0], p[1], 36], [p[0], p[1], 78]], 'hidden'));
      s.box(0, 0, 78, 128, 82, 9, 'piece');
      s.flat(s.rect(26, 20, 62, 36), 87, 'glass');
      s.dim([128, 0, 0], [128, 82, 0], [24, 0, 0]); s.dim([0, 82, 0], [128, 82, 0], [0, 22, 0]);
    },
    llavero(s) {
      s.flat(s.circle(-6, 30, 24), 4, 'ring');
      s.prism([[14, 0], [128, 0], [140, 12], [140, 48], [128, 60], [14, 60], [0, 46], [0, 14]], 0, 10, 'piece');
      s.flat(s.circle(14, 30, 7, 24), 10, 'glass');
      s.box(34, 18, 10, 16, 24, 7, 'hi'); s.box(58, 18, 10, 30, 8, 7, 'hi'); s.box(58, 34, 10, 30, 8, 7, 'hi'); s.box(96, 18, 10, 30, 24, 7, 'hi');
      s.dim([0, 60, 0], [140, 60, 0], [0, 24, 0]);
    },
    resina(s) {
      const hex = (r) => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + Math.PI / 6; return [r * Math.cos(a), r * Math.sin(a)]; });
      s.prism(hex(72), 0, 18, 'piece');
      s.flat(hex(58), 18, 'glass');
      s.flat(hex(34), 18, 'accentline'); s.flat(hex(16), 18, 'wire');
      s.line([[0, 0, -20], [0, 0, 60]], 'hidden');
      s.dim([-62, 72, 0], [62, 72, 0], [0, 18, 0]);
    }
  };

  const o = opts || {};
  const s = sheet();
  draw[name](s, o);
  return s.svg(o.label, 'dg-' + name + (o.cls ? ' ' + o.cls : ''));
}

