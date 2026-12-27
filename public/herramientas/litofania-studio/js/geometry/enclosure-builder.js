// Carcasa y tapa paramétricas (mm). No usa el DOM.
export function createEnclosureBuilder({ THREE, state }) {
  function mergeGeometriesSimple(geos) {
    let totalVerts = 0;
    const nonIndexed = geos.map(g => {
      const ni = g.index ? g.toNonIndexed() : g.clone();
      if (!ni.attributes.normal) ni.computeVertexNormals();
      totalVerts += ni.attributes.position.count;
      return ni;
    });
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of nonIndexed) {
      pos.set(g.attributes.position.array, offset);
      norm.set(g.attributes.normal.array, offset);
      offset += g.attributes.position.array.length;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    return merged;
  }

  function makeBox(w, h, d, x, y, z) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return g;
  }

  const EnclosureBuilder = {
    buildShellGeometry() {
      const e = state.enclosure;
      const w = e.width, h = e.height, d = e.depth, t = e.wall;
      const parts = [];

      // Top & Bottom walls
      parts.push(makeBox(w, t, d, 0, h / 2 - t / 2, -d / 2));
      parts.push(makeBox(w, t, d, 0, -h / 2 + t / 2, -d / 2));

      // Left wall (solid)
      parts.push(makeBox(t, h - 2 * t, d, -w / 2 + t / 2, 0, -d / 2));

      // Right wall (split vertically to create genuine cutout for rocker switch!)
      const swY = state.electronics.switchYOffset;
      const swH = 15;
      const topSegH = Math.max(4, (h / 2 - t) - (swY + swH / 2));
      const botSegH = Math.max(4, (swY - swH / 2) - (-h / 2 + t));
      parts.push(makeBox(t, topSegH, d, w / 2 - t / 2, (h / 2 - t) - topSegH / 2, -d / 2));
      parts.push(makeBox(t, botSegH, d, w / 2 - t / 2, (-h / 2 + t) + botSegH / 2, -d / 2));
      // Front & rear bridges around switch cutout
      parts.push(makeBox(t, swH, d * 0.32, w / 2 - t / 2, swY, -d * 0.16));
      parts.push(makeBox(t, swH, d * 0.32, w / 2 - t / 2, swY, -d * 0.84));

      // Front retention lips (slots for sliding/holding the lithophane)
      const lip = 4.5;
      const slotZ = -(state.litho.tMax + e.slotTolerance + 1.4);
      parts.push(makeBox(w, lip, 2.0, 0, h / 2 - t - lip / 2, -1.0));
      parts.push(makeBox(w, lip, 2.0, 0, -h / 2 + t + lip / 2, -1.0));
      parts.push(makeBox(lip, h - 2 * t, 2.0, -w / 2 + t + lip / 2, 0, -1.0));
      parts.push(makeBox(lip, h - 2 * t, 2.0, w / 2 - t - lip / 2, 0, -1.0));
      // Inner retention rails behind lithophane
      parts.push(makeBox(3.0, h - 2 * t - 8, 2.2, -w / 2 + t + 2.5, 0, slotZ));
      parts.push(makeBox(3.0, h - 2 * t - 8, 2.2, w / 2 - t - 2.5, 0, slotZ));

      // Internal corner screw bosses (for M3 screws on detachable back cover)
      const bx = w / 2 - t - 4.5;
      const by = h / 2 - t - 4.5;
      const bz = -d + 7;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          parts.push(makeBox(7, 7, 10, sx * bx, sy * by, bz));
        }
      }

      // Internal LED support ribs & cable routing channel guides
      parts.push(makeBox(w - 2 * t - 14, 3.5, 5.0, 0, -h / 2 + t + 3.5, -d * 0.55));
      parts.push(makeBox(3.0, 12, 4.5, -w * 0.25, -h / 2 + t + 6, -d * 0.72));
      parts.push(makeBox(3.0, 12, 4.5, w * 0.25, -h / 2 + t + 6, -d * 0.72));

      return mergeGeometriesSimple(parts);
    },

    buildBackCoverGeometry() {
      const e = state.enclosure;
      const w = e.width - e.wall * 0.4;
      const h = e.height - e.wall * 0.4;
      const parts = [];
      // Main detachable rear plate with bottom-center cutout for USB-C port
      const cutW = 14, cutH = 10;
      const topH = h - cutH - 8;
      parts.push(makeBox(w, topH, e.wall, 0, h / 2 - topH / 2, 0));
      parts.push(makeBox((w - cutW) / 2, cutH + 8, e.wall, -(w + cutW) / 4, -h / 2 + (cutH + 8) / 2, 0));
      parts.push(makeBox((w - cutW) / 2, cutH + 8, e.wall, (w + cutW) / 4, -h / 2 + (cutH + 8) / 2, 0));
      // Rear ventilation Louvers (subtle ridges)
      for (let i = -2; i <= 2; i++) {
        parts.push(makeBox(w * 0.45, 2.0, 1.5, 0, h * 0.18 + i * 7, -e.wall / 2 - 0.6));
      }
      return mergeGeometriesSimple(parts);
    }
  };

  return EnclosureBuilder;
}
