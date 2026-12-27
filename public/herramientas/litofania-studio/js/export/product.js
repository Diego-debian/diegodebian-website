// Producto descargable: un ZIP con un 3MF por pieza imprimible (hoy, solo la litofanía).
// Carcasa y tapa quedan fuera: sus mallas son cuerpos superpuestos sin unir.
import { SHAPES } from '../config/shapes.js';
import { meshFromGeometry, orientForPrint, analyzeMesh, isPrintable } from './mesh.js';
import { renderThumbnail } from './thumbnail.js';
import { encodePNG } from './png.js';
import { build3MF } from './3mf.js';
import { createZip } from './zip.js';
import { TRANSLUCENT } from '../config/colors.js';

export async function buildProductZip({ geometry, litho, mu, orientation }) {
  const shape = SHAPES[litho.shape];
  if (!shape || !shape.enabled) throw new Error(`Forma deshabilitada o desconocida: ${litho.shape}`);
  const placed = orientation || shape.orientation;
  const mesh = orientForPrint(meshFromGeometry(geometry), placed);
  const report = analyzeMesh(mesh);
  if (!isPrintable(report)) {
    throw new Error(`La malla no es imprimible (abiertas ${report.openEdges}, no manifold ${report.nonManifoldEdges}, componentes ${report.components})`);
  }
  const dims = report.max.map((v, i) => +(v - report.min[i]).toFixed(2));
  const size = `${litho.shape === 'cylinder' ? 'p' : ''}${Math.round(litho.width)}x${Math.round(litho.height)}mm`;
  const base = `litofania_${shape.file}_${size}`;
  const thumbnail = renderThumbnail(mesh, { orientation: placed, tMin: litho.tMin, tMax: litho.tMax, mu });
  const description = (placed === 'vertical'
    ? 'Orientación: de pie; X ancho, Y espesor, Z alto; relieve hacia -Y.'
    : 'Orientación: acostada sobre la cara posterior; Z espesor.') +
    ` Espesor ${litho.tMin}-${litho.tMax} mm. Caja ${dims.join(' x ')} mm.`;
  const threeMf = await build3MF({
    mesh, name: base, description, color: TRANSLUCENT,
    thumbnailPng: await encodePNG(thumbnail.width, thumbnail.height, thumbnail.rgb)
  });
  return {
    zipName: `diegodebian_${base}.zip`,
    zip: await createZip([{ name: `${base}.3mf`, data: threeMf, store: true }]),
    threeMfName: `${base}.3mf`,
    orientation: placed,
    dims,
    report
  };
}
