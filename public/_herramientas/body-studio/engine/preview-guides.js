/* BODY-PERF-02 — Guías de vista previa (líneas discontinuas ámbar).
 * Son APROXIMADAS: indican qué parámetro cambia mientras se calcula el sólido. Nunca se exportan
 * ni sustituyen a la geometría validada; no contienen fórmulas de fabricación. */
(function (root) {
  'use strict';

  function create(THREE, before, state, env, closureReport) {
    const group = new THREE.Group();
    const differs = pick => JSON.stringify(pick(before) ?? null) !== JSON.stringify(pick(state) ?? null);
    const line = points => {
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const mesh = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: 0xFBBF24, dashSize: 1.6, gapSize: 0.9, depthTest: false, transparent: true }));
      mesh.computeLineDistances();
      mesh.renderOrder = 997;
      group.add(mesh);
    };
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    const circle = (cx, cy, z, r) => line(Array.from({ length: 65 }, (_, i) => v(cx + Math.cos(i / 64 * Math.PI * 2) * r, cy + Math.sin(i / 64 * Math.PI * 2) * r, z)));
    const rect = (cx, cy, z, w, h) => line([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => v(cx + a * w / 2, cy + b * h / 2, z)));
    const box = (cx, cy, cz, w, h, d) => {
      rect(cx, cy, cz - d / 2, w, h);
      rect(cx, cy, cz + d / 2, w, h);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) line([v(cx + a * w / 2, cy + b * h / 2, cz - d / 2), v(cx + a * w / 2, cy + b * h / 2, cz + d / 2)]);
    };

    const enc = state.enclosure || {};
    const circular = enc.enclosureType === 'circular_threaded';
    const explicit = enc.sizeMode === 'explicit';
    const W = explicit ? enc.width : env.totalOuterW;
    const H = explicit ? enc.height : env.totalOuterH;
    const D = explicit ? enc.depth : env.totalOuterD;
    const wall = state.dfm.wallThickness;
    const { centerX: cx, centerY: cy, centerZ: cz } = env;
    const outerR = (closureReport?.outerDiaMm ?? Math.max(W, H)) / 2;

    // Pared: contorno interior resultante.
    if (differs(s => s.dfm.wallThickness)) {
      const depth = D - wall * 2;
      if (circular) {
        for (const z of [cz - depth / 2, cz, cz + depth / 2]) circle(cx, cy, z, outerR - wall);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line([v(cx + a * (outerR - wall), cy + b * (outerR - wall), cz - depth / 2), v(cx + a * (outerR - wall), cy + b * (outerR - wall), cz + depth / 2)]);
      } else {
        box(cx, cy, cz, W - wall * 2, H - wall * 2, depth);
      }
    }

    // Rosca: hélices macho y hembra con paso, vueltas, altura y holguras.
    if (circular && differs(s => s.circularThread)) {
      const t = state.circularThread || {};
      const pitch = t.pitchMm ?? 3, turns = t.turns ?? 2.5, height = t.threadHeightMm ?? 1.1;
      const radius = outerR - (t.minResidualWallMm ?? 2.4);
      const z0 = closureReport?.splitFrontZ ?? env.splitZ ?? cz;
      for (const [r, dz] of [[radius, 0], [radius - height, 0], [radius + (t.radialClearanceMm ?? 0.4), t.axialClearanceMm ?? 0.25]]) {
        line(Array.from({ length: Math.round(turns * 48) + 1 }, (_, i) => {
          const a = i / 48 * Math.PI * 2;
          return v(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0 + dz + i / 48 * pitch);
        }));
      }
    }

    // Refuerzos laterales de la carcasa cuadrada.
    if (!circular && differs(s => [s.enclosure.lateralMaxSpanMm, s.enclosure.lateralReinforcementMm, s.enclosure.lateralFilletMm])) {
      const span = enc.lateralMaxSpanMm || 30, thick = enc.lateralReinforcementMm || 2, depth = D - wall * 2;
      const count = Math.max(1, Math.ceil(depth / span) - 1);
      for (let i = 1; i <= count; i++) {
        const z = cz - depth / 2 + depth * i / (count + 1);
        for (const side of [-1, 1]) box(cx + side * (W / 2 - wall - thick / 2), cy, z, thick, H - wall * 2, thick);
      }
    }

    // LED: ventana, radios, alojamiento y paso de cables.
    for (const led of state.components.filter(c => c.type === 'led_ring' && c.active !== false)) {
      const old = before.components.find(c => c.id === led.id);
      if (JSON.stringify(old?.dims) === JSON.stringify(led.dims) && JSON.stringify(old?.pos) === JSON.stringify(led.pos)) continue;
      const d = led.dims, front = env.frontZ + 0.4;
      const inner = (d.winInnerDia ?? d.innerDia) / 2, outer = (d.winOuterDia ?? d.outerDia) / 2;
      circle(led.pos.x, led.pos.y, front, inner);
      circle(led.pos.x, led.pos.y, front, outer);
      circle(led.pos.x, led.pos.y, front - (d.pocketDepth ?? d.h ?? 3.2), d.outerDia / 2 + (d.mountClearance ?? 0.2));
      const spokes = d.spokeCount || 6, half = (d.spokeWidth ?? 2.5) / 2;
      for (let i = 0; i < spokes; i++) {
        const a = (d.rotationDeg ?? 15) * Math.PI / 180 + i / spokes * Math.PI * 2;
        for (const off of [-half, half]) {
          line([inner, outer].map(r => v(led.pos.x + Math.cos(a) * r - Math.sin(a) * off, led.pos.y + Math.sin(a) * r + Math.cos(a) * off, front)));
        }
      }
      if (d.ledCableEnabled !== false) {
        const a = (d.ledCableAngleDeg ?? 270) * Math.PI / 180, r = (inner + outer) / 2;
        box(led.pos.x + Math.cos(a) * r, led.pos.y + Math.sin(a) * r, front - (d.ledCableHeight ?? 3.5) / 2, d.ledCableWidth ?? 5, d.ledCableWidth ?? 5, d.ledCableHeight ?? 3.5);
      }
    }

    // Asientos frontales LED / OLED.
    if (differs(s => s.frontSeats)) {
      const f = state.frontSeats || {}, z = env.frontZ - wall - (f.reliefHeightMm ?? 2);
      const t = f.reliefThicknessMm ?? 1.6;
      for (const c of state.components.filter(c => c.active !== false)) {
        if (c.type === 'led_ring') {
          const r = c.dims.outerDia / 2 + (f.ledRadialClearanceMm ?? 0.4);
          circle(c.pos.x, c.pos.y, z, r);
          circle(c.pos.x, c.pos.y, z, r + t);
        } else if (c.type === 'oled') {
          const gap = f.oledSideClearanceMm ?? 0.35;
          rect(c.pos.x, c.pos.y, z, c.dims.pcbW + gap * 2, c.dims.pcbH + gap * 2);
          rect(c.pos.x, c.pos.y, z, c.dims.pcbW + (gap + t) * 2, c.dims.pcbH + (gap + t) * 2);
        }
      }
    }

    // Refuerzo y receptor de las uniones editadas.
    for (const joint of state.joints || []) {
      const old = (before.joints || []).find(j => j.id === joint.id);
      if (JSON.stringify(old) === JSON.stringify(joint)) continue;
      const z = env.splitZ ?? cz, r = joint.reinforcement || {};
      circle(joint.x, joint.y, z, (joint.bossDia || 7) / 2);
      circle(joint.x, joint.y, z, (joint.screwDia || 3) / 2 + (joint.throughClearanceRadial ?? 0.35));
      if (r.type !== 'none') box(joint.x, joint.y, z + (r.height || 24) / 2, r.thickness || 2.2, joint.bossDia || 7, r.height || 24);
    }

    return group;
  }

  root.PreviewGuides = { create };
})(window);
