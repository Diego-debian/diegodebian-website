/* BODY-EVOLUTION-01 — Rotulación paramétrica de las caras frontal y trasera.
 * Geometría real (grabado o relieve) sobre los sólidos del motor; se usa igual en la página y en el proceso de fondo.
 * Unidades mm. size = altura de mayúscula. x, y, radius y angle se miden mirando cada cara desde fuera.
 */
(function (root) {
  'use strict';

  const MARGIN = 0.3;         // separación mínima a aberturas, uniones, bordes y otros textos
  const FLOOR = 0.6;          // material que debe quedar bajo un grabado
  const MIN_FIT = 2.5;        // por debajo, los trazos no se imprimen con boquilla de 0,4 mm: no se sugiere
  const TRACKING = 0.004;     // separación imperceptible entre letras: dos que se toquen en un punto no cierran mal la malla
  const DEFAULT_NOZZLE = 0.4;
const FONTS = [['sans_bold', 'Droid Sans Bold'], ['sans', 'Droid Sans'], ['mono', 'Droid Sans Mono'], ['serif_bold', 'Droid Serif Bold']];
const DEFAULTS = { anchor: 'center', face: 'front', layout: 'straight', text: 'Texto', font: 'sans_bold', weight: 0, size: 4, x: 0, y: 0, radius: 22, angle: 0, depth: 0.6, mode: 'engrave', enabled: true, auto: false, autoConfirmed: false, inkColor: '#FFFFFF' };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function normalize(item) {
    const it = { ...DEFAULTS, ...item };
    for (const k of ['size', 'x', 'y', 'radius', 'angle', 'depth', 'weight']) if (!Number.isFinite(Number(it[k]))) it[k] = DEFAULTS[k]; else it[k] = Number(it[k]);
    it.text = String(it.text ?? '').slice(0, 80);
    it.auto = item.autoConfirmed === true && Boolean(item.auto);
    it.autoConfirmed = item.autoConfirmed === true;
    it.depth = clamp(it.depth, 0.3, 1.5);
    it.weight = clamp(it.weight, -0.3, 0.8);   // desplazamiento del contorno por lado: <0 afina, >0 engrosa
    if (!FONTS.some(([id]) => id === it.font)) it.font = DEFAULTS.font;
    it.mode = ['engrave', 'relief', 'inlay'].includes(it.mode) ? it.mode : 'engrave';
    it.inkColor = /^#[0-9a-f]{6}$/i.test(it.inkColor) ? it.inkColor.toUpperCase() : DEFAULTS.inkColor;
    it.radius = Math.max(it.radius, 3);
    return it;
  }

  /* ---------- contornos de la fuente ---------- */
  const fontData = name => name === 'sans_bold' ? root.LABEL_FONT : root.LABEL_FONTS?.[name];
  const glyphCache = new Map();
  function glyph(char, font = 'sans_bold') {
    const cacheKey = font + '|' + char;
    let g = glyphCache.get(cacheKey);
    if (g !== undefined) return g;
    const data = fontData(font)?.glyphs[char];
    if (!data) return null;
    const contours = [];
    const t = (data.o || '').split(' ').filter(Boolean);
    let path = null, last = null, i = 0;
    const num = () => Number(t[i++]);
    const point = () => [num(), num()];
    const curve = (n, at) => { for (let s = 1; s <= n; s++) path.push(at(s / n)); };
    while (i < t.length) {
      const cmd = t[i++];
      if (cmd === 'm') { path = [last = point()]; contours.push(path); }
      else if (cmd === 'l') path.push(last = point());
      else if (cmd === 'q') { // extremo y después control
        const p0 = last, p = point(), c = point();
        curve(5, u => [0, 1].map(k => (1 - u) ** 2 * p0[k] + 2 * (1 - u) * u * c[k] + u * u * p[k]));
        last = p;
      } else if (cmd === 'b') {
        const p0 = last, p = point(), a = point(), b = point();
        curve(8, u => [0, 1].map(k => (1 - u) ** 3 * p0[k] + 3 * (1 - u) ** 2 * u * a[k] + 3 * (1 - u) * u * u * b[k] + u ** 3 * p[k]));
        last = p;
      }
    }
    // Sin puntos repetidos ni cierre duplicado.
    g = {
      advance: data.ha,
      contours: contours.map(c => c.filter((p, k) => { const q = c[(k + 1) % c.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5; })).filter(c => c.length > 2)
    };
    glyphCache.set(cacheKey, g);
    return g;
  }

  const capUnits = {};
  const capHeight = font => capUnits[font] ||= Math.max(...glyph('H', font).contours.flat().map(p => p[1]));

  // Polígonos del texto en el plano de la cara, en coordenadas del mundo relativas al centro de la carcasa.
  function outline(it, size) {
    const scale = size / capHeight(it.font);
    const glyphs = [...it.text].map(c => glyph(c, it.font));
    const total = glyphs.reduce((w, g) => w + g.advance * scale, 0);
    const rot = it.angle * Math.PI / 180, mirror = it.face === 'back' ? -1 : 1;
    const arc = it.layout !== 'straight' ? (it.layout === 'arcTop' ? 1 : -1) : 0;
    // (x, y) es el centro visible del texto: en los arcos, el punto medio del arco, no el centro del círculo.
    const base = arc ? arc * Math.PI / 2 + rot : 0;
    const cx = arc ? it.x - it.radius * Math.cos(base) : it.x, cy = arc ? it.y - it.radius * Math.sin(base) : it.y;
    const polygons = [];
    let pen = 0;
    for (const g of glyphs) {
      const half = g.advance * scale / 2, s = pen + half - total / 2;
      pen += g.advance * scale + TRACKING;
      const theta = arc ? base - arc * s / it.radius : 0;
      const cos = Math.cos(theta), sin = Math.sin(theta);
      for (const contour of g.contours) {
        polygons.push(contour.map(([px, py]) => {
          const gx = px * scale - half, gy = py * scale - size / 2;
          let x, y;
          if (arc) { // gx a lo largo del arco, gy en la vertical de la letra
            x = cx + (it.radius + arc * gy) * cos + arc * gx * sin;
            y = cy + (it.radius + arc * gy) * sin - arc * gx * cos;
          } else {
            x = it.x + (s + gx) * Math.cos(rot) - gy * Math.sin(rot);
            y = it.y + (s + gx) * Math.sin(rot) + gy * Math.cos(rot);
          }
          return [mirror * x, y];
        }));
      }
    }
    return polygons;
  }

  /* ---------- versión de los datos y disposiciones ---------- */
  // Versión 1: en los arcos, (x, y) era el centro del círculo. Versión 2: es el centro visible. La forma no cambia.
  const arcOffset = i => {
    const it = normalize(i), arc = it.layout === 'arcTop' ? 1 : it.layout === 'arcBottom' ? -1 : 0, angle = arc * Math.PI / 2 + it.angle * Math.PI / 180;
    return arc ? [it.radius * Math.cos(angle), it.radius * Math.sin(angle)] : [0, 0];
  };
  const round4 = v => Math.round(v * 1e4) / 1e4;
  function migrate(labels) {
    const old = (labels?.items || []).filter(i => i.anchor !== 'center');
    if (!old.length) return;
    const moved = old.filter(i => i.layout === 'arcTop' || i.layout === 'arcBottom');
    if (moved.length && !labels.v1Items) labels.v1Items = JSON.parse(JSON.stringify(moved));
    for (const i of moved) { const [dx, dy] = arcOffset(i); i.x = round4((Number(i.x) || 0) + dx); i.y = round4((Number(i.y) || 0) + dy); }
    for (const i of old) i.anchor = 'center';
    labels.version = 2;
  }
  function toLegacy(item) {
    const [dx, dy] = arcOffset(item), old = { ...item, x: round4(item.x - dx), y: round4(item.y - dy) };
    delete old.anchor;
    return old;
  }

  const LAYOUT_KEYS = ['x', 'y', 'size', 'radius', 'angle', 'layout'];
  const typeOf = state => (state.enclosure?.enclosureType === 'circular_threaded' ? 'circular_threaded' : 'square');
  const pick = item => Object.fromEntries(LAYOUT_KEYS.filter(k => item[k] !== undefined).map(k => [k, item[k]]));
  // Posiciones de la plantilla para esta carcasa; los textos propios conservan las suyas.
  function proposeLayout(state, env) {
    return Object.fromEntries(quycaTemplate(state, env).map(i => [i.id, pick(i)]));
  }
  function arrange(state, env) {
    const proposal = proposeLayout(state, env);
    for (const item of state.labels?.items || []) if (proposal[item.id]) Object.assign(item, proposal[item.id]);
  }
  // Cada tipo de carcasa guarda su disposición. Al cambiar de tipo se archiva la actual y se recupera la suya.
  function syncLayout(state, env) {
    const labels = state.labels;
    if (!labels?.items) return;
    migrate(labels);
    const type = typeOf(state);
    if (!labels.layoutFor) { labels.layoutFor = type; return; }
    if (labels.layoutFor === type) return;
    (labels.layouts ||= {})[labels.layoutFor] = Object.fromEntries(labels.items.map(i => [i.id, pick(i)]));
    const saved = labels.layouts[type] || {}, proposal = proposeLayout(state, env());
    for (const item of labels.items) Object.assign(item, saved[item.id] || proposal[item.id] || {});
    labels.layoutFor = type;
  }

  /* ---------- geometría ---------- */
  const PARTS = { front: 'front_shell', back: 'back_cover' };
  // Solo la plantilla se puede recolocar con el botón; los textos propios del usuario no.
  const ARRANGE_HINT = ' Si cambió el tamaño de la carcasa, «Proponer disposición para esta carcasa» (sección Texto) recoloca la plantilla; nada se mueve sin que lo pida.';
  const arrangeHint = missing => missing.some(m => String(m.id).startsWith('quyca_')) ? ARRANGE_HINT : '';
  const STATUS_LABEL = { applied: 'Aplicado', outside: 'Fuera de la superficie', clipped: 'Parcialmente recortado', incompatible: 'Incompatible con la geometría', pending: 'Pendiente de consolidar', excluded: 'Excluido por ti' };

  // Por qué no se pudo colocar un texto. Solo mide; no mueve ni redimensiona nada.
  function diagnose(CSG, host, z, out, polygons, it) {
    const where = `X = ${it.x} mm, Y = ${it.y} mm, tamaño ${it.size} mm`;
    if (!CSG.faceCoverage) return { status: 'incompatible', reason: `No cabe en la superficie (${where}).` };
    const c = CSG.faceCoverage(host, z - out * 0.02, polygons, it.weight);
    const pct = f => Math.max(1, Math.round((1 - f) * 100));
    if (!(c.areaMm2 > 0)) return { status: 'incompatible', reason: 'El grosor elegido elimina todos los trazos.' };
    if (c.insideOutline < 0.005) return { status: 'outside', reason: `Queda por completo fuera de la cara (${where}).` };
    if (c.insideOutline < 0.995) return { status: 'clipped', reason: `El ${pct(c.insideOutline)} % queda fuera del borde de la cara (${where}).` };
    if (c.onMaterial < 0.995) return { status: 'incompatible', reason: `El ${pct(c.onMaterial)} % cae sobre una abertura, un hueco u otro texto (${where}).` };
    return { status: 'incompatible', reason: `No respeta el margen de ${MARGIN} mm a bordes, aberturas u otros textos, o no queda pared suficiente debajo o espacio libre encima (${where}).` };
  }

  // Trazabilidad: un resultado por cada texto del diseño, incluido o no en la geometría.
  function manifest(items, report) {
    const byId = new Map((report || []).map(r => [r.id, r]));
    return (items || []).map(raw => {
      const it = normalize(raw), r = byId.get(raw.id);
      const base = { id: raw.id, text: it.text, face: it.face === 'back' ? 'back' : 'front' };
      if (!it.enabled || !it.text.trim()) return { ...base, status: 'excluded', reason: it.enabled ? 'Texto vacío' : 'Desactivado con «Incluir»' };
      if (!r) return { ...base, status: 'pending', reason: 'La geometría de este texto aún no se ha calculado.' };
      return { ...base, status: r.status, reason: r.status === 'applied' ? '' : r.reason };
    });
  }

  function validationChecks(report) {
    const checks = [], safe = t => String(t).replace(/[<>&]/g, '');
    const overlap = report.filter(l => l.applied && l.inlayOverlapMm3 > 0.01);
    if (overlap.length) checks.push({ category: 'Rotulación', title: 'Solape de letras incrustadas', status: 'error',
      detail: overlap.map(l => `"${safe(l.text)}" comparte ${l.inlayOverlapMm3} mm³ con la tapa.`).join(' ') });
    const missing = report.filter(l => !l.applied), weak = report.filter(l => l.applied && l.legibility?.length);
    const analyzing = report.some(l => l.analysisKey) ? ' Análisis de legibilidad en curso.' : '';
    checks.push({ category: 'Rotulación', title: 'Textos', status: missing.length ? 'error' : weak.length ? 'warn' : 'ok',
      detail: (missing.length || weak.length
        ? [...missing.map(l => `"${safe(l.text)}" no está en la pieza (${STATUS_LABEL[l.status].toLowerCase()}): ${safe(l.reason)}`), ...weak.map(l => `"${safe(l.text)}" se incluye, pero puede imprimirse mal: ${l.legibility.map(safe).join('; ')}.`)].join(' ')
        : `${report.length} texto(s) incluidos en la geometría.`) + arrangeHint(missing) + analyzing });
    return checks;
  }

  // parts: { front_shell, back_cover } sólidos del motor; se sustituyen por los rotulados.
  function apply(CSG, state, env, parts, faceZ) {
    const steps = applySteps(CSG, state, env, parts, faceZ);
    let step;
    do step = steps.next(); while (!step.done);
    return step.value;
  }

  // Cede el turno después de cada texto, para poder abandonar el cálculo. Los cortes se aplican todos al
  // final: abandonarlo nunca deja una pieza a medias. `cacheKey` identifica la tapa sin rotular.
  function* applySteps(CSG, state, env, parts, faceZ, cacheKey) {
    const report = [];
    root.__labelReport = report;
    // Para la vista previa: las tapas antes de rotular, de modo que editar un texto no muestre además el anterior.
    const preview = root.__labelPreview = { faceZ: { ...faceZ }, center: [env.centerX, env.centerY], bases: {} };
    // Las pruebas y los cortes se hacen sobre una rebanada de la cara, no sobre la carcasa entera; al final,
    // todos los cortes de una tapa se aplican a la vez y se comprueba que coinciden con lo medido.
    const slabs = {};
    const slabOf = (key, z, out) => slabs[key] ||= (() => {
      const inward = 1.5 + FLOOR + 0.2, outward = 2.6;
      const box = CSG.extrude([[[-500, -500], [500, -500], [500, 500], [-500, 500]]], out > 0 ? z - inward : z - outward, inward + outward);
      return { solid: parts[key].intersect(box), cuts: [], adds: [], delta: 0, entries: [], placed: [] };
    })();
    for (const face of ['front', 'back']) {
      const hasText = (state.labels?.items || []).some(l => l.enabled !== false && (l.face === 'back' ? 'back' : 'front') === face);
      if (hasText && parts[PARTS[face]]?.toGeometry) preview.bases[PARTS[face]] = parts[PARTS[face]].toGeometry();
    }
    for (const raw of state.labels?.items || []) {
      if (raw.autoConfirmed !== true) { raw.auto = false; raw.autoConfirmed = false; }
      const it = normalize(raw);
      if (!it.enabled || !it.text.trim()) continue;
      const entry = { id: it.id, face: it.face, text: it.text, font: it.font, weight: it.weight, mode: it.mode, inkColor: it.inkColor, status: 'incompatible', applied: false, sizeMm: it.size, x: it.x, y: it.y, moved: false, legibility: [], reason: '' };
      report.push(entry);
      if (!(it.size > 0)) { entry.reason = 'El tamaño debe ser mayor que 0 mm.'; continue; }
      if (!CSG.extrude) { entry.reason = 'La rotulación necesita el motor Manifold.'; continue; }
      if (!fontData(it.font)) { entry.reason = 'La fuente elegida no está cargada.'; continue; }
      const unknown = [...it.text].filter(c => !fontData(it.font).glyphs[c]);
      if (unknown.length) { entry.reason = `Carácter sin dibujo en la fuente: ${unknown.join(' ')}`; continue; }
      const key = PARTS[it.face] || PARTS.front, out = it.face === 'back' ? -1 : 1, z = faceZ[it.face === 'back' ? 'back' : 'front'];
      const center = new root.THREE.Matrix4().makeTranslation(env.centerX, env.centerY, 0);
      // Prisma entre `inward` mm hacia dentro de la cara y `outward` mm hacia fuera.
      const prism = (polygons, inward, outward, grow = 0) => CSG.extrude(polygons, out > 0 ? z - inward : z - outward, inward + outward, grow, center);
      const relief = it.mode === 'relief', inlay = it.mode === 'inlay';
      const shifted = polygons => polygons.map(p => p.map(([x, y]) => [x + env.centerX, y + env.centerY]));
      const slab = slabOf(key, z, out);
      // Choque con un texto ya colocado (incluye su margen): se decide en 2D, sin booleanas de sólidos.
      const crowded = polygons => CSG.overlapArea ? slab.placed.some(p => CSG.overlapArea(shifted(polygons), MARGIN + it.weight, p.polygons, p.grow) > 0.05) : false;
      // Debajo debe haber pared maciza; encima, nada.
      const fits = polygons => {
        const inside = prism(polygons, (relief ? 0 : it.depth) + FLOOR, -0.01, MARGIN + it.weight);
        const above = prism(polygons, -0.01, 2.5, MARGIN + it.weight);
        return !(inside.subtract(slab.solid).volumeMm3() > 0.05 || above.intersect(slab.solid).volumeMm3() > 0.05);
      };
      // Mayor tamaño que cabría en la misma posición. Solo informa: no cambia el texto.
      const fitSize = () => {
        const memoKey = cacheKey && JSON.stringify(['cabe', cacheKey, key, z, it.text, it.font, it.weight, it.size, it.x, it.y, it.angle, it.radius, it.layout, it.depth, it.mode]);
        if (memoKey && placements.has(memoKey)) return placements.get(memoKey);
        const ok = size => { const polygons = outline(it, size); return !crowded(polygons) && fits(polygons); };
        let low = MIN_FIT, high = it.size, found = null;
        if (high > low && ok(low)) {
          for (let i = 0; i < 5; i++) { const mid = (low + high) / 2; if (ok(mid)) low = mid; else high = mid; }
          found = Math.floor(low * 10) / 10;
        }
        if (memoKey) placements.set(memoKey, found);
        return found;
      };
      // Intenta colocar el texto con tamaño `size` desplazado `dy` mm en Y. No toca nada si no cabe.
      const attempt = (size, dy) => {
        const polygons = outline({ ...it, y: it.y + dy }, size);
        if (crowded(polygons)) return false;
        // Cada texto se mide contra la tapa sin rotular: el resultado vale mientras no cambien ni el texto ni la tapa.
        const memoKey = cacheKey && JSON.stringify([cacheKey, key, z, it.text, it.font, it.weight, size, it.x, it.y + dy, it.angle, it.radius, it.layout, it.depth, it.mode]);
        let measured = memoKey && placements.get(memoKey);
        const tool = () => relief ? prism(polygons, 0.2, it.depth, it.weight) : prism(polygons, it.depth, 0.5, it.weight);
        let cutter;
        if (!measured) {
          measured = { fits: fits(polygons) };
          if (measured.fits) {
            cutter = tool();
            const result = relief ? slab.solid.union(cutter) : slab.solid.subtract(cutter);
            if (inlay) {
              const ink = prism(polygons, it.depth, 0, it.weight);
              measured.inkVolumeMm3 = Number(ink.volumeMm3().toFixed(3));
              measured.inlayOverlapMm3 = Number(ink.intersect(result).volumeMm3().toFixed(4));
            }
            // Correspondencia: lo que cambia en la pieza debe ser exactamente lo que pide el diseño.
            measured.change = result.volumeMm3() - slab.solid.volumeMm3();
            measured.expected = CSG.faceCoverage(result, z - out * 0.02, shifted(polygons), it.weight).areaMm2 * it.depth;
          }
          if (memoKey) { placements.set(memoKey, measured); if (placements.size > 400) placements.delete(placements.keys().next().value); }
        }
        if (!measured.fits) return false;
        (relief ? slab.adds : slab.cuts).push(cutter || tool());
        slab.placed.push({ polygons: shifted(polygons), grow: it.weight });
        slab.entries.push(entry);
        if (inlay) {
          // Sólido complementario: llena exactamente el hueco, a ras de la cara (misma extrusión, sin volumen compartido).
          entry.inkVolumeMm3 = measured.inkVolumeMm3;
          entry.inlayOverlapMm3 = measured.inlayOverlapMm3;
          (parts.inlays ||= []).push({ id: it.id, face: it.face === 'back' ? 'back' : 'front', color: it.inkColor, solid: prism(polygons, it.depth, 0, it.weight) });
        }
        const actual = Math.abs(measured.change), expected = measured.expected;
        slab.delta += measured.change;
        entry.expectedVolumeMm3 = Number(expected.toFixed(3));
        entry.actualVolumeMm3 = Number(actual.toFixed(3));
        const complete = expected > 0 && Math.abs(actual - expected) <= Math.max(0.05, expected * 0.01);
        entry.status = complete ? 'applied' : 'clipped';
        entry.applied = complete;
        if (!complete) entry.reason = `Solo se fabricarían ${entry.actualVolumeMm3} de ${entry.expectedVolumeMm3} mm³ del texto.`;
        entry.sizeMm = Number(size.toFixed(2));
        entry.y = Number((it.y + dy).toFixed(2));
        entry.moved = dy !== 0;
        const nozzle = Number(state.dfm?.nozzle) || DEFAULT_NOZZLE, textKey = analysisKeyOf(it, nozzle);
        // En el Worker lo no calculado se deja pendiente para no retrasar el sólido.
        if (root.__deferLegibility && !analysisCache.has(textKey)) { analysisRequests.set(textKey, { it, nozzle }); entry.analysisKey = textKey; }
        else applyAnalysis(entry, analyze(CSG, it, nozzle));
        return true;
      };
      // Solo cambia Y si el usuario activó expresamente la búsqueda; X y tamaño permanecen intactos.
      const shifts = [0];
      if (it.auto) for (let k = 1; k <= 45; k++) shifts.push(k, -k);
      const done = shifts.some(dy => attempt(it.size, dy));
      if (!done) Object.assign(entry, crowded(outline(it, it.size)) ? { status: 'incompatible', reason: `Se superpone a otro texto (X = ${it.x} mm, Y = ${it.y} mm, tamaño ${it.size} mm).` }
        : diagnose(CSG, slab.solid, z, out, shifted(outline(it, it.size)), it));
      if (!done) {
        entry.fitSizeMm = fitSize();
        entry.reason += entry.fitSizeMm ? ` Cabría a tamaño ≈ ${entry.fitSizeMm} mm en esta posición (no se cambia solo).` : ' En esta posición no cabe reduciendo el tamaño: muévalo.';
      }
      yield;
    }
    for (const [key, slab] of Object.entries(slabs)) {
      if (!slab.cuts.length && !slab.adds.length) continue;
      const before = parts[key].volumeMm3(), union = list => list.reduce((a, b) => a.union(b));
      if (slab.cuts.length) parts[key] = parts[key].subtract(union(slab.cuts));
      if (slab.adds.length) parts[key] = parts[key].union(union(slab.adds));
      const change = parts[key].volumeMm3() - before;
      if (Math.abs(change - slab.delta) > Math.max(0.1, Math.abs(slab.delta) * 0.01)) {
        for (const entry of slab.entries) Object.assign(entry, { applied: false, status: 'clipped', reason: `La tapa cambia ${change.toFixed(2)} mm³ y los textos piden ${slab.delta.toFixed(2)} mm³.` });
      }
    }
    return report;
  }

  /* Análisis de legibilidad, separado de las booleanas. Depende solo de la forma del texto, no de su posición,
     orientación, cara, color, profundidad ni tipo: se analiza en posición canónica y se reutiliza. */
  const analysisCache = new Map(), analysisRequests = new Map(), placements = new Map();
  const analysisKeyOf = (it, nozzle) => JSON.stringify([it.text, it.font, it.weight, it.size, nozzle, it.layout, it.layout === 'straight' ? 0 : it.radius]);
  const running = new Map();
  // Avanza un paso el análisis de un texto; devuelve el resultado al terminar. Si se interrumpe, se reanuda.
  function step(CSG, it, nozzle, key) {
    let result = analysisCache.get(key);
    if (result) return result;
    let job = running.get(key);
    if (!job) running.set(key, job = legibility(CSG, outline({ ...it, face: 'front', x: 0, y: 0, angle: 0 }, it.size), it.weight, nozzle));
    const next = job.next();
    if (!next.done) return undefined;
    running.delete(key);
    analysisCache.set(key, next.value);
    if (analysisCache.size > 300) analysisCache.delete(analysisCache.keys().next().value);
    return next.value;
  }
  function analyze(CSG, raw, nozzle = DEFAULT_NOZZLE) {
    const it = normalize(raw), key = analysisKeyOf(it, nozzle);
    let result;
    while (!(result = step(CSG, it, nozzle, key)));
    return result;
  }
  function stepAnalysis(CSG, key) {
    const request = analysisRequests.get(key);
    if (!request) return analysisCache.get(key) || null;
    const result = step(CSG, request.it, request.nozzle, key);
    if (result) analysisRequests.delete(key);
    return result;
  }
  // Un resultado reutilizado puede tener ya calculado el análisis que quedó pendiente.
  function refreshAnalysis(entry) { const done = entry.analysisKey && analysisCache.get(entry.analysisKey); if (done) applyAnalysis(entry, done); }
  function applyAnalysis(entry, check) {
    entry.legibility = check.messages;
    entry.recommendedSizeMm = check.recommendedSizeFactor ? Number((entry.sizeMm * check.recommendedSizeFactor).toFixed(1)) : null;
    delete entry.analysisKey;
  }

  // Trazos y huecos más finos que la boquilla, y contraformas (ojos de a, e, o, B…) que se cierran al engrosar.
  // Por pasos (cede antes de cada medida): un texto largo necesita varios segundos en total.
  function* legibility(CSG, polygons, weight, nozzle = DEFAULT_NOZZLE) {
    if (!CSG.sectionMetrics || !polygons.length) return { messages: [], recommendedSizeMm: null };
    const measure = factor => {
      const scaled = factor === 1 ? polygons : polygons.map(poly => poly.map(([x, y]) => [x * factor, y * factor]));
      const m = CSG.sectionMetrics(scaled, weight, nozzle / 2);
      const base = weight ? CSG.sectionMetrics(scaled, 0, nozzle / 2) : m;
      return { m, base };
    };
    const messagesFor = ({ m, base }) => {
      const issues = [];
      if (m.counters < base.counters) issues.push(`se cierran ${base.counters - m.counters} huecos interiores`);
      if (m.thinLossPct > 0.5) issues.push(`trazos finos: ${m.thinLossPct.toFixed(1)} % del área afectada por boquilla de ${nozzle.toFixed(2)} mm`);
      if (m.gapGainPct > 0.5) issues.push(`separaciones estrechas: ${m.gapGainPct.toFixed(1)} % del área afectada por boquilla de ${nozzle.toFixed(2)} mm`);
      return issues;
    };
    const messages = messagesFor(measure(1));
    if (!messages.length) return { messages, recommendedSizeMm: null };
    let high = 1.25;
    for (;;) { yield; if (!(high < 8 && messagesFor(measure(high)).length)) break; high *= 1.5; }
    yield;
    if (messagesFor(measure(high)).length) return { messages, recommendedSizeMm: null };
    let low = 1;
    for (let i = 0; i < 8; i++) {
      yield;
      const mid = (low + high) / 2;
      if (messagesFor(measure(mid)).length) low = mid; else high = mid;
    }
    return { messages, recommendedSizeFactor: high };
  }

  // Probeta: placa pequeña con el mismo motor, para comprobar impreso la legibilidad (tamaño, grosor, grabado/relieve).
  function buildProbe(CSG, THREE, spec = {}) {
    const base = normalize({ font: spec.font, weight: spec.weight, depth: spec.depth, mode: spec.mode });
    const rows = [[2.5, 0], [3, 0], [4, 0], [5, 0], [3, -0.1], [3, 0.1], [3, 0.2]];
    const label = (size, dw) => dw ? `${size} w${dw > 0 ? '+' : ''}${dw} Áéñ` : `${size} QUYCA Aa 0123 Áéñ`;
    const pitch = size => size + 3.2;
    const height = 3 + rows.reduce((h, [size]) => h + pitch(size), 0), width = 72;
    const thickness = base.mode === 'relief' ? 1.6 : Math.max(2.4, base.depth + FLOOR + 0.6);
    const plate = CSG.fromGeometry(new THREE.BoxGeometry(width, height, thickness));
    let y = height / 2 - 1.5;
    const items = rows.map(([size, dw], i) => {
      y -= pitch(size) / 2;
      const item = { ...base, id: 'probe_' + i, face: 'front', layout: 'straight', text: label(size, dw), size, x: 0, y: Number(y.toFixed(2)), weight: clamp(base.weight + dw, -0.3, 0.8) };
      y -= pitch(size) / 2;
      return item;
    });
    const saved = root.__labelReport, savedPreview = root.__labelPreview, parts = { front_shell: plate };
    const report = apply(CSG, { labels: { items } }, { centerX: 0, centerY: 0 }, parts, { front: thickness / 2 });
    root.__labelReport = saved;
    root.__labelPreview = savedPreview;
    // En modo incrustado la probeta son dos sólidos alineados: la placa con huecos y las letras.
    const ink = (parts.inlays || []).map(i => i.solid).reduce((all, s) => all ? all.union(s) : s, null);
    return { solid: parts.front_shell, ink, report, widthMm: width, heightMm: Number(height.toFixed(1)), thicknessMm: thickness };
  }

  /* ---------- plantilla ---------- */
  // Posiciones verificadas contra las tapas reales: centro visible de cada texto, márgenes al borde en mm y
  // alturas como fracción del alto. La pantalla, el anillo LED y los apoyos ocupan el resto.
  function quycaTemplate() { return []; } // versión pública: sin la plantilla de textos de proyectos privados

  // Un proyecto QUYCA que nunca tuvo rótulos (labels sin definir) recibe la plantilla una vez; `labels` queda definido.
  function seedDefault(state, env) {
    if (state.labels !== undefined || !/quyca/i.test(String(state.projectName || '')) || !env) return false;
    state.labels = { items: quycaTemplate(state, env), seeded: 'quyca' };
    return true;
  }

  // Letras incrustadas: una malla por texto y, para fabricar, una pieza por cara y color. Los textos no comparten
  // volumen (se verifica al colocarlos), así que agrupar es concatenar mallas: cambiar un color no repite booleanas.
  function inlayParts(THREE, faces, parts) {
    const inks = root.__labelInks = (faces.inlays || []).map(i => ({ id: i.id, face: i.face, host: i.face === 'back' ? 'back_cover' : 'front_shell', color: i.color,
      name: `Letras ${i.face === 'back' ? 'trasera' : 'frontal'} ${i.color.toUpperCase()}`, geometry: i.solid.toGeometry() }));
    regroupInks(THREE, parts, inks);
  }

  function mergeGeometries(THREE, list) {
    if (list.length === 1) return list[0];
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const data = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
      let at = 0;
      for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      merged.setAttribute(name, new THREE.BufferAttribute(data, 3));
    }
    Object.assign(merged.userData, list[0].userData);
    return merged;
  }

  // Sustituye en `parts` las piezas de letras según los colores actuales. Devuelve null si nada cambia.
  function regroupInks(THREE, parts, inks) {
    const groups = new Map();
    for (const ink of inks) {
      const k = ink.face + '|' + ink.color.toLowerCase();
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ink);
    }
    const signature = list => list.map(p => `${p.id}:${p.members}`).join(';');
    const old = parts.filter(p => p.textInk);
    const wanted = [...groups.values()].map(list => ({ id: `ink_${list[0].face}_${list[0].color.slice(1).toLowerCase()}`, members: list.map(i => i.id).join(','), list }));
    if (signature(old) === signature(wanted)) return null;
    const added = wanted.map(({ id, members, list }) => {
      const { face, color, host } = list[0], hostPart = parts.find(p => p.id === host);
      return {
        id, members, textInk: true, name: `Letras ${face === 'back' ? 'trasera' : 'frontal'} ${color.toUpperCase()}`,
        purpose: 'Texto incrustado a ras: se imprime en otro color y encaja en el hueco de la tapa',
        geometry: mergeGeometries(THREE, list.map(i => i.geometry)), color, opacity: 1, ink: true, host,
        explodeDir: hostPart ? hostPart.explodeDir.clone() : new THREE.Vector3(0, 0, face === 'back' ? -32 : 28)
      };
    });
    const at = old.length ? parts.indexOf(old[0]) : parts.length;
    for (const p of old) parts.splice(parts.indexOf(p), 1);
    parts.splice(at, 0, ...added);
    return { removed: old, added };
  }

  /* ---------- panel ---------- */
  let selectedId = null;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  // api: { state, edit(mutator) }
  function renderCard(api) {
    const card = typeof document !== 'undefined' && document.getElementById('label-card');
    if (!card) return;
    const items = (api.state.labels?.items || []).map(normalize);
    for (const raw of (api.state.labels?.items || [])) if (raw.autoConfirmed !== true) { raw.auto = false; raw.autoConfirmed = false; }
    const current = items.find(i => i.id === selectedId) || items[0];
    selectedId = current?.id ?? null;
    const status = new Map((root.__labelReport || []).map(r => [r.id, r]));
    const traced = new Map((root.App?.__body01?.getTextManifest?.() || manifest(api.state.labels?.items, root.__labelReport)).map(t => [t.id, t]));
    const badge = i => { const t = traced.get(i.id); return t ? `<div class="text-[9px] font-semibold ${t.status === 'applied' ? 'text-emerald-400' : t.status === 'excluded' || t.status === 'pending' ? 'opacity-70' : 'text-carmesi'}">${STATUS_LABEL[t.status]}</div>` : ''; };
    const note = i => {
      const t = traced.get(i.id), r = status.get(i.id);
      if (!t || t.status === 'excluded' || t.status === 'pending') return '';
      if (t.status !== 'applied') return t.reason;
      if (!r) return '';
      return [r.moved ? `Búsqueda solicitada: colocado en Y = ${r.y} mm` : '',
        ...(r.legibility || []).map(t => 'Legibilidad: ' + t),
        r.recommendedSizeMm ? `Tamaño orientativo: ${r.recommendedSizeMm} mm; confirma el ajuste en la superficie` : ''].filter(Boolean).join('. ');
    };
    const number = (key, label, step) => `<label class="text-[9px] opacity-75">${label}<input type="number" step="${step}" data-label="${key}" value="${current[key]}" class="cad-input mt-0.5" /></label>`;
    const select = (key, label, options) => `<label class="text-[9px] opacity-75">${label}<select data-label="${key}" class="cad-input mt-0.5">${options.map(([v, t]) => `<option value="${v}" ${current[key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    // Colores de cada pieza que lleva texto: los mismos `style.*Color` que ya usa la vista 3D y el JSON.
    const ids = new Set(api.parts || []);
    const covers = [['shellColor', 'Tapa frontal', '#F5F4EF', true], ['centerColor', 'Cuerpo central', '#64748B', ids.has('center_body')], ['backColor', 'Tapa trasera', '#1E293B', true]].filter(c => c[3]);
    const coverColors = `<div class="grid grid-cols-${covers.length} gap-1.5">${covers.map(([key, label, fallback]) => `
        <label class="text-[9px] opacity-75">${label}<input type="color" data-style="${key}" value="${api.state.style?.[key] || fallback}" class="cad-input mt-0.5 h-7 p-0.5" /></label>`).join('')}</div>`;
    card.innerHTML = `
      <div class="card-surface border rounded-lg p-2.5 space-y-2">
        <div class="text-[10px] font-bold uppercase tracking-wider text-cian">Texto en las tapas</div>
        <div class="grid grid-cols-2 gap-1.5">
          <button type="button" data-label-action="add" class="py-1.5 rounded border border-current/20 text-[10px]">+ Texto</button>
          <button type="button" data-label-action="arrange" class="col-span-2 py-1.5 rounded border border-current/20 text-[10px]" title="Coloca los textos de la plantilla en posiciones pensadas para esta carcasa. No cambia contenido ni color. Se puede deshacer">Proponer disposición para esta carcasa</button>
          <button type="button" data-label-action="multicolor" class="col-span-2 py-1.5 rounded border border-current/20 text-[10px]" title="Conserva la exportación STL multicolor en ZIP">Exportar STL multicolor (ZIP)</button>
          <button type="button" data-label-action="multicolor-3mf" class="col-span-2 py-1.5 rounded border border-current/20 text-[10px]" title="Descarga un ZIP con un .3mf por tapa (carpeta 3MF/). Requiere textos con Tipo = Incrustado a ras">Exportar 3MF multicolor (ZIP)</button>
          <button type="button" data-label-action="probe" class="col-span-2 py-1.5 rounded border border-current/20 text-[10px]" title="Placa pequeña (STL) con tamaños y grosores para comprobar la legibilidad impresa">Probeta de texto (STL)</button>
        </div>
        ${coverColors}
        ${items.map(i => `
          <div class="flex items-center gap-1.5 p-1.5 rounded border ${i.id === selectedId ? 'border-cian bg-cian/15' : 'border-current/15'}">
            <button type="button" data-label-select="${esc(i.id)}" class="flex-1 min-w-0 text-left">
              <div class="truncate text-[10px] font-semibold">${i.face === 'back' ? 'Trasera' : 'Frontal'} · ${esc(i.text)}</div>
              ${badge(i)}
              ${note(i) ? `<div class="text-[9px] leading-snug text-amber-400">${esc(note(i))}</div>` : ''}
            </button>
            <button type="button" data-label-remove="${esc(i.id)}" class="px-1 hover:text-carmesi" title="Quitar">✕</button>
          </div>`).join('')}
        ${current ? `
          <label class="block text-[9px] opacity-75">Contenido<input type="text" maxlength="80" data-label="text" value="${esc(current.text)}" class="cad-input mt-0.5" /></label>
          <div class="grid grid-cols-2 gap-1.5">
            ${select('face', 'Cara', [['front', 'Frontal'], ['back', 'Trasera']])}
            ${select('font', 'Fuente', FONTS)}
            ${select('layout', 'Trazado', [['straight', 'Recto'], ['arcTop', 'Arco superior'], ['arcBottom', 'Arco inferior']])}
            ${select('mode', 'Tipo', [['engrave', 'Grabado'], ['relief', 'Relieve'], ['inlay', 'Incrustado a ras']])}
            <label class="text-[9px] opacity-75">Color del rótulo (incrustado)<input type="color" data-label="inkColor" value="${current.inkColor}" class="cad-input mt-0.5 h-7 p-0.5" ${current.mode === 'inlay' ? '' : 'title="Solo se usa en el modo incrustado"'} /></label>
            ${number('depth', 'Profundidad / alto mm', 0.1)}
            ${number('size', 'Tamaño proporcional · altura mm', 0.1)}
            ${number('weight', 'Grosor: ajuste por lado mm', 0.05)}
            ${number('angle', 'Orientación °', 5)}
            ${number('x', 'X mm', 0.1)}
            ${number('y', 'Y mm', 0.1)}
            ${number('radius', 'Radio del arco mm', 0.5)}
            <label class="flex items-center gap-1 text-[9px]"><input type="checkbox" data-label="enabled" ${current.enabled ? 'checked' : ''} class="accent-cian" />Incluir</label>
            <label class="flex items-center gap-1 text-[9px]" title="Búsqueda voluntaria: conserva tamaño y X; puede desplazar el texto verticalmente"><input type="checkbox" data-label="auto" ${current.auto ? 'checked' : ''} class="accent-cian" />Buscar hueco libre</label>
          </div>` : ''}
      </div>`;

    const list = n => ((n.labels ||= {}).items ||= []);
    card.onclick = e => {
      const action = e.target.closest('[data-label-action]')?.dataset.labelAction;
      const pick = e.target.closest('[data-label-select]')?.dataset.labelSelect;
      const remove = e.target.closest('[data-label-remove]')?.dataset.labelRemove;
      if (action === 'template') api.edit(n => {
        n.labels = { items: quycaTemplate(n, root.App.__body01.getEnv()) };
        // Retenedores del anillo LED: se reponen los de la plantilla y se respetan los demás soportes.
        const others = (n.screwlessMounts || []).filter(m => !String(m.id).startsWith('quyca_ret_'));
        const ring = n.components.some(c => c.type === 'led_ring' && c.active !== false);
        n.screwlessMounts = ring ? [...others, ...root.ScrewlessMounts.quycaLedRetainers()] : others;
      });
      else if (action === 'arrange') api.edit(n => arrange(n, root.App.__body01.getEnv()));
      else if (action === 'probe') {
        const cur = items.find(i => i.id === selectedId) || DEFAULTS;
        const r = root.App.downloadTextProbe({ font: cur.font, weight: cur.weight, depth: cur.depth, mode: cur.mode });
        if (r && root.App.toast) root.App.toast(`Probeta descargada: ${r.report.filter(x => x.applied).length}/${r.report.length} líneas`, 'ok');
      } else if (action === 'multicolor') { root.App.exportMulticolorZIP();
      } else if (action === 'multicolor-3mf') { root.App.exportMulticolor3MFZIP();
      } else if (action === 'add') api.edit(n => { selectedId = `txt_${Date.now().toString(36)}`; list(n).push({ ...DEFAULTS, id: selectedId }); });
      else if (remove) api.edit(n => { n.labels.items = list(n).filter(i => i.id !== remove); });
      else if (pick) { selectedId = pick; renderCard(api); }
    };
    card.onchange = e => {
      const t = e.target, key = t.dataset.label;
      if (t.dataset.style) { api.edit(n => { (n.style ||= {})[t.dataset.style] = t.value; }); return; }
      if (!key) return;
      api.edit(n => {
        const it = list(n).find(i => i.id === selectedId);
        if (it) {
          it[key] = t.type === 'checkbox' ? t.checked : (t.type === 'number' || t.type === 'range') ? Number(t.value) : t.value;
          if (key === 'auto') it.autoConfirmed = true;
        }
      });
    };
    card.oninput = e => {
      const t=e.target,key=t.dataset.label;
      if(!key||!['text','number'].includes(t.type))return;
      const value=(t.type==='number'||t.type==='range')?Number(t.value):t.value;
      if((t.type==='number'||t.type==='range')&&!Number.isFinite(value))return;
      api.previewLabel?.(selectedId,key,value);
    };
  }

  root.TextLabels = { migrate, toLegacy, syncLayout, arrange, proposeLayout, refreshAnalysis, regroupInks, analyze, stepAnalysis, applyAnalysis, manifest, validationChecks, STATUS_LABEL, arrangeHint, apply, applySteps, inlayParts, seedDefault, quycaTemplate, renderCard, buildProbe, normalize, outline, FONTS };
})(typeof window !== 'undefined' ? window : globalThis);
