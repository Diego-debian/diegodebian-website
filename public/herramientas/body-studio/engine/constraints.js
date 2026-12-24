/* PREVENTIVE-CONSTRAINTS-01: evaluación previa de un diseño, sin construir geometría.
   No copia fórmulas: llama a las mismas funciones que usa el constructor (rebuild01-core.js) sobre una copia del proyecto.
   Una incidencia «definitive» es segura antes de construir. Las demás (interferencias y contorno de los imanes dependen de la
   forma real) las decide la construcción, para no rechazar nunca un diseño que sí se puede fabricar. */
(function (root) {
  'use strict';
  const EPS = 1e-6;
  const AXES = [['width', 'Ancho', 'totalOuterW'], ['height', 'Alto', 'totalOuterH'], ['depth', 'Profundidad', 'totalOuterD']];
  const copy = state => JSON.parse(JSON.stringify(state, (k, v) => (k === 'importedGeometry' ? undefined : v)));
  const ceil = (n, d) => Math.ceil(n * 10 ** d - EPS) / 10 ** d;
  const floor = (n, d) => Math.floor(n * 10 ** d + EPS) / 10 ** d;

  function create({ THREE, getComponentBounds }) {
    const core = () => root.Rebuild01Core;
    const envelope = state => core().computeEnvelopeWithValidation(state, getComponentBounds);
    const isMagnetic = s => s.enclosure?.enclosureType !== 'circular_threaded' && s.squareClosure?.mode === 'magnets';

    // Envolvente que pedirían los componentes: la misma función, en modo automático.
    function minimums(state) {
      const auto = copy(state);
      auto.enclosure.sizeMode = 'auto';
      const env = envelope(auto);
      return Object.fromEntries(AXES.map(([key, , total]) => [key, env[total]]));
    }

    function evaluate(input) {
      const state = copy(input), issues = [];
      let env = null;
      try {
        env = envelope(state);
      } catch (error) {
        const message = String(error.message || error);
        if (!message.startsWith('Conflicto dimensional:')) issues.push({ key: 'envelope', definitive: true, message });
        else {
          const min = minimums(input);
          for (const [key, name] of AXES) {
            if (!message.includes(`${name} ${Number(state.enclosure[key]).toFixed(2)} mm`)) continue;
            issues.push({ key: 'dim:' + key, definitive: true, kind: 'dimension', axis: key, name, value: Number(state.enclosure[key]), min: ceil(min[key], 2), suggested: ceil(min[key], 1), message });
          }
        }
      }
      // Los imanes se miden sobre la carcasa pedida aunque las medidas aún no alcancen: así las dos causas se ven a la vez.
      if (isMagnetic(state)) {
        const probe = copy(state);
        if (!env) {
          const min = minimums(input);
          for (const [key] of AXES) probe.enclosure[key] = Math.max(Number(probe.enclosure[key]), ceil(min[key], 2));
          try { env = envelope(probe); } catch (e) { env = null; }
        }
        if (env) {
          const report = core().evaluateMagnetSet(probe, env, getComponentBounds, THREE, () => true);
          const dimensional = issues.length > 0;
          for (const text of report.issues) {
            const id = /^Imán (\d+)/.exec(text)?.[1] || 'set';
            const type = /no se une a la pared/.test(text) ? 'attach' : /interfiere|sobresale|contorno/.test(text) ? 'clash' : /solapa/.test(text) ? 'overlap' : 'value';
            if (dimensional && type !== 'attach') continue;
            issues.push({ key: `magnet:${id}:${type}`, kind: 'magnets', type, definitive: type !== 'clash', message: text });
          }
        }
      }
      return { ok: !issues.some(i => i.definitive), issues };
    }

    const definitive = state => evaluate(state).issues.filter(i => i.definitive);

    // Frase única para el aviso: el mismo texto que daría el constructor.
    function message(issues) {
      const dim = issues.find(i => i.kind === 'dimension');
      if (dim) return dim.message;
      const magnets = issues.filter(i => i.kind === 'magnets');
      if (magnets.length) return 'Cierre magnético: ' + magnets.map(i => i.message).join(' ');
      return issues.map(i => i.message).join(' ');
    }

    /* ---------- Límites dinámicos ---------- */
    const PARAMS = {
      width: { get: s => s.enclosure.width, set: (s, v) => { s.enclosure.width = v; }, range: [20, 200] },
      height: { get: s => s.enclosure.height, set: (s, v) => { s.enclosure.height = v; }, range: [20, 200] },
      depth: { get: s => s.enclosure.depth, set: (s, v) => { s.enclosure.depth = v; }, range: [20, 200] },
      wall: { get: s => s.dfm.wallThickness, set: (s, v) => { s.dfm.wallThickness = v; }, range: [1.2, 6] }
    };

    // Límites alrededor del valor actual, buscados con la propia evaluación. null = sin restricción conocida en ese lado.
    function limits(state) {
      const out = {};
      if (state.enclosure?.sizeMode !== 'explicit') return out;
      const base = copy(state);
      const valid = (key, value) => { const next = copy(base); PARAMS[key].set(next, value); return !definitive(next).length; };
      const current = !definitive(base).length;
      const min = minimums(base);
      for (const [key, { get, range }] of Object.entries(PARAMS)) {
        const value = Number(get(base));
        let lo = null, hi = null;
        if (key !== 'wall') lo = ceil(min[key], 2);
        if (current) {
          const edge = end => {
            if (valid(key, end)) return null;
            let good = value, bad = end;
            for (let n = 0; n < 14; n++) { const mid = (good + bad) / 2; if (valid(key, mid)) good = mid; else bad = mid; }
            return good;
          };
          const top = edge(range[1]);
          if (top !== null) hi = Math.max(floor(top, key === 'wall' ? 2 : 1), Math.min(value, floor(top, 2)));
          if (key === 'wall') { const bottom = edge(range[0]); if (bottom !== null) lo = Math.min(ceil(bottom, 2), value); }
        }
        out[key] = { lo, hi };
      }
      return out;
    }

    /* ---------- Por qué un control no puede seguir ---------- */
    // Componentes que sobresalen del interior mínimo en ese eje (los mismos márgenes que usa el constructor).
    const BASE = { width: ['minX', -24, 'maxX', 24], height: ['minY', 4, 'maxY', 48], depth: ['minZ', -18, 'maxZ', 19] };
    function cause(state, axes) {
      const names = new Set();
      for (const c of state.components || []) {
        if (c.active === false) continue;
        const b = getComponentBounds(c);
        for (const axis of axes) {
          const [lo, min, hi, max] = BASE[axis] || [];
          if (lo && (b[lo] < min || b[hi] > max) && !(axis === 'depth' && c.type === 'led_ring')) names.add(c.name || c.type);
        }
      }
      return names.size ? 'los componentes (' + [...names].join(', ') + ')' : 'el interior mínimo de la carcasa para la electrónica';
    }

    const SUBJECT = { width: ['El ancho', 'ancho'], height: ['El alto', 'alto'], depth: ['La profundidad', 'profundidad'], wall: ['La pared', 'pared'] };

    /* Qué impide dar el siguiente paso desde el valor actual. null = no lo impide el diseño (sería el tope del control).
       Cuando ajustar otras medidas lo permite, devuelve además la acción exacta; nunca la aplica. */
    function explain(input, key, dir, step, limit) {
      const state = copy(input), { get, set, range } = PARAMS[key];
      const target = Math.round((Number(get(state)) + dir * step) * 100) / 100;
      if (target < range[0] || target > range[1]) return null;
      const next = copy(state);
      set(next, target);
      const issues = definitive(next);
      if (!issues.length) return null;
      const dims = issues.filter(i => i.kind === 'dimension'), magnets = issues.filter(i => i.kind === 'magnets');
      const own = dims.some(d => d.axis === key);
      const others = dims.filter(d => d.axis !== key);
      const head = `${SUBJECT[key][0]} no puede ${dir > 0 ? 'pasar' : 'bajar'} de ${Number(Number(limit ?? get(state)).toFixed(2))} mm`;
      let why;
      if (own) why = `lo exige ${cause(state, [key])}, con pared de ${state.dfm.wallThickness} mm.`;
      else if (others.length) why = `con ${target} mm harían falta ${others.map(d => `${SUBJECT[d.axis][1]} ${d.suggested} mm (ahora ${d.value})`).join(' y ')}, por ${cause(state, others.map(d => d.axis))}.`;
      else if (magnets.some(i => i.type === 'attach')) why = 'los imanes dejarían de tocar la pared.';
      else if (magnets.length) why = 'los imanes no quedarían bien colocados.';
      else why = issues[0].message;
      const out = { text: head + ': ' + why, label: null, mutate: null };
      if (own) return out;
      const fixed = copy(next);
      for (const d of others) fixed.enclosure[d.axis] = d.suggested;
      const positions = magnets.length ? relocate(fixed) : null;
      if (positions) fixed.squareClosure.magnets.positions = positions;
      if (definitive(fixed).length) return out;
      out.label = `Aplicar ${SUBJECT[key][1]} ${target} mm` + (others.length ? ` con ${others.map(d => `${SUBJECT[d.axis][1]} ${d.suggested} mm`).join(' y ')}` : '') + (positions ? ' y recolocar imanes' : '');
      out.mutate = n => {
        set(n, target);
        for (const d of others) { n.enclosure.sizeMode = 'explicit'; n.enclosure[d.axis] = d.suggested; }
        if (positions) n.squareClosure.magnets.positions = structuredClone(positions);
      };
      return out;
    }

    /* ---------- Imanes: recolocación explícita ---------- */
    function footprint(magnets, dfm) {
      const wall = Math.max(0.8, Number(dfm.nozzle || 0.4) * 2), extra = Number(magnets.clearanceMm) + wall;
      const w = magnets.shape === 'round' ? Number(magnets.diameterMm) : Number(magnets.widthMm);
      const h = magnets.shape === 'rectangular' ? Number(magnets.lengthMm) : w;
      return { halfX: w / 2 + extra, halfY: h / 2 + extra };
    }

    // Disposición inicial de `count` imanes pegados a las paredes laterales.
    function magnetLayout(count, env, magnets, dfm) {
      const { halfX, halfY } = footprint(magnets, dfm);
      const x = env.outerW / 2 - halfX, yMin = halfY + 3, yMax = env.topY - halfY - 3;
      const sideYs = n => Array.from({ length: n }, (_, i) => Number((n === 1 ? env.centerY : yMin + (i + 1) * (yMax - yMin) / (n + 1)).toFixed(1)));
      const left = sideYs(Math.ceil(count / 2)), right = sideYs(Math.floor(count / 2)), positions = [];
      for (let i = 0; i < Math.max(left.length, right.length); i++) {
        if (left[i] !== undefined) positions.push({ id: `magnet_${positions.length + 1}`, x: Number((env.centerX - x).toFixed(1)), y: left[i], rotationDeg: 0 });
        if (right[i] !== undefined) positions.push({ id: `magnet_${positions.length + 1}`, x: Number((env.centerX + x).toFixed(1)), y: right[i], rotationDeg: 0 });
      }
      return positions;
    }

    /* Devuelve las posiciones propuestas (o null). Primero mueve solo en horizontal los imanes sueltos, conservando su lado y
       su altura; si no basta, reparte la disposición inicial. Nunca modifica el proyecto recibido. */
    function relocate(input) {
      if (!isMagnetic(input)) return null;
      const probe = copy(input), min = minimums(input);
      for (const [key] of AXES) if (probe.enclosure.sizeMode === 'explicit') probe.enclosure[key] = Math.max(Number(probe.enclosure[key]), ceil(min[key], 2));
      const env = envelope(probe), magnets = probe.squareClosure.magnets;
      const loose = new Set(evaluate(probe).issues.filter(i => i.type === 'attach').map(i => Number(/^magnet:(\d+)/.exec(i.key)?.[1]) - 1));
      const fits = positions => { const next = copy(probe); next.squareClosure.magnets.positions = positions; return !definitive(next).some(i => i.kind === 'magnets'); };
      const { halfX } = footprint(magnets, probe.dfm);
      const moved = magnets.positions.map((p, i) => loose.has(i)
        ? { ...p, x: Number((env.centerX + (p.x < env.centerX ? -1 : 1) * floor(env.outerW / 2 - halfX, 1)).toFixed(1)) } : { ...p });
      if (fits(moved)) return moved;
      const spread = magnetLayout(magnets.positions.length, env, magnets, probe.dfm);
      return fits(spread) ? spread : null;
    }

    // Cambiar a tornillos, conservando las posiciones de los imanes por si se vuelve.
    function useScrews(state) {
      const closure = state.squareClosure;
      closure.mode = 'screws';
      if (Array.isArray(closure.savedScrewJoints) && closure.savedScrewJoints.length) state.joints = structuredClone(closure.savedScrewJoints);
      else { delete state.joints; core().ensureRebuildState(state); }
    }

    return { evaluate, definitive, message, limits, explain, minimums, magnetLayout, relocate, useScrews };
  }

  /* ---------- Cambios pendientes: lista de [ruta, valor] que se puede volver a aplicar sobre el proyecto ---------- */
  function diff(before, after, path = [], out = []) {
    const object = v => v !== null && typeof v === 'object';
    if (object(before) && object(after) && Array.isArray(before) === Array.isArray(after) && (!Array.isArray(before) || before.length === after.length)) {
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) diff(before[key], after[key], [...path, key], out);
    } else if (JSON.stringify(before) !== JSON.stringify(after)) out.push([path, after === undefined ? undefined : structuredClone(after)]);
    return out;
  }

  function apply(state, changes) {
    for (const [path, value] of changes) {
      let node = state;
      for (const key of path.slice(0, -1)) node = node[key] ??= {};
      if (value === undefined) delete node[path[path.length - 1]];
      else node[path[path.length - 1]] = structuredClone(value);
    }
  }

  root.DDConstraints = { create, diff, apply };
})(typeof window !== 'undefined' ? window : globalThis);
