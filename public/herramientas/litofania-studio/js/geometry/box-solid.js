// Sólido = unión de cajas menos huecos, todo alineado con los ejes. Exacto y sin CSG:
// se trocea el espacio con todos los planos de las cajas y se emiten las caras entre lleno y vacío.
// Caja: [x0, y0, z0, x1, y1, z1] en mm. Devuelve { vertices, triangles } como js/export/mesh.js.
const round = v => Math.round(v * 1e4) / 1e4;

const inside = (box, c) => c.every((v, k) => v > box[k] && v < box[k + 3]);
const solid = (part, c) => part.add.some(b => inside(b, c)) && !part.cut.some(b => inside(b, c));

// Trocea el espacio con todos los planos de las cajas y marca las celdas que cumplen isFull(centro).
function grid(boxes, isFull) {
  const axes = [0, 1, 2].map(k => [...new Set(boxes.flatMap(b => [round(b[k]), round(b[k + 3])]))].sort((a, b) => a - b));
  const [nx, ny, nz] = axes.map(a => a.length - 1);
  const full = new Uint8Array(nx * ny * nz);
  forEachCell(axes, (i, j, k) => {
    const c = [i, j, k].map((n, a) => (axes[a][n] + axes[a][n + 1]) / 2);
    full[(i * ny + j) * nz + k] = isFull(c) ? 1 : 0;
  });
  return { axes, filled: (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && full[(i * ny + j) * nz + k] === 1 };
}

function forEachCell(axes, visit) {
  const [nx, ny, nz] = axes.map(a => a.length - 1);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) visit(i, j, k);
}

export function meshBoxes(add, cut = []) {
  const { axes, filled } = grid([...add, ...cut], c => solid({ add, cut }, c));
  const [nx, ny, nz] = axes.map(a => a.length - 1);

  const vertices = [], triangles = [], ids = new Map();
  const vertex = cell => {
    const key = cell.join();
    if (!ids.has(key)) { ids.set(key, vertices.length / 3); vertices.push(...cell.map((n, a) => axes[a][n])); }
    return ids.get(key);
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (!filled(i, j, k)) continue;
    const cell = [i, j, k];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const side of [0, 1]) {
        const neighbour = cell.slice(); neighbour[a] += side ? 1 : -1;
        if (filled(...neighbour)) continue;
        const corner = (du, dv) => { const p = cell.slice(); p[a] += side; p[u] += du; p[v] += dv; return vertex(p); };
        const q = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
        if (!side) q.reverse(); // normal hacia fuera
        triangles.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    }
  }
  return { vertices, triangles };
}

// Volumen compartido por dos sólidos {add, cut}; b puede desplazarse. El contacto entre caras no cuenta.
export function overlapVolume(a, b, offset = [0, 0, 0]) {
  const move = boxes => boxes.map(box => box.map((v, i) => v + offset[i % 3]));
  const other = { add: move(b.add), cut: move(b.cut) };
  const { axes, filled } = grid([...a.add, ...a.cut, ...other.add, ...other.cut], c => solid(a, c) && solid(other, c));
  let volume = 0;
  forEachCell(axes, (i, j, k) => {
    if (filled(i, j, k)) volume += [i, j, k].reduce((v, n, d) => v * (axes[d][n + 1] - axes[d][n]), 1);
  });
  return volume;
}

// Espesor mínimo: el tramo de material más corto en cualquiera de los tres ejes (exacto para cajas).
export function minThickness({ add, cut }) {
  const { axes, filled } = grid([...add, ...cut], c => solid({ add, cut }, c));
  const n = axes.map(a => a.length - 1);
  let min = Infinity;
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3;
    for (let i = 0; i < n[u]; i++) for (let j = 0; j < n[v]; j++) {
      let run = 0;
      for (let k = 0; k <= n[d]; k++) {
        const cell = []; cell[d] = k; cell[u] = i; cell[v] = j;
        if (k < n[d] && filled(...cell)) run += axes[d][k + 1] - axes[d][k];
        else if (run) { min = Math.min(min, run); run = 0; }
      }
    }
  }
  return round(min);
}
