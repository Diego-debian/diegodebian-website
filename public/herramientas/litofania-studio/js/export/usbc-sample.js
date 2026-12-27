// Muestra de encaje del alojamiento USB-C: un ZIP con base y brida en tres holguras.
// Es una pieza de prueba aparte; nunca forma parte del ZIP de la litofanía.
import { buildMount, USBC_DEFAULTS } from '../geometry/usbc-mount.js';
import { orientForPrint, analyzeMesh, isPrintable } from './mesh.js';
import { renderThumbnail } from './thumbnail.js';
import { encodePNG } from './png.js';
import { build3MF } from './3mf.js';
import { createZip } from './zip.js';

export async function buildFitSample(measures = {}, { measured = false, clearances = [0.2, 0.3, 0.4] } = {}) {
  const unknown = Object.keys(measures).filter(k => !(k in USBC_DEFAULTS));
  if (unknown.length) throw new Error(`Medida desconocida: ${unknown.join(', ')}`);
  const status = measured ? 'Medidas tomadas del módulo real. Encaje pendiente de prueba.' : 'PROVISIONAL: medidas supuestas, no hay módulo elegido.';
  const files = [];
  for (const clearance of clearances) {
    const { parts } = buildMount({ ...measures, clearance });
    for (const [part, label] of [['base', 'base'], ['clamp', 'brida']]) {
      const mesh = orientForPrint(parts[part], 'flat'); // ya está diseñada con Z hacia arriba
      const report = analyzeMesh(mesh);
      if (!isPrintable(report)) throw new Error(`La pieza ${label} no es imprimible con holgura ${clearance}`);
      const name = `usbc_${label}_holgura_${clearance}`;
      const thumb = renderThumbnail(mesh, { orientation: 'flat', tMin: 0, tMax: report.max[2], mu: 0.2 });
      const data = await build3MF({
        mesh, name, description: `${status} Holgura por lado ${clearance} mm.`,
        thumbnailPng: await encodePNG(thumb.width, thumb.height, thumb.rgb)
      });
      files.push({ name: `${name}.3mf`, data, store: true });
    }
  }
  return { zipName: `usbc_encaje_${measured ? 'medido' : 'PROVISIONAL'}.zip`, zip: await createZip(files) };
}
