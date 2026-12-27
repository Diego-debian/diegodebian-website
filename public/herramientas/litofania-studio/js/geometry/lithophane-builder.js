// Construcción de mallas. Unidades: mm. No usa el DOM.
// Lee state.litho (la gamma ya viene aplicada en la imagen); muestrea la imagen con ImageEngine.sampleIntensity(u, v).
import { SHAPES } from '../config/shapes.js';

export function createLithophaneBuilder({ THREE, state, ImageEngine }) {
  const LithophaneBuilder = {
    /**
     * Computes thickness t = t_min + (1 - I) * (t_max - t_min)
     * Returns a closed BufferGeometry with 'position', 'normal', and 'aThickness'.
     */
    buildGeometry() {
      const L = state.litho;
      const cols = ImageEngine.resW;
      const rows = ImageEngine.resH;
      const shape = L.shape;

      if (!SHAPES[shape]?.enabled) throw new Error(`Forma deshabilitada o desconocida: ${shape}`);
      if (shape === 'cylinder') return this.buildCylinder(L, cols, rows);

      // Flat, Curved, Heart, Ornament all use parametric front+back+side stitched grid
      const positions = [];
      const thicknesses = [];
      const uvs = [];
      const indices = [];

      const W = L.width;
      const H = L.height;
      const arcRad = THREE.MathUtils.degToRad(Math.max(10, Math.min(180, L.curvature)));
      const radius = shape === 'curved' ? (W / arcRad) : 0;

      // Precompute grid mask for Heart & Ornament
      const active = new Uint8Array(cols * rows);
      const thickGrid = new Float32Array(cols * rows);

      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1);
          const idx = r * cols + c;

          // Mask test for Heart or Ornament
          let inside = true;
          const nx = (u - 0.5) * 2.4;
          const ny = (v - 0.48) * 2.4;
          if (shape === 'heart') {
            const a = nx * nx + ny * ny - 1;
            inside = (a * a * a - nx * nx * ny * ny * ny) <= 0.02;
          } else if (shape === 'ornament') {
            const dist = Math.hypot((u - 0.5) * 2, (v - 0.46) * 2.1);
            const loopDist = Math.hypot((u - 0.5) * 2, (v - 0.94) * 2.1);
            inside = dist <= 0.92 || (loopDist <= 0.22 && loopDist >= 0.08);
          }
          active[idx] = inside ? 1 : 0;

          // Border thickening
          const bx = L.border / Math.max(10, W);
          const by = L.border / Math.max(10, H);
          const isBorder = (shape === 'flat' || shape === 'curved') && (u < bx || u > 1 - bx || v < by || v > 1 - by);

          const I = ImageEngine.sampleIntensity(u, v);
          const t = isBorder
            ? L.tMax
            : L.tMin + (1 - I) * (L.tMax - L.tMin);
          thickGrid[idx] = t;
        }
      }

      // Helper to push vertex pair (front & back)
      const frontMap = new Int32Array(cols * rows).fill(-1);
      const backMap = new Int32Array(cols * rows).fill(-1);
      const pushVert = (x, y, z, t, u, v) => {
        const id = positions.length / 3;
        positions.push(x, y, z);
        thicknesses.push(t);
        uvs.push(u, v);
        return id;
      };

      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        const y = (v - 0.5) * H;
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (!active[idx]) continue;
          const u = c / (cols - 1);
          const t = thickGrid[idx];

          if (shape === 'curved') {
            const theta = (u - 0.5) * arcRad;
            const rBack = radius;
            const rFront = radius + t;
            const zOff = -radius * Math.cos(arcRad * 0.5);
            frontMap[idx] = pushVert(Math.sin(theta) * rFront, y, Math.cos(theta) * rFront + zOff, t, u, v);
            backMap[idx] = pushVert(Math.sin(theta) * rBack, y, Math.cos(theta) * rBack + zOff, t, u, v);
          } else {
            const x = (u - 0.5) * W;
            frontMap[idx] = pushVert(x, y, t, t, u, v);
            backMap[idx] = pushVert(x, y, 0, t, u, v);
          }
        }
      }

      // Stitch front faces, back faces, and boundary side walls
      const hasCell = (r, c) => (
        r >= 0 && r < rows - 1 && c >= 0 && c < cols - 1 &&
        active[r * cols + c] && active[r * cols + c + 1] &&
        active[(r + 1) * cols + c] && active[(r + 1) * cols + c + 1]
      );

      const addQuad = (a, b, c, d) => {
        indices.push(a, b, c, a, c, d);
      };

      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          if (!hasCell(r, c)) continue;
          const i00 = r * cols + c;
          const i10 = r * cols + (c + 1);
          const i01 = (r + 1) * cols + c;
          const i11 = (r + 1) * cols + (c + 1);

          // Front (+Z)
          addQuad(frontMap[i00], frontMap[i10], frontMap[i11], frontMap[i01]);
          // Back (-Z)
          addQuad(backMap[i00], backMap[i01], backMap[i11], backMap[i10]);

          // Boundary side walls (ensures closed waterproof shell)
          if (!hasCell(r - 1, c)) addQuad(backMap[i00], backMap[i10], frontMap[i10], frontMap[i00]);
          if (!hasCell(r + 1, c)) addQuad(frontMap[i01], frontMap[i11], backMap[i11], backMap[i01]);
          if (!hasCell(r, c - 1)) addQuad(backMap[i01], backMap[i00], frontMap[i00], frontMap[i01]);
          if (!hasCell(r, c + 1)) addQuad(frontMap[i10], backMap[i10], backMap[i11], frontMap[i11]);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('aThickness', new THREE.Float32BufferAttribute(thicknesses, 1));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    },

    buildCylinder(L, cols, rows) {
      // El ancho es el perímetro de la cara exterior media (la que se ve): así la foto no se estira
      const R = L.width / (2 * Math.PI) - (L.tMin + L.tMax) / 2;
      const H = L.height;
      const pos = [], thick = [], uvs = [], idx = [];
      const fIdx = (r, c) => (r * cols + (c % cols)) * 2;
      const bIdx = (r, c) => (r * cols + (c % cols)) * 2 + 1;

      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        const y = (v - 0.5) * H;
        for (let c = 0; c < cols; c++) {
          const u = c / cols;
          const ang = (u - 0.5) * Math.PI * 2; // centro de la imagen al frente (+Z), costura detrás
          const isRim = v < 0.04 || v > 0.96;
          const I = ImageEngine.sampleIntensity(u, v);
          const t = isRim ? L.tMax : L.tMin + (1 - I) * (L.tMax - L.tMin);
          const ro = R + t, ri = R;
          pos.push(Math.sin(ang) * ro, y, Math.cos(ang) * ro);
          thick.push(t); uvs.push(u, v);
          pos.push(Math.sin(ang) * ri, y, Math.cos(ang) * ri);
          thick.push(t); uvs.push(u, v);
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols; c++) {
          const cn = (c + 1) % cols;
          idx.push(fIdx(r, c), fIdx(r, cn), fIdx(r + 1, cn), fIdx(r, c), fIdx(r + 1, cn), fIdx(r + 1, c));
          idx.push(bIdx(r, c), bIdx(r + 1, cn), bIdx(r, cn), bIdx(r, c), bIdx(r + 1, c), bIdx(r + 1, cn));
        }
      }
      // Top & bottom rims
      for (let c = 0; c < cols; c++) {
        const cn = (c + 1) % cols;
        idx.push(bIdx(0, c), bIdx(0, cn), fIdx(0, cn), bIdx(0, c), fIdx(0, cn), fIdx(0, c));
        idx.push(fIdx(rows - 1, c), fIdx(rows - 1, cn), bIdx(rows - 1, cn), fIdx(rows - 1, c), bIdx(rows - 1, cn), bIdx(rows - 1, c));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aThickness', new THREE.Float32BufferAttribute(thick, 1));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
  };

  return LithophaneBuilder;
}
