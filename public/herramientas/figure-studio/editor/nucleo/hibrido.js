/* Motor híbrido: base multicolor con cavidades reales + insertos PrintFace enrasados.
 * Solo geometría (sin interfaz). Funciona en Node y navegador.
 *  - Insertos y colores: motores PrintFace/Modular sin modificar (pf2.js, modular.js).
 *  - Cavidades: funciones de contorno del Puzzle CORREGIDO (motores/puzzle/index.html).
 *  - El contorno de cada cavidad se obtiene de la propia malla del inserto y se expande la holgura.
 *
 * Ejes en Z (base impresa boca arriba):
 *   0 ........ zf = total - profundidad .... fondo estructural
 *   zf ....... zc = total - cromático ...... paredes de la cavidad
 *   zc ....... total ....................... capa de color
 */
(function (root) {
  'use strict';
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const M = node ? require('./modular.js') : root.Modular;
  const PF2 = M.PF2;

  const PROFILES = {
    delgado: { name: 'Delgado', face: 0.4, insert: 0.8, floor: 0.7 },
    normal: { name: 'Normal', face: 0.4, insert: 1.0, floor: 1.0 },
    reforzado: { name: 'Reforzado', face: 0.4, insert: 1.2, floor: 1.8 }
  };
  const FLAT_PROFILES = {
    delgado: { name: 'Delgado', total: 1.5, face: 0.4 },
    normal: { name: 'Normal', total: 2, face: 0.4 },
    reforzado: { name: 'Reforzado', total: 3, face: 0.4 }
  };
  const CLEARANCE = 0.15; // por lado; la misma tolerancia validada en Puzzle
  const WALL_MIN = 0.4;   // menos que esto: error
  const WALL_WARN = 1.2;  // menos que esto: advertencia
  // Tamaño mínimo práctico de un inserto (se rechaza antes de crear nada). Límite de diseño, sin validación física:
  // más estrecho que 5 anchos de boquilla no se imprime ni se maneja con seguridad.
  const MIN_INSERT = { mm: 2, mm2: 4 };

  const r3 = v => Math.round(v * 1000) / 1000;
  // Valores independientes -> valores derivados (nunca se editan por separado)
  function derive(z) {
    const glue = z.glue || 0;
    const depth = r3(z.insert + glue), total = r3(z.floor + depth);
    return { depth, total, baseBacking: r3(total - z.face), insertBacking: r3(z.insert - z.face) };
  }

  function loadCavityEngine(E, correctedPuzzleHtml) {
    const src = correctedPuzzleHtml.replace(/\r\n/g, '\n');
    const fn = name => {
      const i = src.indexOf(`\n  function ${name}(`);
      if (i < 0) throw new Error('No encontrado en el motor Puzzle corregido: ' + name);
      return src.slice(i, src.indexOf('\n  }\n', i) + 5);
    };
    const names = ['cleanClipPath', 'shapeHasPinchedVertex', 'ensureClipWinding', 'sanitizeShapes', 'clipBool', 'clipOffset', 'polyTreeToShapes'];
    if (!src.includes('[Figure Studio 1.0] Corrección')) throw new Error('El motor de cavidades no es la versión corregida.');
    return new Function('ClipperLib', 'CLIPPER_SCALE', 'areaMm2', names.map(fn).join('\n') + `\nreturn {${names.join(',')}};`)(E.ClipperLib, E.CLIPPER_SCALE, E.areaMm2);
  }

  // ------------------------------------------------------------------ geometría 2D (enteros Clipper, 1 µm)
  function kit(E) {
    const C = E.ClipperLib, K = E.CLIPPER_SCALE;
    const run = (subject, clip, type) => {
      const c = new C.Clipper(), tree = new C.PolyTree();
      c.StrictlySimple = true;
      c.PreserveCollinear = true;
      if (subject.length) c.AddPaths(subject, C.PolyType.ptSubject, true);
      if (clip.length) c.AddPaths(clip, C.PolyType.ptClip, true);
      c.Execute(type, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
      return C.Clipper.PolyTreeToPaths(tree);
    };
    const union = a => run(a, [], C.ClipType.ctUnion);
    const diff = (a, b) => (a.length ? run(a, b, C.ClipType.ctDifference) : []);
    const inter = (a, b) => (a.length && b.length ? run(a, b, C.ClipType.ctIntersection) : []);
    const area = paths => paths.reduce((s, p) => s + C.Clipper.Area(p), 0) / (K * K);
    // offset redondeado con 2 µm de tolerancia de arco: la holgura es exacta también en las curvas
    const offset = (paths, mm) => {
      const co = new C.ClipperOffset(2, 2), out = new C.Paths();
      co.AddPaths(paths, C.JoinType.jtRound, C.EndType.etClosedPolygon);
      co.Execute(out, mm * K);
      return out;
    };
    const shapes = paths => {
      if (!paths.length) return [];
      const c = new C.Clipper(), tree = new C.PolyTree();
      c.StrictlySimple = true;
      c.PreserveCollinear = true;
      c.AddPaths(paths, C.PolyType.ptSubject, true);
      c.Execute(C.ClipType.ctUnion, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
      const out = [];
      const walk = n => {
        for (const outer of n.Childs()) {
          const holes = [];
          for (const h of outer.Childs()) { holes.push(h.Contour()); walk(h); }
          out.push({ outer: outer.Contour(), holes });
        }
      };
      walk(tree);
      return out;
    };

    // Contorno de la superficie horizontal de una malla en la altura z (aristas sin pareja)
    const loopsAt = (arrays, z, map) => {
      const edges = new Map();
      const key = p => p.X + ',' + p.Y;
      for (const a of arrays) for (let t = 0; t < a.length; t += 9) {
        if (Math.abs(a[t + 2] - z) > 2e-4 || Math.abs(a[t + 5] - z) > 2e-4 || Math.abs(a[t + 8] - z) > 2e-4) continue;
        const p = [0, 3, 6].map(k => { const [x, y] = map ? map(a[t + k], a[t + k + 1]) : [a[t + k], a[t + k + 1]]; return { X: Math.round(x * K), Y: Math.round(y * K) }; });
        const turn = (p[1].X - p[0].X) * (p[2].Y - p[0].Y) - (p[1].Y - p[0].Y) * (p[2].X - p[0].X);
        if (!turn) continue;
        if (turn < 0) p.reverse();
        for (let e = 0; e < 3; e++) {
          const u = p[e], v = p[(e + 1) % 3], back = key(v) + '>' + key(u), l = edges.get(back);
          if (l) { l.pop(); if (!l.length) edges.delete(back); }
          else { const k = key(u) + '>' + key(v); let own = edges.get(k); if (!own) edges.set(k, own = []); own.push([u, v]); }
        }
      }
      const from = new Map();
      for (const list of edges.values()) for (const [u, v] of list) { let l = from.get(key(u)); if (!l) from.set(key(u), l = []); l.push([u, v]); }
      const loops = [];
      for (const start of from.keys()) {
        while (from.get(start)?.length) {
          const loop = [];
          let at = start;
          for (;;) {
            const next = from.get(at)?.pop();
            if (!next) break;
            loop.push(next[0]);
            at = key(next[1]);
            if (at === start) break;
          }
          if (loop.length >= 3) loops.push(loop);
        }
      }
      return union(loops);
    };

    // Comparte vértices entre todos los contornos para que caras y paredes casen arista con arista
    const stitch = sets => {
      const cell = K, grid = new Map(), seen = new Set();
      for (const set of sets) for (const path of set) for (const p of path) {
        const k = p.X + ',' + p.Y;
        if (seen.has(k)) continue;
        seen.add(k);
        const g = Math.floor(p.X / cell) * 1000003 + Math.floor(p.Y / cell);
        let l = grid.get(g);
        if (!l) grid.set(g, l = []);
        l.push(p);
      }
      // Un segmento recorrido en los dos sentidos (por un mismo contorno o por dos que se tocan en un tramo)
      // es una pared de anchura cero: al extruirla cada arista tendría 4 caras (no manifold). Se cancelan
      // las parejas opuestas y se vuelven a trazar los lazos. No cambia ni el área ni ninguna posición.
      // Cubre también las púas A→B→A, que es el caso de un solo contorno.
      const weld = paths => {
        const edges = new Map(), points = new Map();
        const point = p => { const key = p.X + ',' + p.Y; if (!points.has(key)) points.set(key, { X: p.X, Y: p.Y, key }); return points.get(key); };
        for (const path of paths) for (let i = 0; i < path.length; i++) {
          const u = point(path[i]), v = point(path[(i + 1) % path.length]);
          if (u === v) continue;
          const back = edges.get(v.key + '>' + u.key);
          if (back && back.n) { back.n--; continue; }
          const own = edges.get(u.key + '>' + v.key);
          if (own) own.n++; else edges.set(u.key + '>' + v.key, { u, v, n: 1 });
        }
        const out = new Map();
        for (const e of edges.values()) for (let n = 0; n < e.n; n++) { if (!out.has(e.u.key)) out.set(e.u.key, []); out.get(e.u.key).push(e); }
        const loops = [];
        for (const list of [...out.values()]) {
          while (list.length) {
            const first = list.pop(), loop = [];
            let e = first;
            for (;;) {
              loop.push({ X: e.u.X, Y: e.u.Y });
              if (e.v === first.u) break;
              const next = out.get(e.v.key);
              if (!next || !next.length) break;
              // con varias salidas se gira lo más posible a la izquierda (el material queda a la izquierda): lazos simples
              let best = 0, bestTurn = -Infinity;
              next.forEach((c, i) => {
                const dx = e.v.X - e.u.X, dy = e.v.Y - e.u.Y, cx = c.v.X - c.u.X, cy = c.v.Y - c.u.Y;
                const turn = Math.atan2(dx * cy - dy * cx, dx * cx + dy * cy);
                if (turn > bestTurn) { bestTurn = turn; best = i; }
              });
              e = next.splice(best, 1)[0];
            }
            if (loop.length >= 3) loops.push(loop);
          }
        }
        return loops;
      };
      return sets.map(set => weld(set.map(path => {
        const out = [];
        for (let i = 0; i < path.length; i++) {
          const a = path[i], b = path[(i + 1) % path.length];
          out.push(a);
          const dx = b.X - a.X, dy = b.Y - a.Y, len2 = dx * dx + dy * dy, mid = [];
          for (let x = Math.floor((Math.min(a.X, b.X) - 2) / cell); x <= Math.floor((Math.max(a.X, b.X) + 2) / cell); x++) {
            for (let y = Math.floor((Math.min(a.Y, b.Y) - 2) / cell); y <= Math.floor((Math.max(a.Y, b.Y) + 2) / cell); y++) {
              for (const p of grid.get(x * 1000003 + y) || []) {
                const t = ((p.X - a.X) * dx + (p.Y - a.Y) * dy) / len2;
                if (t <= 0 || t >= 1 || (p.X === a.X && p.Y === a.Y) || (p.X === b.X && p.Y === b.Y)) continue;
                if (Math.abs((p.X - a.X) * dy - (p.Y - a.Y) * dx) / Math.sqrt(len2) <= 1.2) mid.push([t, p]);
              }
            }
          }
          mid.sort((u, v) => u[0] - v[0]);
          for (const [, p] of mid) out.push({ X: p.X, Y: p.Y });
        }
        return out;
      })));
    };

    // Vértices donde el material se pellizca: un mismo vértice en dos lazos o dos veces en uno.
    // Al extruir, esa arista vertical tendría 4 caras (no manifold). Devuelve los puntos únicos.
    const pinches = sets => {
      const seen = new Map(), out = [];
      for (const paths of sets) {
        seen.clear();
        for (const [n, path] of paths.entries()) for (const p of path) {
          const k = p.X + ',' + p.Y, prev = seen.get(k);
          if (prev === undefined) seen.set(k, n);
          else if (prev !== -1) { seen.set(k, -1); out.push({ X: p.X, Y: p.Y }); }
        }
      }
      return [...new Map(out.map(p => [p.X + ',' + p.Y, p])).values()];
    };

    const cap = (pos, paths, z, up) => {
      for (const s of shapes(paths)) {
        const verts = s.outer.slice(), holeIdx = [];
        for (const h of s.holes) { holeIdx.push(verts.length); verts.push(...h); }
        const raw = E.Earcut(verts.flatMap(p => [p.X, p.Y]), holeIdx.length ? holeIdx : null, 2);
        for (let i = 0; i < raw.length; i += 3) {
          let [a, b, c] = [verts[raw[i]], verts[raw[i + 1]], verts[raw[i + 2]]];
          const turn = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
          if (!turn) continue;
          if ((turn > 0) !== up) [b, c] = [c, b];
          for (const p of [a, b, c]) pos.push(p.X / K, p.Y / K, z);
        }
      }
    };
    const wall = (pos, paths, z0, z1) => {
      if (z1 - z0 < 1e-6) return;
      for (const loop of paths) for (let i = 0; i < loop.length; i++) {
        const a = loop[i], b = loop[(i + 1) % loop.length];
        const ax = a.X / K, ay = a.Y / K, bx = b.X / K, by = b.Y / K;
        pos.push(ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z0, bx, by, z1, ax, ay, z1);
      }
    };
    const geometry = pos => {
      const g = new E.THREE.BufferGeometry();
      g.setAttribute('position', new E.THREE.BufferAttribute(Float32Array.from(pos), 3));
      return E.healTJunctions(E, g);
    };
    return { union, diff, inter, area, offset, shapes, loopsAt, stitch, pinches, cap, wall, geometry };
  }

  // ------------------------------------------------------------------ construcción
  // project: { widthMm, layer1, layer, nozzle, holes, z:{face,insert,floor,glue}, clearance,
  //            base:{name,palette,base,assign}, inserts:[{name,mask,palette,base,assign,clearance?}] }
  function build(E, cavity, source, project) {
    const G = kit(E), z = { glue: 0, ...project.z }, d = derive(z);
    const errors = [], warnings = [], findings = [];
    // aviso con su clase: 'risk' (puede salir frágil o no imprimirse) o 'info'; ninguno impide exportar
    const note = (level, code, message, pieces = []) => { warnings.push(message); findings.push({ level, code, pieces, message }); };
    if (!(z.face > 0 && z.insert > 0 && z.floor > 0 && z.glue >= 0)) throw new Error('Los espesores deben ser positivos.');
    if (d.insertBacking < 0.2) throw new Error(`El inserto (${z.insert} mm) debe superar al color (${z.face} mm) en 0,2 mm como mínimo.`);
    if (z.floor < 0.4) throw new Error(`El fondo bajo la cavidad (${z.floor} mm) no puede ser menor que 0,4 mm.`);
    const clearance = project.clearance ?? CLEARANCE;
    if (!(clearance >= 0 && clearance <= 0.6)) throw new Error('La holgura debe estar entre 0 y 0,6 mm por lado.');

    const mod = M.buildProject(E, source, {
      widthMm: project.widthMm, layer1: project.layer1, layer: project.layer, nozzle: project.nozzle, holes: project.holes, quick: project.quick, maxMaterials: project.maxMaterials,
      main: { ...project.base, total: d.total, face: z.face },
      modules: project.inserts.map(i => ({ ...i, total: z.insert, face: z.face }))
    });
    const [main, ...inserts] = mod.pieces;
    for (const e of mod.pieces) for (const t of e.errors) errors.push(`${e.piece.name}: ${t}`);
    const result = { mod, base: main, inserts, z, d, clearance, errors, warnings, findings, cavities: [], widthMm: mod.widthMm, heightMm: mod.heightMm };
    if (mod.pieces.some(e => !e.job)) return result;
    for (const e of inserts) e.position.z = r3(d.total - z.insert); // cara del inserto enrasada con la base

    // base boca arriba: giro rígido de 180° de la geometría PrintFace (no refleja textos)
    const bed = main.job.P.bed, upright = {};
    for (const m of main.job.mats) {
      const a = Float32Array.from(main.job.geos[m.id].attributes.position.array);
      for (let i = 0; i < a.length; i += 3) { a[i] = bed - a[i]; a[i + 2] = E.roundZ(d.total - a[i + 2]); }
      upright[m.id] = a;
    }
    const structural = main.job.mats[0];
    const silhouette = G.loopsAt([upright[structural.id]], 0);
    const innerWarn = G.offset(silhouette, -WALL_WARN), innerMin = G.offset(silhouette, -WALL_MIN);

    inserts.forEach((e, n) => {
      const name = e.piece.name, gap = e.piece.clearance ?? clearance;
      const T = e.job.P.total, back = e.job.geos[e.job.mats[0].id].attributes.position.array;
      // contorno canónico: cara posterior de la malla del inserto, llevada a su posición sobre la base
      const outline = G.loopsAt([back], T, (x, y) => [bed - x + e.position.x, y + e.position.y]);
      let grown = cavity.polyTreeToShapes(cavity.clipBool(G.offset(outline, gap), [], E.ClipperLib.ClipType.ctUnion), true);
      // islas de base diminutas atrapadas en la cavidad no se podrían imprimir: pasan a ser cavidad
      let islands = 0;
      grown = grown.map(s => ({ outer: s.outer, holes: s.holes.filter(h => { const keep = E.areaMm2(h) >= 1; if (!keep) islands++; return keep; }) }));
      const paths = G.union(grown.flatMap(s => [s.outer, ...s.holes]));
      const own = [];
      const offending = G.diff(paths, innerMin);
      if (G.area(offending) > 0.01) {
        // ¿junto a un agujero pasante (argolla…) o junto al borde exterior?
        const around = G.offset(G.shapes(silhouette).flatMap(sh => sh.holes.map(hl => hl.slice().reverse())), WALL_MIN + 0.01);
        const nearHole = around.length && G.area(G.inter(offending, around)) > 0.01;
        own.push(nearHole
          ? `la cavidad de «${name}» toca un agujero pasante (argolla) o quedaría a menos de ${WALL_MIN} mm de él. Deja al menos ${WALL_MIN} mm de material alrededor del agujero.`
          : `la cavidad de «${name}» rompe el borde de la base (quedaría menos de ${WALL_MIN} mm de pared). Aleja la selección del borde.`);
      }
      else if (G.area(G.diff(paths, innerWarn)) > 0.01) note('risk', 'pared-borde', `«${name}»: pared menor que ${WALL_WARN} mm entre la cavidad y el borde.`, [name]);
      // pared mínima entre dos cavidades (configurable); distinta de la pared hasta el borde y de la holgura
      const between = Math.max(WALL_MIN, project.cavityGap ?? WALL_MIN);
      result.cavities.forEach(other => {
        if (G.area(G.inter(G.offset(paths, between), other.paths)) > 0.001) own.push(`las cavidades de «${name}» y «${other.name}» se cruzan o quedan a menos de ${between} mm.`);
        else if (G.area(G.inter(G.offset(paths, WALL_WARN), other.paths)) > 0.001) note('risk', 'pared-cavidades', `Pared menor que ${WALL_WARN} mm entre «${name}» y «${other.name}».`, [name, other.name]);
      });
      if (grown.length !== 1) own.push(`la cavidad de «${name}» no es una sola abertura.`);
      if (G.area(G.diff(outline, paths)) > 0.001) own.push(`el inserto «${name}» no cabe en su cavidad.`);
      for (const h of grown.flatMap(s => s.holes)) {
        if (!G.offset([h.slice().reverse()], -(project.nozzle)).length && !G.offset([h], -(project.nozzle)).length) note('risk', 'isla-delgada', `«${name}»: queda una isla de base muy delgada dentro de la cavidad.`, [name]);
      }
      if (islands) note('info', 'islas-incluidas', `«${name}»: ${islands} isla(s) de base menores de 1 mm² dentro del contorno se incluyeron en la cavidad.`, [name]);
      errors.push(...own);
      result.cavities.push({ name, index: n, gap, outline, paths, area: G.area(paths), errors: own });
    });

    if (z.floor < 0.8) note('info', 'fondo-delgado', `Fondo bajo la cavidad de ${z.floor} mm: delgado. Su resistencia no está probada.`);
    if (z.insert < 1) note('info', 'inserto-delgado', `Inserto de ${z.insert} mm: delgado y flexible. Su resistencia no está probada.`);
    if (d.total < 2) note('info', 'espesor-delgado', `Espesor total ${d.total} mm: paredes y argolla pueden quedar frágiles. Pendiente de prueba física.`);
    const onLayer = v => Math.abs((v - project.layer1) / project.layer - Math.round((v - project.layer1) / project.layer)) < 1e-6;
    const levels = [['El fondo de la cavidad', z.floor], ['La base de la capa de color', d.total - z.face], ['El espesor total', d.total], ['El inserto', z.insert]];
    for (const [label, v] of levels) if (!onLayer(r3(v))) note('info', 'capa', `${label} (${r3(v)} mm) no coincide con un límite de capa (${project.layer1} + n × ${project.layer}).`);

    // sin cavidades válidas no se construye nada (nunca se sustituye por superposición).
    // Los colores sin decidir sí permiten previsualizar, pero bloquean la exportación.
    if (result.cavities.some(c => c.errors.length)) return result;

    const zf = E.roundZ(d.total - d.depth), zc = E.roundZ(d.total - z.face), T = E.roundZ(d.total);
    const holes = G.union(result.cavities.flatMap(c => c.paths));
    const colorMats = main.job.mats.slice(1);
    let regions = colorMats.map(m => G.diff(G.loopsAt([upright[m.id]], T), holes));
    const walls = G.diff(silhouette, holes);
    // Un color que toca la cavidad, el borde u otro color en un solo punto deja el material estructural
    // pellizcado a anchura cero. En cada pellizco se retira del COLOR (nunca de la cavidad ni del inserto)
    // un cuadrado de ±3 µm, lo que deja un cuello de unos 6 µm. Se cuenta y se informa; no se silencia.
    let sil, cav, mid, top, col, sets, separated = 0;
    for (let pass = 0; ; pass++) {
      const colored = G.union(regions.flat());
      sets = G.stitch([silhouette, holes, walls, G.diff(walls, colored), colored, ...regions]);
      const found = G.pinches([sets[0], sets[2], sets[3], ...sets.slice(5)]); // solo cuentan los lazos que se extruyen en pared
      if (!found.length || pass === 5) break;
      separated += found.length;
      const cut = found.map(p => [{ X: p.X - 3, Y: p.Y - 3 }, { X: p.X + 3, Y: p.Y - 3 }, { X: p.X + 3, Y: p.Y + 3 }, { X: p.X - 3, Y: p.Y + 3 }]);
      regions = regions.map(r => G.diff(r, cut));
    }
    [sil, cav, mid, top, col] = sets;
    regions = sets.slice(5);
    result.pinchesSeparated = separated;
    if (separated) note('info', 'contactos-puntuales', `${separated} contacto(s) puntual(es) entre un color y la cavidad u otro color se separaron con un cuello de 6 µm (invisible; los contornos de la cavidad y del inserto no cambian).`);
    const pos = [];
    G.cap(pos, sil, 0, false);
    G.cap(pos, cav, zf, true);   // fondo de las cavidades
    G.cap(pos, col, zc, true);   // asiento de las capas de color
    G.cap(pos, top, T, true);    // superficie en color estructural
    G.wall(pos, sil, 0, zf);
    G.wall(pos, mid, zf, zc);
    G.wall(pos, top, zc, T);

    const geos = { [structural.id]: G.geometry(pos) };
    const used = [structural];
    colorMats.forEach((m, i) => {
      if (G.area(regions[i]) < 0.001) return; // ese color quedó entero dentro de lo extraído
      const p = [];
      G.cap(p, regions[i], zc, false);
      G.cap(p, regions[i], T, true);
      G.wall(p, regions[i], zc, T);
      geos[m.id] = G.geometry(p);
      used.push(m);
    });
    const mats = used.map((m, k) => ({ ...m, file: `${String(k + 1).padStart(2, '0')}_${m.file.replace(/^\d+_/, '')}` }));
    main.job = { ...main.job, P: { ...main.job.P, faceDown: false }, mats, geos };
    result.ready = true;

    for (const m of mats) {
      const v = E.validateGeometry(geos[m.id]);
      if (!v.valid) errors.push(`Base, ${m.name}: malla inválida (abiertas ${v.openEdges}, no manifold ${v.nonManifold}, degeneradas ${v.degenerateTris}).`);
    }
    for (const e of mod.pieces) for (const w of e.diag?.warnings || []) if (/zona\(s\)/.test(w)) warnings.push(`${e.piece.name} · ${w}`);
    result.levels = { zf, zc, total: T };
    result.geometry = { silhouette: sil, cavities: cav };
    return result;
  }

  // Coordenadas de ensamblaje (origen en el centro del conjunto, cara hacia +Z)
  function toAssembly(entry, [X, Y, Z]) {
    if (!entry.isMain) return M.toAssembly(entry, [X, Y, Z]);
    const mid = entry.job.P.bed / 2;
    return [X - mid, Y - mid, Z]; // la base se imprime en su posición de uso
  }

  // ------------------------------------------------------------------ exportación
  function instructions(r) {
    const base = r.base.job;
    const lines = ['DiegoDebian Figure Studio - Hibrido', '',
      `Conjunto: ${r.widthMm.toFixed(1)} x ${r.heightMm.toFixed(1)} x ${r.d.total} mm. Piezas fisicas: ${1 + r.inserts.length}.`,
      `Cavidad ${r.d.depth} mm | fondo ${r.z.floor} mm | inserto ${r.z.insert} mm | color ${r.z.face} mm | holgura ${r.clearance} mm por lado | adhesivo ${r.z.glue} mm`, '',
      `A. ${r.base.piece.name} - imprimir BOCA ARRIBA (cavidades hacia arriba), sin soportes.`,
      `   ${base.widthMm.toFixed(1)} x ${base.heightMm.toFixed(1)} x ${r.d.total} mm`,
      `   Filamentos: ${base.mats.map((m, i) => `${i + 1}=${m.name}${m.isBase ? ' (estructura)' : ''}`).join(', ')}`, ''];
    r.inserts.forEach((e, i) => {
      lines.push(`${e.letter}. ${e.piece.name} - imprimir BOCA ABAJO, sin soportes. Voltear antes de encajar.`);
      lines.push(`   ${e.job.widthMm.toFixed(1)} x ${e.job.heightMm.toFixed(1)} x ${r.z.insert} mm | holgura ${r.cavities[i].gap} mm por lado`);
      lines.push(`   Filamentos: ${e.job.mats.map((m, k) => `${k + 1}=${m.name}${m.isBase ? ' (respaldo)' : ''}`).join(', ')}`);
      lines.push(`   Posicion (de frente): ${e.position.left.toFixed(1)} mm desde la izquierda y ${e.position.top.toFixed(1)} mm desde arriba.`, '');
    });
    lines.push('Cada letra es un trabajo de impresion independiente. Encaja cada inserto en su cavidad; debe quedar enrasado.');
    lines.push('Las medidas no han sido validadas fisicamente: imprime primero la probeta de holguras.');
    return lines.join('\r\n');
  }

  // png(imagen) -> bytes/blob del PNG (depende del entorno)
  async function exportProject(E, JSZip, r, png, type) {
    if (r.errors.length) throw new Error('No se puede exportar: ' + r.errors.join(' | '));
    const zip = new JSZip(), parts = [];
    for (const e of [r.base, ...r.inserts]) {
      const files = await PF2.exportJob(E, JSZip, e.job, type);
      const name = `${e.letter}_${e.isMain ? 'Base' : M.slug(e.piece.name)}`;
      zip.file(`${name}/${name}.3mf`, files.threeMF);
      for (const s of files.stls) zip.file(`${name}/stl/${s.name}`, s.data);
      parts.push({ name, entry: e, files });
    }
    const assembled = await png(M.renderAssembly(r.mod)), guide = await png(M.renderGuide(r.mod));
    zip.file('ensamblaje.png', assembled);
    zip.file('guia_ensamblaje.png', guide);
    zip.file('LEEME.txt', instructions(r));
    zip.file('medidas.json', JSON.stringify({
      total: r.d.total, fondo: r.z.floor, profundidad: r.d.depth, inserto: r.z.insert, cromatico: r.z.face, adhesivo: r.z.glue, holgura: r.clearance,
      anchoMm: +r.widthMm.toFixed(3), altoMm: +r.heightMm.toFixed(3),
      piezas: parts.map((p, i) => ({
        carpeta: p.name, tipo: p.entry.isMain ? 'base' : 'inserto', orientacion: p.entry.isMain ? 'boca arriba' : 'boca abajo',
        centroX: +p.entry.position.x.toFixed(4), centroY: +p.entry.position.y.toFixed(4), baseZ: p.entry.position.z,
        holgura: i ? r.cavities[i - 1].gap : null, materiales: p.entry.job.mats.map(m => m.name)
      }))
    }, null, 2));
    return { parts, assembled, guide, zip: await zip.generateAsync({ type, compression: 'DEFLATE' }) };
  }

  const api = { PROFILES, FLAT_PROFILES, CLEARANCE, MIN_INSERT, derive, loadCavityEngine, build, toAssembly, exportProject, kit };
  if (node) module.exports = api;
  else root.Hybrid = api;
})(typeof window !== 'undefined' ? window : globalThis);
