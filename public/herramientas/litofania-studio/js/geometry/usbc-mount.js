// Alojamiento paramétrico para un módulo USB-C hembra de alimentación (mm). No usa el DOM.
// TODAS las medidas del módulo son PROVISIONALES: no hay módulo elegido todavía.
// Ejes: X ancho, Y dirección de enchufe (cara exterior en y = -wall, cara interior en y = 0), Z alto.
import { meshBoxes } from './box-solid.js';

export const USBC_DEFAULTS = {
  clearance: 0.3,   // holgura por lado, para calibrar
  // Módulo (PROVISIONAL)
  pcbW: 12, pcbL: 14, pcbT: 1.6,
  shellW: 9.0, shellH: 3.3, shellLen: 7.4,
  overhang: 1.5,    // cuánto sobresale el conector por delante de la placa
  seat: 0,          // base del conector respecto a la cara superior de la placa (negativo: montaje hundido)
  solderZone: 3,    // largo libre al fondo de la placa para soldar cables
  // Enchufe: sobremolde del cable (PROVISIONAL)
  plugW: 12, plugH: 6.5,
  // Pieza impresa
  wall: 3, floor: 2.5, relief: 1.0, side: 2.4, stop: 2.0,
  bossW: 5, clampW: 4.4, clampT: 2.5, screwPilot: 1.7, screwClear: 2.2
};

export function buildMount(overrides = {}) {
  const p = { ...USBC_DEFAULTS, ...overrides }, c = p.clearance;
  if (!(c >= 0)) throw new Error('La holgura no puede ser negativa');
  if (p.shellW > p.pcbW) throw new Error('El conector es más ancho que la placa del módulo: revisar las medidas');

  const half = p.pcbW / 2 + c;                 // medio ancho del hueco de la placa
  const length = p.pcbL + 2 * c;               // largo del hueco
  const top = p.floor + p.pcbT;                // cara superior de la placa
  const clampY = c + p.shellLen - p.overhang + 0.6;
  if (clampY + p.clampW > c + p.pcbL - p.solderZone) throw new Error('No cabe la brida entre el conector y la zona de soldadura: placa demasiado corta');

  const shellZ = top + p.seat, mouthZ = shellZ + p.shellH / 2;
  const mouthHalfW = p.shellW / 2 + c, plugHalfW = p.plugW / 2 + c, plugHalfH = p.plugH / 2 + c;
  // Rebaje exterior para que el enchufe llegue al conector si este queda hundido en la pared
  const plugRecess = Math.max(0, Math.min(p.wall, p.wall - (p.overhang - c)));
  const wallHalf = Math.max(half + p.bossW, plugHalfW + 2) + 2;
  const wallH = Math.max(shellZ + p.shellH + c, mouthZ + plugHalfH) + 2;
  const holeX = half + p.bossW / 2, hole = p.screwPilot / 2;

  const add = [[-wallHalf, -p.wall, 0, wallHalf, 0, wallH]];
  const cut = [
    [-mouthHalfW, -p.wall - 1, shellZ - c, mouthHalfW, 0, shellZ + p.shellH + c],
    [-(half - 1.2), 0, p.floor - p.relief, half - 1.2, length, p.floor] // alivio para soldaduras inferiores
  ];
  if (plugRecess > 0) cut.push([-plugHalfW, -p.wall - 1, mouthZ - plugHalfH, plugHalfW, -p.wall + plugRecess, mouthZ + plugHalfH]);
  add.push([-(half + p.side), 0, 0, half + p.side, length + p.stop, p.floor]);
  for (const s of [-1, 1]) {
    const x = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    const box = ([x0, x1], y0, z0, y1, z1) => [x0, y0, z0, x1, y1, z1];
    add.push(box(x(half, half + p.side), 0, 0, length + p.stop, top));       // costado
    add.push(box(x(half - 2, half), length, 0, length + p.stop, top));       // tope trasero (centro libre para cables)
    add.push(box(x(half, half + p.bossW), clampY, 0, clampY + p.clampW, top)); // apoyo del tornillo
    cut.push(box(x(holeX - hole, holeX + hole), clampY + p.clampW / 2 - hole, 1, clampY + p.clampW / 2 + hole, top + 1));
  }
  const clampHoles = [-1, 1].map(s => [s * holeX - p.screwClear / 2, p.clampW / 2 - p.screwClear / 2, -1, s * holeX + p.screwClear / 2, p.clampW / 2 + p.screwClear / 2, p.clampT + 1]);
  const clampHalf = half + p.bossW;

  const at = ([x0, y0, z0, x1, y1, z1]) => [x0, y0 + clampY, z0 + top, x1, y1 + clampY, z1 + top];
  const clampBody = [-clampHalf, 0, 0, clampHalf, p.clampW, p.clampT];

  return {
    params: p,
    parts: {
      base: meshBoxes(add, cut),
      clamp: meshBoxes([clampBody], clampHoles)
    },
    // Cajas en coordenadas del alojamiento, para integrarlo en la lámpara y comprobar solapes
    boxes: {
      base: { add, cut },
      clamp: { add: [at(clampBody)], cut: clampHoles.map(at) },
      pcb: [-p.pcbW / 2, c, p.floor, p.pcbW / 2, c + p.pcbL, top],
      shell: [-p.shellW / 2, c - p.overhang, shellZ, p.shellW / 2, c - p.overhang + p.shellLen, shellZ + p.shellH],
      plug: [-p.plugW / 2, -p.wall - 10, mouthZ - p.plugH / 2, p.plugW / 2, -p.wall + plugRecess, mouthZ + p.plugH / 2]
    },
    info: {
      pocket: { width: 2 * half, length },
      mouth: { width: 2 * mouthHalfW, height: p.shellH + 2 * c },
      plugRecess,
      size: { width: 2 * wallHalf, depth: p.wall + length + p.stop, height: wallH },
      insideDepth: length + p.stop,
      insideHeight: Math.max(wallH, top + p.clampT + 1.5), // 1,5 mm de cabeza de tornillo
      clampY,
      probe: {
        pocket: [0, c + 1, p.floor + p.pcbT / 2],
        mouth: [0, -(p.wall - plugRecess) / 2, mouthZ],
        plug: [0, -p.wall + plugRecess / 2, mouthZ]
      }
    }
  };
}
