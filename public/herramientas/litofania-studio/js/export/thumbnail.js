// Miniatura: la pieza vista de frente a contraluz, calculada con la malla que se exporta.
// El tono de cada píxel sale del espesor real atravesado (Beer-Lambert), no de la fotografía.

// Ejes de pantalla (derecha, abajo) y de profundidad según la orientación de fabricación
const VIEWS = {
  vertical: { u: [0, 1], v: [2, -1], d: [1, 1] },   // mirando hacia +Y
  flat:     { u: [0, 1], v: [1, -1], d: [2, -1] }   // mirando hacia -Z
};
const BACKGROUND = [16, 24, 32];

export function renderThumbnail({ vertices, triangles }, { orientation, tMin, tMax, mu = 0.92, size = 512 }) {
  const view = VIEWS[orientation], S = size * 2; // 2x y promediado para suavizar
  const axis = ([k, sign]) => Float64Array.from({ length: vertices.length / 3 }, (_, i) => sign * vertices[3 * i + k]);
  const U = axis(view.u), V = axis(view.v), D = axis(view.d);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < U.length; i++) { u0 = Math.min(u0, U[i]); u1 = Math.max(u1, U[i]); v0 = Math.min(v0, V[i]); v1 = Math.max(v1, V[i]); }
  const scale = 0.96 * S / Math.max(u1 - u0, v1 - v0);
  const ox = (S - (u1 - u0) * scale) / 2 - u0 * scale, oy = (S - (v1 - v0) * scale) / 2 - v0 * scale;

  // Pasada 1: superficie de entrada más cercana. Pasada 2: primera salida detrás de ella.
  const enter = new Float64Array(S * S).fill(Infinity), exit = new Float64Array(S * S).fill(Infinity);
  const raster = (front, write) => {
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
      const ax = U[a] * scale + ox, ay = V[a] * scale + oy, bx = U[b] * scale + ox, by = V[b] * scale + oy, cx = U[c] * scale + ox, cy = V[c] * scale + oy;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      // Con la pantalla (V hacia abajo), las caras que miran a la cámara tienen área negativa
      if (Math.abs(area) < 1e-9 || (area < 0) !== front) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          const wc = 1 - wa - wb;
          if (wa < -1e-7 || wb < -1e-7 || wc < -1e-7) continue;
          write(y * S + x, wa * D[a] + wb * D[b] + wc * D[c]);
        }
      }
    }
  };
  raster(true, (i, depth) => { if (depth < enter[i]) enter[i] = depth; });
  raster(false, (i, depth) => { if (depth > enter[i] + 1e-6 && depth < exit[i]) exit[i] = depth; });

  const thin = Math.exp(-mu * tMin), thick = Math.exp(-mu * tMax);
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let s = 0; s < 4; s++) {
        const i = (2 * y + (s >> 1)) * S + 2 * x + (s & 1);
        let colour = BACKGROUND;
        if (exit[i] < Infinity) {
          // Raíz: compensa la percepción y mantiene legibles las sombras
          const k = Math.sqrt(Math.max(0, Math.min(1, (Math.exp(-mu * (exit[i] - enter[i])) - thick) / (thin - thick))));
          colour = [18 + 237 * k, 14 + 232 * k, 10 + 214 * k];
        }
        for (let c = 0; c < 3; c++) sum[c] += colour[c];
      }
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = Math.round(sum[c] / 4);
    }
  }
  return { width: size, height: size, rgb, background: BACKGROUND };
}
