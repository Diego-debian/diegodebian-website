import * as THREE from '../vendor/three/build/three.module.js';
import { createVilla } from './VillaTemplate.mjs';

function scaledShape(shape, sx, sy) {
  const extracted = shape.extractPoints(64), out = new THREE.Shape();
  for (const [index, point] of extracted.shape.entries()) {
    const x = point.x * sx, y = point.y * sy;
    if (index === 0) out.moveTo(x, y); else out.lineTo(x, y);
  }
  out.closePath();
  for (const loop of extracted.holes) {
    const hole = new THREE.Path();
    for (const [index, point] of loop.entries()) {
      const x = point.x * sx, y = point.y * sy;
      if (index === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    }
    hole.closePath();
    out.holes.push(hole);
  }
  return out;
}

export function villaShapes(input) {
  const { raw } = createVilla(80, 92, input.name || 'diegodebian', null, 8.5);
  const sx = input.width / 80, sy = input.height / 92;
  return {
    ...raw,
    base: scaledShape(raw.base, sx, sy),
    baseRail: raw.baseRail.map(shape => scaledShape(shape, sx, sy)),
    deco1: raw.deco1.map(shape => scaledShape(shape, sx, sy)),
    deco2: raw.deco2.map(shape => scaledShape(shape, sx, sy)),
    centralBand: raw.centralBand ? scaledShape(raw.centralBand, sx, sy) : null,
  };
}

// Aristas visibles de un prisma extruido: contorno inferior, superior y esquinas de más de 40° (como EdgesGeometry).
export function prismEdges(polygons, z0, z1) {
  const out = [], limit = Math.cos(40 * Math.PI / 180);
  for (const loop of polygons) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[(i + loop.length - 1) % loop.length], b = loop[i], c = loop[(i + 1) % loop.length];
      out.push(b[0], b[1], z0, c[0], c[1], z0, b[0], b[1], z1, c[0], c[1], z1);
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      if (ux * vx + uy * vy < limit * Math.hypot(ux, uy) * Math.hypot(vx, vy)) out.push(b[0], b[1], z0, b[0], b[1], z1);
    }
  }
  return new Float32Array(out);
}

export function displayMeshes(positions, knownEdges = null) {
  const meshes = {}, transfer = [];
  for (const [id, sourcePositions] of Object.entries(positions)) {
    const position = new Float32Array(sourcePositions);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const normals = new Float32Array(geometry.getAttribute('normal').array);
    const edgesGeometry = knownEdges ? null : new THREE.EdgesGeometry(geometry, 40);
    const edges = knownEdges ? knownEdges[id] : new Float32Array(edgesGeometry.getAttribute('position').array);
    geometry.dispose();
    edgesGeometry?.dispose();
    meshes[id] = { positions: position, normals, edges };
    transfer.push(position.buffer, normals.buffer, edges.buffer);
  }
  return { meshes, transfer };
}
