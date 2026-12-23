/* BODY-02B — Adaptador de motor geométrico. Único archivo que conoce Manifold.
 * Contrato que usa el constructor (idéntico al de CSGEngine):
 *   CSG.fromGeometry(geometry, matrix?) -> Solid;  Solid.union|subtract|intersect(Solid) -> Solid;  Solid.toGeometry()
 * Además: ready(), scope(fn), validate(geometry, nombre), nativeMesh(geometry), liveCount().
 * Unidades: mm. Sin cambios de ejes ni de orientación (caras exteriores antihorarias, como Three.js).
 * No hay caída automática a BSP: el motor es el que se pidió o se lanza un error.
 */
(function (root) {
  'use strict';

  // Soldadura de costuras de las primitivas Three (vértices duplicados por cara/UV). ~2,6 ULP float32 a 60 mm.
  const WELD_TOLERANCE_MM = 1e-5;
  // Las booleanas pueden dejar triángulos sin área que, al soldar por posición (STL, laminador), aparecen como
  // aristas no-manifold. Solo en ese caso se colapsan (1 µm, muy por debajo de cualquier cota fabricable): una malla sana
  // no se toca, porque las superficies que coinciden entre piezas deben seguir coincidiendo exactamente.
  const SIMPLIFY_MM = 1e-3;
  const MANIFOLD_ID = 'manifold-3d@3.5.5';
  const BSP_ID = 'bsp-csg-original';

  class GeometryEngineError extends Error {
    // kind: ENGINE_INIT | ENGINE_NOT_READY | INPUT_INVALID | BOOLEAN | CONVERSION | MEMORY
    constructor(kind, message, detail) {
      super(`[${kind}] ${message}`);
      this.name = 'GeometryEngineError';
      this.kind = kind;
      this.detail = detail || null;
    }
  }
  const classify = (kind, what, e) => {
    if (e instanceof GeometryEngineError) return e;
    const text = String((e && e.message) || e);
    return new GeometryEngineError(/memory|OOM|Aborted|ResultTooLarge/i.test(text) ? 'MEMORY' : kind, `${what}: ${text}`, e && e.code);
  };

  // ¿Quedan aristas sin exactamente dos caras al identificar los vértices por su posición?
  function pinched(mesh) {
    const { numProp: stride, vertProperties: vp, triVerts: tv, numVert } = mesh, ids = new Map(), id = new Array(numVert), edges = new Map();
    for (let v = 0; v < numVert; v++) {
      const key = `${vp[v * stride]},${vp[v * stride + 1]},${vp[v * stride + 2]}`;
      let n = ids.get(key);
      if (n === undefined) ids.set(key, n = ids.size);
      id[v] = n;
    }
    for (let t = 0; t < tv.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = id[tv[t + e]], b = id[tv[t + (e + 1) % 3]], key = a < b ? a * numVert + b : b * numVert + a;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
    for (const uses of edges.values()) if (uses !== 2) return true;
    return false;
  }

  // Triángulos de una BufferGeometry -> malla indexada validada. No modifica la geometría recibida.
  function toIndexedInput(THREE, geometry, matrix) {
    const fail = (msg, detail) => { throw new GeometryEngineError('INPUT_INVALID', `${(geometry && geometry.type) || 'geometría'}: ${msg}`, detail); };
    const attr = geometry && geometry.attributes && geometry.attributes.position;
    if (!attr || !attr.count) fail('sin posiciones');
    const index = geometry.index;
    const corners = index ? index.count : attr.count;
    if (corners % 3) fail(`${corners} vértices no forman triángulos`);

    const point = new THREE.Vector3();
    const positions = [], grid = new Map(), cell = WELD_TOLERANCE_MM * 4, tol2 = WELD_TOLERANCE_MM ** 2;
    // Solo se consultan las celdas que pueden contener un vértice a menos de la tolerancia (casi siempre una),
    // en el mismo orden que antes: mismo resultado sin construir 27 claves por vértice.
    const reach = WELD_TOLERANCE_MM * 1.01;
    const weld = (x, y, z) => {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      const x1 = Math.floor((x + reach) / cell), y1 = Math.floor((y + reach) / cell), z1 = Math.floor((z + reach) / cell);
      for (let a = Math.floor((x - reach) / cell); a <= x1; a++) for (let b = Math.floor((y - reach) / cell); b <= y1; b++) for (let c = Math.floor((z - reach) / cell); c <= z1; c++) {
        const bucket = grid.get(`${a},${b},${c}`);
        if (!bucket) continue;
        for (const i of bucket) {
          const dx = positions[i * 3] - x, dy = positions[i * 3 + 1] - y, dz = positions[i * 3 + 2] - z;
          if (dx * dx + dy * dy + dz * dz <= tol2) return i;
        }
      }
      const key = `${cx},${cy},${cz}`, id = positions.length / 3;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(id);
      positions.push(x, y, z);
      return id;
    };

    const ids = new Array(corners);
    for (let i = 0; i < corners; i++) {
      const v = index ? index.getX(i) : i;
      if (!(v >= 0 && v < attr.count)) fail(`índice ${v} fuera de rango (0..${attr.count - 1})`);
      point.set(attr.getX(v), attr.getY(v), attr.getZ(v));
      if (matrix) point.applyMatrix4(matrix);
      // misma precisión que Three.js al aplicar la matriz sobre un Float32BufferAttribute
      const x = Math.fround(point.x), y = Math.fround(point.y), z = Math.fround(point.z);
      if (!Number.isFinite(x + y + z)) fail('coordenada no finita');
      ids[i] = weld(x, y, z);
    }

    const mirrored = matrix ? matrix.determinant() < 0 : false; // un espejo invierte el sentido de las caras
    const triangles = [], edges = new Map(), faces = new Set();
    let collapsed = 0, duplicates = 0, volume6 = 0;
    const span = positions.length / 3; // arista dirigida u>v como número, sin crear cadenas
    for (let i = 0; i < corners; i += 3) {
      const a = ids[i], b = ids[mirrored ? i + 2 : i + 1], c = ids[mirrored ? i + 1 : i + 2];
      if (a === b || b === c || a === c) { collapsed++; continue; } // área nula por definición (p. ej. ápice de cono)
      const key = [a, b, c].sort((m, n) => m - n).join();
      if (faces.has(key)) duplicates++;
      faces.add(key);
      for (const key of [a * span + b, b * span + c, c * span + a]) edges.set(key, (edges.get(key) || 0) + 1);
      triangles.push(a, b, c);
      const p = positions, ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2], qx = p[c * 3], qy = p[c * 3 + 1], qz = p[c * 3 + 2];
      volume6 += ax * (by * qz - bz * qy) + ay * (bz * qx - bx * qz) + az * (bx * qy - by * qx);
    }
    let unpaired = 0, repeated = 0;
    for (const [k, n] of edges) {
      const u = Math.floor(k / span), v = k % span;
      if (n > 1) repeated++;
      if ((edges.get(v * span + u) || 0) !== n) unpaired++;
    }
    const detail = { triangles: triangles.length / 3, collapsed, duplicates, unpairedEdges: unpaired, repeatedEdges: repeated, volume: volume6 / 6 };
    if (!triangles.length) fail('todos los triángulos son degenerados', detail);
    if (duplicates) fail(`${duplicates} caras duplicadas`, detail);
    if (unpaired || repeated) fail(`no es una superficie cerrada y orientada (${unpaired} aristas sin pareja, ${repeated} repetidas)`, detail);
    if (!(volume6 > 0)) fail('volumen no positivo (caras invertidas)', detail);
    return { positions: Float32Array.from(positions), triangles: Uint32Array.from(triangles), detail };
  }

  // Validador de fabricación, independiente del motor: conectividad por posición float32 exacta (la del STL).
  function validateExact(geometry, name) {
    const attr = geometry && geometry.attributes && geometry.attributes.position;
    const empty = { name, passed: false, triangles: 0, volumeCm3: 0, openEdges: 0, nonManifoldEdges: 0, nonManifoldVertices: 0, orientationEdges: 0, degenerateTris: 0, bodies: 0, bbox: { x: 0, y: 0, z: 0 }, issues: ['Geometría vacía'] };
    if (!attr || attr.count < 3) return empty;
    const map = new Map(), V = [], edges = new Map(), links = [], parent = [];
    const find = x => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
    const id = i => {
      const x = Math.fround(attr.getX(i)), y = Math.fround(attr.getY(i)), z = Math.fround(attr.getZ(i)), k = `${x},${y},${z}`;
      let v = map.get(k);
      if (v === undefined) { map.set(k, v = V.length); V.push([x, y, z]); links.push([]); }
      return v;
    };
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    let volume6 = 0, degenerate = 0, faces = 0;
    const solid = [];
    for (let i = 0; i + 2 < attr.count; i += 3) {
      const f = [id(i), id(i + 1), id(i + 2)], [a, b, c] = f.map(v => V[v]);
      faces++;
      volume6 += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
      if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) { degenerate++; continue; }
      solid.push(f);
      for (let e = 0; e < 3; e++) {
        const u = f[e], v = f[(e + 1) % 3], k = u < v ? `${u}_${v}` : `${v}_${u}`;
        let r = edges.get(k);
        if (!r) edges.set(k, r = { n: 0, d: 0, face: solid.length - 1 });
        else r.other = true;
        r.n++; r.d += u < v ? 1 : -1;
        links[u].push([v, f[(e + 2) % 3]]);
      }
    }
    let open = 0, nonManifold = 0, orientation = 0;
    for (const r of edges.values()) { if (r.n === 1) open++; else if (r.n > 2) nonManifold++; else if (r.d !== 0) orientation++; }
    // cuerpos: caras unidas por arista
    solid.forEach((_, i) => parent.push(i));
    solid.forEach((f, i) => { for (let e = 0; e < 3; e++) { const u = f[e], v = f[(e + 1) % 3]; parent[find(i)] = find(edges.get(u < v ? `${u}_${v}` : `${v}_${u}`).face); } });
    const bodies = new Set(solid.map((_, i) => find(i))).size;
    // vértices no-manifold: más de un abanico alrededor del vértice
    let nonManifoldVertices = 0;
    for (const link of links) {
      const p = new Map(), root = x => { if (!p.has(x)) p.set(x, x); while (p.get(x) !== x) x = p.get(x); return x; };
      for (const [a, b] of link) p.set(root(a), root(b));
      if (new Set([...p.keys()].map(root)).size > 1) nonManifoldVertices++;
    }
    const volumeCm3 = volume6 / 6000;
    const bbox = { x: +(max[0] - min[0]).toFixed(2), y: +(max[1] - min[1]).toFixed(2), z: +(max[2] - min[2]).toFixed(2) };
    const issues = [];
    if (volumeCm3 <= 0.01) issues.push(`Volumen no positivo o despreciable (${volumeCm3.toFixed(4)} cm³)`);
    if (open) issues.push(`${open} aristas abiertas`);
    if (nonManifold) issues.push(`${nonManifold} aristas no-manifold (contacto o solape)`);
    if (nonManifoldVertices) issues.push(`${nonManifoldVertices} vértices de contacto no-manifold`);
    if (orientation) issues.push(`${orientation} aristas con orientación inconsistente`);
    if (degenerate) issues.push(`${degenerate} triángulos degenerados`);
    const passed = volumeCm3 > 0.01 && !(open || nonManifold || nonManifoldVertices || orientation || degenerate);
    if (bodies > 1) issues.push(`${bodies} superficies separadas (cuerpos sueltos o cavidades): revisar antes de fabricar`);
    return { name, passed, triangles: faces, volumeCm3: +volumeCm3.toFixed(2), openEdges: open, nonManifoldEdges: nonManifold, nonManifoldVertices, orientationEdges: orientation, degenerateTris: degenerate, bodies, bbox, issues };
  }

  function createGeometryEngine(options) {
    const { THREE, name = 'manifold', bsp, loadWasm } = options || {};

    if (name === 'bsp') {
      if (!bsp) throw new GeometryEngineError('ENGINE_INIT', 'motor BSP no disponible');
      const tag = csg => {
        const wrap = {
          _csg: csg,
          union: o => tag(csg.union(o._csg)), subtract: o => tag(csg.subtract(o._csg)), intersect: o => tag(csg.intersect(o._csg)),
          toGeometry: () => { const g = csg.toGeometry(); g.userData.engine = BSP_ID; return g; }
        };
        return wrap;
      };
      return {
        name, id: BSP_ID, label: 'BSP original', isReady: () => true, ready: async () => {},
        CSG: { fromGeometry: (g, m) => tag(bsp.CSG.fromGeometry(g, m)) },
        scope: fn => fn(), scopeSteps: steps => steps, liveCount: () => 0, validate: (g, n) => bsp.validateGeometry(g, n), nativeMesh: () => null, stats: () => null
      };
    }
    if (name !== 'manifold') throw new GeometryEngineError('ENGINE_INIT', `motor desconocido: "${name}"`);

    let wasm = null, pending = null;
    const scopes = [];
    let live = 0;
    const counters = { created: 0, deleted: 0, deleteErrors: 0 };
    const native = new WeakMap(), inputs = new WeakMap();

    const requireReady = () => { if (!wasm) throw new GeometryEngineError('ENGINE_NOT_READY', 'Manifold todavía no está inicializado'); };
    const requireScope = () => { if (!scopes.length) throw new GeometryEngineError('MEMORY', 'operación fuera de scope(): los objetos WASM no se liberarían'); };

    // Registra un objeto Manifold en el scope activo y comprueba su estado.
    function adopt(manifold, kind, what) {
      scopes[scopes.length - 1].push(manifold);
      live++; counters.created++;
      const status = manifold.status();
      if (status !== 'NoError') throw new GeometryEngineError(kind, `${what}: estado ${status}`, status);
      return new Solid(manifold, scopes[scopes.length - 1]);
    }

    function release(owned) {
      owned.released = true;
      for (const m of owned) {
        try { m.delete(); counters.deleted++; live--; } catch (e) { counters.deleteErrors++; console.error('No se pudo liberar un objeto Manifold:', e); }
      }
    }

    class Solid {
      constructor(manifold, owner) { this._m = manifold; this._owner = owner; }
      _use() {
        if (this._owner.released) throw new GeometryEngineError('CONVERSION', 'el sólido ya fue liberado');
        return this._m;
      }
      _boolean(method, other) {
        requireScope();
        if (!(other instanceof Solid)) throw new GeometryEngineError('BOOLEAN', `${method}: el operando no es un sólido de este motor`);
        const a = this._use(), b = other._use();
        let result;
        try { result = a[method](b); } catch (e) { throw classify('BOOLEAN', method, e); }
        return adopt(result, 'BOOLEAN', method);
      }
      union(other) { return this._boolean('add', other); }
      subtract(other) { return this._boolean('subtract', other); }
      intersect(other) { return this._boolean('intersect', other); }
      // Solo para verificaciones de rosca. No se llama "volume" para no activar otras comprobaciones por duck typing.
      volumeMm3() { return this._use().volume(); }
      toGeometry() {
        const m = this._use();
        let simplified = null;
        try {
          let mesh = m.getMesh();
          if (pinched(mesh)) { simplified = m.simplify(SIMPLIFY_MM); mesh = simplified.getMesh(); }
          const stride = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
          const out = new Float32Array(tv.length * 3);
          for (let i = 0; i < tv.length; i++) {
            const o = tv[i] * stride;
            out[i * 3] = vp[o]; out[i * 3 + 1] = vp[o + 1]; out[i * 3 + 2] = vp[o + 2];
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
          geometry.computeVertexNormals(); // solo para el visor (caras planas, como antes); no es topología
          geometry.userData.engine = MANIFOLD_ID;
          geometry.userData.emptyResult = m.isEmpty();
          const positions = new Float32Array(mesh.numVert * 3);
          for (let v = 0; v < mesh.numVert; v++) for (let k = 0; k < 3; k++) positions[v * 3 + k] = vp[v * stride + k];
          native.set(geometry, { positions, indices: Uint32Array.from(tv) });
          return geometry;
        } catch (e) { throw classify('CONVERSION', 'toGeometry', e); }
        finally { simplified?.delete(); }
      }
    }

    return {
      name, id: MANIFOLD_ID, label: 'Manifold 3.5.5',
      isReady: () => !!wasm,
      ready() {
        return pending ||= (async () => {
          try {
            const module = await loadWasm();
            if (!module || !module.Manifold || !module.Mesh) throw new Error('el módulo cargado no expone Manifold/Mesh');
            wasm = module;
          } catch (e) {
            throw new GeometryEngineError('ENGINE_INIT', `no se pudo inicializar Manifold: ${(e && e.message) || e}`);
          }
        })();
      },
      CSG: {
        // Prisma a partir de contornos planos (relleno no nulo), de z0 a z0 + height. grow ensancha el contorno.
        extrude(polygons, z0, height, grow = 0, matrix = null) {
          requireReady(); requireScope();
          const temporary = [];
          const keep = m => (temporary.push(m), m);
          try {
            let section = keep(new wasm.CrossSection(polygons, 'NonZero'));
            if (grow) section = keep(section.offset(grow, 'Round', 2, 12));
            const e = matrix ? matrix.elements : null;
            return adopt(keep(section.extrude(height)).translate([e ? e[12] : 0, e ? e[13] : 0, z0]), 'INPUT_INVALID', 'extrusión');
          } catch (e) { throw classify('INPUT_INVALID', 'extrusión de contornos', e); }
          finally { for (const m of temporary) m.delete(); }
        },
        // Cuánto de un contorno plano cae sobre la cara de un sólido, cortado a la altura z (solo 2D).
        // insideOutline: dentro del borde exterior de la cara. onMaterial: sobre material (descuenta aberturas y huecos).
        faceCoverage(solid, z, polygons, grow = 0) {
          requireReady();
          const temporary = [];
          const keep = m => (temporary.push(m), m);
          const signedArea = c => c.reduce((s, [x, y], i) => { const [u, v] = c[(i + 1) % c.length]; return s + x * v - u * y; }, 0) / 2;
          try {
            let text = keep(new wasm.CrossSection(polygons, 'NonZero'));
            if (grow) text = keep(text.offset(grow, 'Round', 2, 12));
            const areaMm2 = text.area();
            const face = keep(solid._use().slice(z));
            const outer = face.toPolygons().filter(c => signedArea(c) > 0);
            const inside = outer.length ? keep(keep(new wasm.CrossSection(outer, 'Positive')).intersect(text)).area() : 0;
            const on = keep(face.intersect(text)).area();
            return { areaMm2, insideOutline: areaMm2 > 0 ? inside / areaMm2 : 0, onMaterial: areaMm2 > 0 ? on / areaMm2 : 0 };
          } catch (e) { throw classify('INPUT_INVALID', 'cobertura de cara', e); }
          finally { for (const m of temporary) m.delete(); }
        },
        // Área común de dos contornos planos, cada uno ensanchado lo suyo.
        overlapArea(a, growA, b, growB) {
          requireReady();
          // Cajas separadas (contando el ensanche): el área es cero sin necesidad de calcularla.
          const bounds = (polygons, grow) => { const r = [Infinity, Infinity, -Infinity, -Infinity]; for (const poly of polygons) for (const [x, y] of poly) { r[0] = Math.min(r[0], x - grow); r[1] = Math.min(r[1], y - grow); r[2] = Math.max(r[2], x + grow); r[3] = Math.max(r[3], y + grow); } return r; };
          const p = bounds(a, Math.max(0, growA || 0)), q = bounds(b, Math.max(0, growB || 0));
          if (p[2] < q[0] || q[2] < p[0] || p[3] < q[1] || q[3] < p[1]) return 0;
          const temporary = [];
          const keep = m => (temporary.push(m), m);
          const section = (polygons, grow) => { const s = keep(new wasm.CrossSection(polygons, 'NonZero')); return grow ? keep(s.offset(grow, 'Round', 2, 12)) : s; };
          try { return keep(section(a, growA).intersect(section(b, growB))).area(); }
          catch (e) { throw classify('INPUT_INVALID', 'solape de contornos', e); }
          finally { for (const m of temporary) m.delete(); }
        },
        // Medidas 2D de un contorno plano (relleno no nulo): área, contraformas y trazos o huecos más finos que 2·r.
        // Abrir (erosionar y dilatar) elimina trazos menores que 2·r; cerrar (dilatar y erosionar) cierra huecos menores que 2·r.
        sectionMetrics(polygons, grow = 0, r = 0.2) {
          requireReady();
          const temporary = [];
          const keep = m => (temporary.push(m), m);
          try {
            let section = keep(new wasm.CrossSection(polygons, 'NonZero'));
            if (grow) section = keep(section.offset(grow, 'Round', 2, 12));
            const area = section.area();
            const parts = section.decompose(); parts.forEach(keep);
            const opened = keep(keep(section.offset(-r, 'Round', 2, 12)).offset(r, 'Round', 2, 12)).area();
            const closed = keep(keep(section.offset(r, 'Round', 2, 12)).offset(-r, 'Round', 2, 12)).area();
            return { areaMm2: area, components: parts.length, counters: section.numContour() - parts.length,
              thinLossPct: area > 0 ? Math.max(0, (area - opened) / area * 100) : 0, gapGainPct: area > 0 ? Math.max(0, (closed - area) / area * 100) : 0 };
          } catch (e) { throw classify('INPUT_INVALID', 'medida de contornos', e); }
          finally { for (const m of temporary) m.delete(); }
        },
        fromGeometry(geometry, matrix = null) {
          requireReady(); requireScope();
          // Solo se guarda la conversión de geometrías marcadas como inmutables (la carcasa base reutilizada).
          const keep = !matrix && geometry?.userData?.reusable;
          const input = (keep && inputs.get(geometry)) || toIndexedInput(THREE, geometry, matrix);
          if (keep) inputs.set(geometry, input);
          let manifold;
          try {
            manifold = wasm.Manifold.ofMesh(new wasm.Mesh({ numProp: 3, vertProperties: input.positions, triVerts: input.triangles }));
          } catch (e) { throw classify('INPUT_INVALID', `Manifold rechazó ${geometry.type}`, e); }
          const solid = adopt(manifold, 'INPUT_INVALID', geometry.type);
          if (manifold.isEmpty()) throw new GeometryEngineError('CONVERSION', `${geometry.type}: una entrada con volumen produjo un sólido vacío`, input.detail);
          return solid;
        }
      },
      // Todo objeto WASM creado dentro de fn se libera al salir; solo salen datos JS (BufferGeometry).
      scope(fn) {
        const owned = [];
        scopes.push(owned);
        try { return fn(); } finally {
          scopes.pop();
          release(owned);
        }
      },
      // Como scope(), para un cálculo por pasos (generador): los objetos viven entre pasos y se liberan al
      // terminarlo o abandonarlo. La lista solo está en la pila mientras se ejecuta un paso.
      *scopeSteps(steps) {
        const owned = [];
        try {
          for (;;) {
            scopes.push(owned);
            let step;
            try { step = steps.next(); } finally { scopes.pop(); }
            if (step.done) return step.value;
            yield;
          }
        } finally {
          steps.return();
          release(owned);
        }
      },
      liveCount: () => live,
      stats: () => ({ ...counters, live, wasmHeapBytes: (wasm && wasm.HEAPU8 && wasm.HEAPU8.byteLength) || null }),
      validate: validateExact,
      nativeMesh: geometry => native.get(geometry) || null
    };
  }

  const api = { createGeometryEngine, GeometryEngineError, validateExact, WELD_TOLERANCE_MM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
