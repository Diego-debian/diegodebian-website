// Miniatura de una pieza mecánica: vista isométrica sombreada de la malla que se exporta.
const BACKGROUND = [16, 24, 32];
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// colour: '#rrggbb' de la pieza. Las oscuras se dibujan sobre fondo claro para que se vean.
export function renderShaded({ vertices, triangles }, size = 512, colour = '#ece9e0') {
  const base = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  const dark = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2] < 90;
  const paper = dark ? [214, 218, 222] : BACKGROUND, lift = dark ? 46 : 0;
  const toEye = norm([0.55, -0.6, 0.75]), right = norm(cross([0, 0, 1], toEye)), up = cross(toEye, right);
  const light = norm([0.2, -0.45, 0.87]);
  const n = vertices.length / 3, U = new Float64Array(n), V = new Float64Array(n), D = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]];
    U[i] = dot(p, right); V[i] = -dot(p, up); D[i] = dot(p, toEye);
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) { u0 = Math.min(u0, U[i]); u1 = Math.max(u1, U[i]); v0 = Math.min(v0, V[i]); v1 = Math.max(v1, V[i]); }
  const S = size * 2, scale = 0.92 * S / Math.max(u1 - u0, v1 - v0);
  const ox = (S - (u1 - u0) * scale) / 2 - u0 * scale, oy = (S - (v1 - v0) * scale) / 2 - v0 * scale;
  const depth = new Float64Array(S * S).fill(-Infinity), shade = new Float32Array(S * S).fill(-1);

  for (let t = 0; t < triangles.length; t += 3) {
    const ids = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const [a, b, c] = ids.map(i => [vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]]);
    const normal = norm(cross(b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])));
    if (dot(normal, toEye) <= 0) continue;
    const tone = 0.34 + 0.66 * Math.max(0, dot(normal, light));
    const [ax, bx, cx] = ids.map(i => U[i] * scale + ox), [ay, by, cy] = ids.map(i => V[i] * scale + oy);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(S - 1, Math.ceil(Math.max(ay, by, cy))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
        const px = x + 0.5, py = y + 0.5;
        const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        const wc = 1 - wa - wb;
        if (wa < -1e-7 || wb < -1e-7 || wc < -1e-7) continue;
        const d = wa * D[ids[0]] + wb * D[ids[1]] + wc * D[ids[2]], i = y * S + x;
        if (d > depth[i]) { depth[i] = d; shade[i] = tone; }
      }
    }
  }

  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let s = 0; s < 4; s++) {
        const k = shade[(2 * y + (s >> 1)) * S + 2 * x + (s & 1)];
        const pixel = k < 0 ? paper : base.map(v => Math.min(255, v * k + lift * k));
        for (let c = 0; c < 3; c++) sum[c] += pixel[c];
      }
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = Math.round(sum[c] / 4);
    }
  }
  return { width: size, height: size, rgb };
}
