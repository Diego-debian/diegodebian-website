// Alojamiento USB-C sin tornillos: el módulo se desliza hacia la pared bajo dos labios
// y una cuña con resalte lo retiene por detrás. Medidas del módulo PROVISIONALES.
// Ejes locales: X ancho, Y hacia dentro de la caja (cara interior de la pared en y = 0), Z alto.
import { USBC_DEFAULTS } from './usbc-mount.js';

export const CRADLE_FIELDS = ['pcbW', 'pcbL', 'pcbT', 'shellW', 'shellH', 'shellLen', 'overhang', 'solderZone', 'clearance'];
const KEY_T = 2, SLOT = 0.15, SLOT_DEEP = 1.4, LIP = 1.0, LIP_T = 0.6, NUB = 0.35;
const ZERO_OK = ['clearance', 'overhang', 'solderZone'];

export function cradleSpec(overrides = {}) {
  const p = { ...USBC_DEFAULTS, ...overrides }, c = p.clearance;
  for (const k of CRADLE_FIELDS) {
    if (!(p[k] >= 0) || (!ZERO_OK.includes(k) && !(p[k] > 0))) throw new Error(`Medida del módulo USB-C no válida: ${k}`);
  }
  if (p.shellW > p.pcbW) throw new Error('El conector es más ancho que la placa del módulo: revisa las medidas');
  if (p.pcbL - p.solderZone < 3) throw new Error('La placa del módulo USB-C es demasiado corta para los labios de retención');

  const half = p.pcbW / 2 + c, L = p.pcbL + 2 * c, top = p.floor + p.pcbT;
  const lipZ = top + c, height = lipZ + LIP + LIP_T; // la cara inferior del labio sube a 45°
  const outer = half + p.side, length = L + KEY_T + 2 * SLOT + 1.6;
  const keyY = [L, L + KEY_T + 2 * SLOT], keyMid = L + SLOT + KEY_T / 2, nubZ = p.floor + 0.8;
  const keyHalf = half + SLOT_DEEP - SLOT, keyTop = height + 2.5;
  // caja de un lado (s = ±1) entre las distancias a..b desde el centro
  const side = (s, a, b, y0, y1, z0, z1) => [Math.min(s * a, s * b), y0, z0, Math.max(s * a, s * b), y1, z1];

  return {
    params: p, length, outer, height,
    mouthZ: top + p.seat + p.shellH / 2,
    add: [
      [-outer, -0.05, 0, outer, length, p.floor],
      ...[-1, 1].map(s => side(s, half, outer, -0.05, length, 0, height))
    ],
    // Labios sobre el canto de la placa: perfil (x, z) extruido entre y0 e y1
    lips: [-1, 1].map(s => ({ y0: 0.5, y1: p.pcbL - p.solderZone, xz: [[s * (half + 0.01), lipZ], [s * (half - LIP), lipZ + LIP], [s * (half - LIP), height], [s * (half + 0.01), height]] })),
    cut: [
      [-(half - 1.2), 0, p.floor - p.relief, half - 1.2, L, p.floor], // alivio para soldaduras inferiores
      ...[-1, 1].flatMap(s => [
        side(s, half - 0.01, keyHalf + SLOT, keyY[0], keyY[1], p.floor, height + 1),
        side(s, keyHalf + SLOT - 0.01, keyHalf + SLOT + NUB, keyMid - 0.7, keyMid + 0.7, nubZ - 0.7, nubZ + 0.7)
      ])
    ],
    // La cuña: barra con resaltes laterales y centro bajo para que pasen los cables
    key: {
      add: [
        [-keyHalf, L + SLOT, p.floor, keyHalf, L + SLOT + KEY_T, keyTop],
        ...[-1, 1].map(s => side(s, keyHalf - 0.01, keyHalf + NUB, keyMid - 0.5, keyMid + 0.5, nubZ - 0.5, nubZ + 0.5))
      ],
      cut: [[-(half - 2), L - 1, top, half - 2, L + KEY_T + 1, keyTop + 1]]
    },
    pcb: [-p.pcbW / 2, c, p.floor, p.pcbW / 2, c + p.pcbL, top],
    shell: [-p.shellW / 2, c - p.overhang, top + p.seat, p.shellW / 2, c - p.overhang + p.shellLen, top + p.seat + p.shellH]
  };
}
