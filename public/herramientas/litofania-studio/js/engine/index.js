// API pública del motor: sin DOM, sin estado global. Ver README.md.
import { createDefaultState } from '../config/state.js';
import { createImageEngine } from '../image/image-engine.js';
import { createLithophaneBuilder } from '../geometry/lithophane-builder.js';

export { encodeBinarySTL, parseSTL } from '../export/stl.js';
export { buildProductZip } from '../export/product.js';

// source: canvas (o equivalente dibujable con width y height) con la foto original.
export function processImage(source, { image = {}, litho = {} } = {}, { createCanvas }) {
  const state = createDefaultState();
  Object.assign(state.image, image);
  Object.assign(state.litho, litho);
  const engine = createImageEngine({ state, createCanvas });
  engine.rawCanvas = source;
  engine.process();
  return { engine, state, resW: engine.resW, resH: engine.resH, intensityMap: engine.intensityMap };
}

// Devuelve THREE.BufferGeometry. width, height y resolución deben fijarse en processImage.
export function generateLithophaneMesh(processed, { THREE, litho = {} }) {
  const current = processed.state.litho;
  for (const key of ['width', 'height']) {
    if (litho[key] !== undefined && litho[key] !== current[key]) throw new Error(`${key} se fija en processImage: la foto ya está recortada a esa proporción`);
  }
  Object.assign(current, litho);
  return createLithophaneBuilder({ THREE, state: processed.state, ImageEngine: processed.engine }).buildGeometry();
}
