// Preparación y validación de mallas para fabricación. No usa el DOM ni THREE.
// Malla: { vertices: number[] (x,y,z mm), triangles: number[] (índices) }

const ROUND = 1e4; // 0,0001 mm: la misma precisión que se escribe en el 3MF

// Une vértices coincidentes y descarta los que ningún triángulo usa.
export function meshFromGeometry(geometry) {
  const p = geometry.attributes.position.array;
  const index = geometry.index ? geometry.index.array : Array.from({ length: p.length / 3 }, (_, i) => i);
  const vertices = [], triangles = new Array(index.length), ids = new Map(), seen = new Int32Array(p.length / 3).fill(-1);
  for (let i = 0; i < index.length; i++) {
    const s = index[i];
    if (seen[s] < 0) {
      const v = [0, 1, 2].map(k => Math.round(p[3 * s + k] * ROUND) / ROUND + 0);
      const key = v.join();
      if (!ids.has(key)) { ids.set(key, vertices.length / 3); vertices.push(...v); }
      seen[s] = ids.get(key);
    }
    triangles[i] = seen[s];
  }
  return { vertices, triangles };
}

export function bounds(vertices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const k = i % 3;
    if (vertices[i] < min[k]) min[k] = vertices[i];
    if (vertices[i] > max[k]) max[k] = vertices[i];
  }
  return { min, max };
}

// Coordenadas del visor (X derecha, Y arriba, Z al espectador) -> orientación de fabricación,
// apoyada en el octante positivo. La rotación conserva el sentido de los triángulos.
export function orientForPrint({ vertices, triangles }, orientation) {
  const out = vertices.slice();
  if (orientation === 'vertical') {
    for (let i = 0; i < out.length; i += 3) { out[i + 1] = -vertices[i + 2]; out[i + 2] = vertices[i + 1]; }
  }
  const { min } = bounds(out);
  for (let i = 0; i < out.length; i++) out[i] = Math.round((out[i] - min[i % 3]) * ROUND) / ROUND;
  return { vertices: out, triangles };
}

export function analyzeMesh({ vertices, triangles }) {
  const n = vertices.length / 3, edges = new Map(), fans = Array.from({ length: n }, () => []);
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = x => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  let volume = 0, degenerate = 0;
  for (let t = 0; t < triangles.length; t += 3) {
    const tri = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const [a, b, c] = tri.map(i => [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]]);
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    if (Math.hypot(nx, ny, nz) < 1e-9 || new Set(tri).size < 3) degenerate++;
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (let k = 0; k < 3; k++) {
      const x = tri[k], y = tri[(k + 1) % 3], key = x < y ? x * n + y : y * n + x;
      let e = edges.get(key);
      if (!e) edges.set(key, e = [0, 0]);
      e[0]++; e[1] += x < y ? 1 : -1;
      fans[x].push(y, tri[(k + 2) % 3]);
    }
    parent[find(tri[0])] = find(tri[1]);
    parent[find(tri[1])] = find(tri[2]);
  }
  let openEdges = 0, nonManifoldEdges = 0, misorientedEdges = 0, pinchVertices = 0;
  for (const [count, direction] of edges.values()) {
    if (count === 1) openEdges++;
    else if (count > 2) nonManifoldEdges++;
    else if (direction !== 0) misorientedEdges++;
  }
  // Vértice pellizcado: sus triángulos forman más de un abanico
  const roots = new Set();
  for (const fan of fans) {
    if (!fan.length) continue;
    const link = new Map();
    const top = x => { while (link.get(x) !== x) x = link.get(x); return x; };
    for (let i = 0; i < fan.length; i += 2) {
      for (const x of [fan[i], fan[i + 1]]) if (!link.has(x)) link.set(x, x);
      link.set(top(fan[i]), top(fan[i + 1]));
    }
    if (new Set([...link.keys()].map(top)).size > 1) pinchVertices++;
  }
  for (let i = 0; i < n; i++) if (fans[i].length) roots.add(find(i));
  return {
    vertices: n, triangles: triangles.length / 3, openEdges, nonManifoldEdges, misorientedEdges,
    pinchVertices, degenerate, components: roots.size, volume, ...bounds(vertices)
  };
}

export function isPrintable(r) {
  return r.triangles >= 4 && r.volume > 0 && r.components === 1 &&
    !r.openEdges && !r.nonManifoldEdges && !r.misorientedEdges && !r.pinchVertices && !r.degenerate;
}
