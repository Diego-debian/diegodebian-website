/* PrintFace 01: figura plana de una sola pieza, cara multicolor boca abajo.
 * Funciona en Node y en navegador. El motor geométrico se extrae de ../../index.html (solo lectura). */
(function (root) {
  'use strict';

  const P = { W: 40, H: 30, total: 3.0, face: 0.4, layer1: 0.2, layer: 0.1, bedX: 110, bedY: 110, bed: 220 };
  const MATS = [
    { id: 'black',  name: 'Negro',    hex: '#000000', file: '01_Negro_base_y_fondo.stl' },
    { id: 'white',  name: 'Blanco',   hex: '#FFFFFF', file: '02_Blanco.stl' },
    { id: 'yellow', name: 'Amarillo', hex: '#FFD700', file: '03_Amarillo.stl' },
    { id: 'red',    name: 'Rojo',     hex: '#E60000', file: '04_Rojo.stl' }
  ];

  // ---------------------------------------------------------------- motor reutilizado
  const REUSED = ['cleanClipPath', 'shapeHasPinchedVertex', 'ensureClipWinding', 'sanitizeShapes', 'clipBool',
    'clipOffset', 'polyTreeToShapes', 'triangulateClean2D', 'pushCleanCap', 'extractTriBoundaryEdges',
    'pushClipWall', 'buildExtrudedGeometry', 'isThroughHoleContour', 'buildBaseWithCavities', 'validateGeometry',
    'parseBinarySTLToGeometry', 'buildBinarySTLFromEntries', 'buildIndexedMeshFromEntries'];

  function loadEngine(html, ClipperLib) {
    const src = html.replace(/\r\n/g, '\n');
    const cut = (start, end) => {
      const i = src.indexOf(start);
      if (i < 0) throw new Error('No encontrado en index.html: ' + start);
      const j = src.indexOf(end, i);
      return src.slice(i, j + end.length);
    };
    const parts = [cut('const Earcut = (function', '\n  })();'), cut('const CLIPPER_SCALE', '\n')];
    for (const c of ['toClip', 'fromClip', 'areaMm2', 'roundZ']) parts.push(cut(`  const ${c} = `, '\n'));
    for (const f of REUSED) parts.push(cut(`\n  function ${f}(`, '\n  }\n'));
    // Sustituto mínimo de THREE: el motor solo necesita guardar posiciones.
    const attr = a => ({ array: a, count: a.length / 3 });
    const THREE = {
      BufferGeometry: function () {
        this.attributes = {};
        this.setAttribute = (n, v) => { this.attributes[n] = v; };
        this.computeVertexNormals = this.computeBoundingBox = () => {};
      },
      Float32BufferAttribute: function (a) { return attr(Float32Array.from(a)); },
      BufferAttribute: function (a) { return attr(a); }
    };
    const names = REUSED.concat(['toClip', 'areaMm2', 'roundZ', 'CLIPPER_SCALE']);
    return new Function('ClipperLib', 'THREE', parts.join('\n') + `\nreturn {${names.join(',')},THREE};`)(ClipperLib, THREE);
  }

  // ---------------------------------------------------------------- diseño (vista de cara, mm, origen al centro)
  const move = (loop, x, y) => loop.map(p => [p[0] + x, p[1] + y]);
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const circle = (cx, cy, r, n = 64) => Array.from({ length: n }, (_, i) => {
    const a = i / n * 2 * Math.PI; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

  function glyph(ch, w, h, s) {
    if (ch === 'I') return { outer: rect(0, 0, w, h), holes: [] };
    if (ch === 'A') {
      const t = 0.15 * w, d = s, c0 = 0.2 * h, c1 = c0 + 0.85 * s, fw = 0.07 * w;
      const ix = y => (w / 2 - t) * y / h + d;
      const yTop = (w / 2 - fw / 2 - d) * h / (w / 2 - t);
      return {
        outer: [[0, 0], [d, 0], [ix(c0), c0], [w - ix(c0), c0], [w - d, 0], [w, 0], [w / 2 + t, h], [w / 2 - t, h]],
        holes: [[[ix(c1), c1], [w - ix(c1), c1], [w - ix(yTop), yTop], [ix(yTop), yTop]]]
      };
    }
    if (ch === 'R') {
      const y0 = 0.42 * h + 0.8 * s, y1 = h - 0.85 * s;
      return {
        outer: [[0, 0], [s, 0], [s, 0.42 * h], [0.45 * w, 0.42 * h], [w - 1.2 * s, 0], [w, 0], [0.72 * w, 0.45 * h],
          [0.9 * w, 0.52 * h], [w, 0.65 * h], [w, 0.85 * h], [0.82 * w, h], [0, h]],
        holes: [[[s, y0], [w - s - 0.3, y0], [w - s, y0 + 0.3], [w - s, y1 - 0.3], [w - s - 0.3, y1], [s, y1]]]
      };
    }
    if (ch === 'B') {
      return {
        outer: [[0, 0], [0.82 * w, 0], [w, 0.15 * h], [w, 0.4 * h], [0.86 * w, 0.52 * h], [0.96 * w, 0.63 * h],
          [0.96 * w, 0.86 * h], [0.78 * w, h], [0, h]],
        holes: [rect(s, 0.85 * s, w - s, 0.5 * h - 0.4 * s), rect(s, 0.5 * h + 0.4 * s, w - s, h - 0.85 * s)]
      };
    }
    throw new Error('Glifo no definido: ' + ch);
  }

  function design() {
    const r = 3, W = P.W / 2, H = P.H / 2;
    const corner = (cx, cy, a0) => Array.from({ length: 13 }, (_, i) => {
      const a = (a0 + i * 7.5) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
    const outline = [].concat(corner(W - r, -H + r, -90), corner(W - r, H - r, 0), corner(-W + r, H - r, 90), corner(-W + r, -H + r, 180));
    const hole = circle(-15.5, 10.5, 2);

    const white = [];
    const add = (ch, w, h, s, x, y) => {
      const g = glyph(ch, w, h, s);
      white.push({ ch, outer: move(g.outer, x, y), holes: g.holes.map(l => move(l, x, y)) });
    };
    add('A', 9, 12, 2.0, -11, 0);
    add('R', 8, 12, 2.0, -0.5, 0);
    let x = -14.2;
    for (const ch of 'ARRIBA') { const w = ch === 'I' ? 1.4 : 4.4; add(ch, w, 6, 1.1, x, -12.4); x += w + 1; }

    const star = Array.from({ length: 10 }, (_, i) => {
      const a = Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? 2.5 : 5.2;
      return [13.8 + R * Math.cos(a), 6 + R * Math.sin(a)];
    });
    const disc = circle(13.8, 6, 1.35, 40);
    // Flecha roja apuntando a la DERECHA (testigo de orientación)
    const arrow = [[-16, -4], [10, -4], [10, -5.2], [16, -3.2], [10, -1.2], [10, -2.4], [-16, -2.4]];
    return { outline, hole, white, star, disc, arrow };
  }

  // Cara -> cama: se refleja X para que al voltear la pieza el texto se lea correctamente.
  const toBed = loop => loop.map(([x, y]) => [P.bedX - x, P.bedY + y]);

  function regions(E, ClipperLib) {
    const d = design(), T = ClipperLib.ClipType, EO = ClipperLib.PolyFillType.pftEvenOdd;
    const C = loop => E.toClip(toBed(loop));
    const shapes = (subj, clip, type, fill) => E.polyTreeToShapes(E.clipBool(subj, clip, type, fill), true);
    const flat = ss => ss.flatMap(s => [s.outer, ...s.holes]);

    const sil = shapes([C(d.outline), C(d.hole)], [], T.ctUnion, EO);
    const white = d.white.flatMap(g => shapes([C(g.outer), ...g.holes.map(C)], [], T.ctUnion, EO));
    const yellow = shapes([C(d.star)].map(p => E.ensureClipWinding(p, true)),
      [E.ensureClipWinding(C(d.disc), true)], T.ctDifference);
    const red = [
      ...shapes([E.ensureClipWinding(C(d.disc), true)], [], T.ctUnion),
      ...shapes([E.ensureClipWinding(C(d.arrow), true)], [], T.ctUnion)
    ];
    const cavities = shapes(flat([...white, ...yellow, ...red]), [], T.ctUnion);
    const black = shapes(flat(sil), flat(cavities), T.ctDifference);
    return { sil, black, white, yellow, red, cavities, paths: flat };
  }

  // El constructor de la base del modo Puzzle abre cavidades hacia arriba; aquí se voltea en Z
  // (cavidades hacia la cama) e invierte el orden de vértices para mantener las normales hacia fuera.
  function flipZ(E, geo) {
    const a = geo.attributes.position.array, out = new Float32Array(a.length);
    for (let t = 0; t < a.length; t += 9) {
      [0, 6, 3].forEach((src, k) => {
        out[t + k * 3] = a[t + src];
        out[t + k * 3 + 1] = a[t + src + 1];
        out[t + k * 3 + 2] = E.roundZ(P.total - a[t + src + 2]);
      });
    }
    const g = new E.THREE.BufferGeometry();
    g.setAttribute('position', new E.THREE.BufferAttribute(out, 3));
    return g;
  }

  // Cierra uniones en T: con bordes colineales (p. ej. letras sobre la misma línea base) la tapa puede
  // tener una arista larga donde las paredes tienen varias cortas. Se divide ese triángulo en los
  // vértices intermedios. No mueve ni crea puntos.
  function healTJunctions(E, geo) {
    const a = geo.attributes.position.array;
    const key = p => p.map(v => Math.round(v * 1000)).join(',');
    let list = [];
    for (let t = 0; t < a.length; t += 9) list.push([0, 3, 6].map(k => [a[t + k], a[t + k + 1], a[t + k + 2]]));
    for (let pass = 0; pass < 32; pass++) {
      const dir = new Set();
      for (const t of list) for (let e = 0; e < 3; e++) dir.add(key(t[e]) + '>' + key(t[(e + 1) % 3]));
      const open = (p, q) => !dir.has(key(q) + '>' + key(p));
      const loose = new Map();
      for (const t of list) for (let e = 0; e < 3; e++) {
        const p = t[e], q = t[(e + 1) % 3];
        if (open(p, q)) { loose.set(key(p), p); loose.set(key(q), q); }
      }
      if (!loose.size) break;
      let changed = false;
      const next = [];
      for (const t of list) {
        let split = null;
        for (let e = 0; e < 3 && !split; e++) {
          const p = t[e], q = t[(e + 1) % 3], o = t[(e + 2) % 3];
          if (!open(p, q)) continue;
          const d = q.map((v, i) => v - p[i]), len2 = d.reduce((s, v) => s + v * v, 0);
          const mid = [];
          for (const m of loose.values()) {
            const r = m.map((v, i) => v - p[i]), u = r.reduce((s, v, i) => s + v * d[i], 0) / len2;
            const off = Math.hypot(...r.map((v, i) => v - u * d[i]));
            if (u > 1e-6 && u < 1 - 1e-6 && off < 5e-4) mid.push([u, m]);
          }
          if (mid.length) {
            const chain = [p, ...mid.sort((x, y) => x[0] - y[0]).map(x => x[1]), q];
            split = chain.slice(1).map((v, i) => [chain[i], v, o]);
          }
        }
        if (split) { next.push(...split); changed = true; } else next.push(t);
      }
      list = next;
      if (!changed) break;
    }
    const g = new E.THREE.BufferGeometry();
    g.setAttribute('position', new E.THREE.BufferAttribute(Float32Array.from(list.flat(2)), 3));
    return g;
  }

  function buildMeshes(E, ClipperLib) {
    const R = regions(E, ClipperLib);
    const geos = {
      black: healTJunctions(E, flipZ(E, E.buildBaseWithCavities(R.sil, R.paths(R.cavities), P.total, P.face)))
    };
    for (const id of ['white', 'yellow', 'red']) geos[id] = healTJunctions(E, E.buildExtrudedGeometry(R[id], 0, P.face));
    return { R, geos };
  }

  // ---------------------------------------------------------------- 3MF (core spec: 1 objeto, N componentes con IDs dinámicos únicos)
  function model3MF(E, geos) {
    // Estas comprobaciones deben estar dentro de model3MF: pf2.js extrae y compila
    // esta función para el exportador worker, sin incluir declaraciones externas.
    const xmlAttr = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[c]);
    function checkedMaterials() {
      const ids = new Set(), files = new Set();
      if (!Array.isArray(MATS) || MATS.length < 1 || MATS.length > 12) throw new Error('La lista de materiales no es válida.');
      for (const m of MATS) {
        if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(m.id) ||
            typeof m.name !== 'string' || !m.name.trim() || m.name.length > 80 || /[\u0000-\u001f\u007f]/.test(m.name) ||
            typeof m.hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(m.hex) ||
            typeof m.file !== 'string' || !/^[A-Za-z0-9_. -]{1,120}\.stl$/i.test(m.file) || m.file.includes('..')) {
          throw new Error('Un material tiene un color, nombre o identificador no válido. No se generó el 3MF.');
        }
        if (ids.has(m.id) || files.has(m.file)) throw new Error('Hay materiales repetidos; no se generó el 3MF.');
        ids.add(m.id); files.add(m.file);
      }
      return MATS;
    }
    const mats = checkedMaterials();
    const meshes = mats.map(m => {
      const mesh = E.buildIndexedMeshFromEntries([{ geo: geos[m.id] }]);
      if (!mesh.ok) throw new Error(`${m.name}: ${mesh.reason}`);
      return mesh;
    });
    const matId = 1;
    const meshIds = meshes.map((_, i) => i + 2);
    const rootId = meshes.length + 2;
    const allIds = [matId, ...meshIds, rootId];
    if (new Set(allIds).size !== allIds.length || meshIds.includes(rootId)) {
      throw new Error('Error interno de exportación 3MF: identificadores duplicados o referencia circular.');
    }
    const objs = meshes.map((mesh, i) =>
      `    <object id="${meshIds[i]}" name="${xmlAttr(mats[i].file.replace(/\.stl$/i, ''))}" type="model" pid="${matId}" pindex="${i}">\n      <mesh>\n        <vertices>\n` +
      mesh.verts.map(v => `          <vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}"/>`).join('\n') +
      `\n        </vertices>\n        <triangles>\n` +
      mesh.tris.map(t => `          <triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('\n') +
      `\n        </triangles>\n      </mesh>\n    </object>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="es-ES" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
    <basematerials id="${matId}">
${mats.map(m => `      <base name="${xmlAttr(m.name)}" displaycolor="${m.hex.toUpperCase()}FF"/>`).join('\n')}
    </basematerials>
${objs}
    <object id="${rootId}" name="PrintFace_01" type="model">
      <components>
${meshIds.map(id => `        <component objectid="${id}"/>`).join('\n')}
      </components>
    </object>
  </resources>
  <build>
    <item objectid="${rootId}"/>
  </build>
</model>
`;
  }

  async function exportAll(E, JSZip, geos, type) {
    const stls = MATS.map(m => ({ name: m.file, data: new Uint8Array(E.buildBinarySTLFromEntries([{ geo: geos[m.id] }])) }));
    const mf = new JSZip();
    mf.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`);
    mf.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`);
    mf.file('3D/3dmodel.model', model3MF(E, geos));
    const zip = new JSZip();
    for (const s of stls) zip.file(s.name, s.data);
    const opts = { type, compression: 'DEFLATE' };
    return { stls, threeMF: await mf.generateAsync(opts), zip: await zip.generateAsync(opts) };
  }

  // Imagen de la cara tal como se verá en la mano. shapesById en coordenadas de cama (enteros Clipper).
  function renderFace(E, shapesById, pxPerMm = 20) {
    const w = (P.W + 4) * pxPerMm, h = (P.H + 4) * pxPerMm;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([150, 160, 170, 255], i * 4);
    for (const m of MATS) {
      const n = parseInt(m.hex.slice(1), 16), col = [n >> 16, (n >> 8) & 255, n & 255, 255];
      const edges = [];
      for (const path of shapesById[m.id]) {
        for (let i = 0; i < path.length; i++) {
          const f = p => [(P.bedX - p.X / E.CLIPPER_SCALE + P.W / 2 + 2) * pxPerMm,
            (P.H / 2 + 2 - (p.Y / E.CLIPPER_SCALE - P.bedY)) * pxPerMm];
          edges.push([f(path[i]), f(path[(i + 1) % path.length])]);
        }
      }
      for (let y = 0; y < h; y++) {
        const yc = y + 0.5013, xs = [];
        for (const [a, b] of edges) {
          if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          for (let x = Math.ceil(xs[k] - 0.5); x + 0.5 < xs[k + 1]; x++) rgba.set(col, (y * w + x) * 4);
        }
      }
    }
    return { w, h, rgba };
  }

  const api = { P, MATS, loadEngine, design, toBed, regions, buildMeshes, exportAll, renderFace };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PrintFace = api;
})(typeof window !== 'undefined' ? window : globalThis);
