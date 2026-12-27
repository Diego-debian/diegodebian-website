// Núcleo booleano (manifold-3d, copia local en vendor/). Sirve en navegador y en Node.
import Module from '../../vendor/manifold/manifold.js';

let ready;
export function loadKernel() {
  ready ??= Module().then(wasm => { wasm.setup(); return wasm; });
  return ready;
}

// El WASM no libera memoria solo: todo lo que se crea en un ámbito se borra al salir.
export async function withKernel(fn) {
  const wasm = await loadKernel(), { Manifold, CrossSection, Mesh } = wasm;
  const made = [];
  const keep = x => (made.push(x), x);

  const k = {
    // caja [x0, y0, z0, x1, y1, z1]
    box: ([x0, y0, z0, x1, y1, z1]) => keep(keep(Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
    union: list => keep(Manifold.union(list)),
    subtract: (a, b) => keep(a.subtract(b)),
    intersect: (a, b) => keep(a.intersect(b)),
    hull: list => keep(Manifold.hull(list)),
    translate: (s, v) => keep(s.translate(v)),
    transform: (s, m) => keep(s.transform(m)), // 4x4 por columnas
    // prisma de un polígono (x, y) entre z0 y z1
    prism: (points, z0, z1) => keep(keep(keep(new CrossSection([points], 'NonZero')).extrude(z1 - z0)).translate([0, 0, z0])),
    fromMesh({ vertices, triangles }) {
      const mesh = new Mesh({ numProp: 3, vertProperties: Float32Array.from(vertices), triVerts: Uint32Array.from(triangles) });
      mesh.merge();
      return keep(new Manifold(mesh));
    },
    volume: s => (s.isEmpty() ? 0 : s.volume()),
    pieces: s => { const parts = s.decompose(); parts.forEach(keep); return parts.length; },
    // Malla simple {vertices, triangles} con la precisión que se escribe en el 3MF
    toMesh(s) {
      const m = s.getMesh(), n = m.numProp;
      const ids = new Map(), map = [], vertices = [], triangles = [];
      for (let i = 0; i < m.vertProperties.length / n; i++) {
        const v = [0, 1, 2].map(j => Math.round(m.vertProperties[n * i + j] * 1e4) / 1e4 + 0);
        const key = v.join();
        if (!ids.has(key)) { ids.set(key, vertices.length / 3); vertices.push(...v); }
        map[i] = ids.get(key);
      }
      for (let t = 0; t < m.triVerts.length; t += 3) {
        const [a, b, c] = [map[m.triVerts[t]], map[m.triVerts[t + 1]], map[m.triVerts[t + 2]]];
        if (a !== b && b !== c && c !== a) triangles.push(a, b, c);
      }
      return { vertices, triangles };
    }
  };
  try {
    return await fn(k);
  } finally {
    for (const x of made) x.delete?.();
  }
}
