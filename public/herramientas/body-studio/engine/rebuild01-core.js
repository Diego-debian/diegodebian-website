(function (root) {
  'use strict';

  function ensureRebuildState(state) {
    if (!state.enclosure) {
      state.enclosure = {
        sizeMode: 'auto',
        width: 67.86,
        height: 61.47,
        depth: 54.14,
        includeBase: true
      };
    }
    if (!state.manufacturing) {
      state.manufacturing = {
        usePrinterProfile: false,
        showBed: false,
        showGrid: true
      };
    }
    if (typeof state.showVirtualScrews !== 'boolean') {
      state.showVirtualScrews = true;
    }
    if (!Array.isArray(state.joints)) {
      state.joints = [
        { id: 'joint_1', name: 'Unión Sup. Izq.', x: -25.2, y: 52.2, screwDia: 3.0, pilotDia: 2.4, bossDia: 6.8, headDia: 5.8, headHeight: 2.2, engagementDepth: 10.0, counterbore: true, enabled: true, cornerAnchor: { x: 'left', y: 'top', dx: 4.3, dy: 4.9 } },
        { id: 'joint_2', name: 'Unión Sup. Der.', x:  25.2, y: 52.2, screwDia: 3.0, pilotDia: 2.4, bossDia: 6.8, headDia: 5.8, headHeight: 2.2, engagementDepth: 10.0, counterbore: true, enabled: true, cornerAnchor: { x: 'right', y: 'top', dx: 4.3, dy: 4.9 } },
        { id: 'joint_3', name: 'Unión Inf. Izq.', x: -26.3, y:  7.6, screwDia: 3.0, pilotDia: 2.4, bossDia: 5.4, headDia: 5.8, headHeight: 2.2, engagementDepth: 10.0, counterbore: true, enabled: true, cornerAnchor: { x: 'left', y: 'bottom', dx: 3.2, dy: 5.0 } },
        { id: 'joint_4', name: 'Unión Inf. Der.', x:  26.3, y:  7.6, screwDia: 3.0, pilotDia: 2.4, bossDia: 5.4, headDia: 5.8, headHeight: 2.2, engagementDepth: 10.0, counterbore: true, enabled: true, cornerAnchor: { x: 'right', y: 'bottom', dx: 3.2, dy: 5.0 } }
      ];
    }
    if (!state.squareClosure || typeof state.squareClosure !== 'object') {
      state.squareClosure = { mode: 'screws', savedScrewJoints: null, magnets: null };
    }
    if (!['screws', 'magnets'].includes(state.squareClosure.mode)) state.squareClosure.mode = 'screws';
    if (!state.squareClosure.magnets || typeof state.squareClosure.magnets !== 'object') {
      state.squareClosure.magnets = {
        shape: 'round', diameterMm: 4, widthMm: 4, lengthMm: 6,
        thicknessMm: 2, clearanceMm: 0.2, positions: []
      };
    }
    if (!Array.isArray(state.holes)) {
      state.holes = [];
    }
    if (!state.cablePassage) state.cablePassage = { enabled: true, width: 5.5, height: 5, radius: 1.5, clearance: 0.5, x: 14.3, y: 5.0 };
    for (const j of state.joints) {
      if (!j.reinforcement || typeof j.reinforcement !== 'object') {
        j.reinforcement = { type: 'rib_dual', thickness: 2.2, height: 24.0 };
      }
      if (typeof j.threadClearanceRadial !== 'number') j.threadClearanceRadial = 0.40;
      if (typeof j.threadClearanceAxial !== 'number') j.threadClearanceAxial = 0.25;
      if (typeof j.throughClearanceRadial !== 'number') j.throughClearanceRadial = 0.35;
      if (typeof j.holeCompensationMm !== 'number') j.holeCompensationMm = 0.00;
      if (typeof j.axialBottomClearance !== 'number') j.axialBottomClearance = 0.50;
      if (typeof j.chamferDepth !== 'number') j.chamferDepth = 1.0;
      if (typeof j.headDia !== 'number' || j.headDia < 6.0) j.headDia = 6.0;
      if (typeof j.headHeight !== 'number' || j.headHeight < 2.8) j.headHeight = 2.8;
    }
    if (root.Closure01 && typeof root.Closure01.ensureClosureState === 'function') {
      root.Closure01.ensureClosureState(state);
    }
    if (Array.isArray(state.components)) {
      for (const c of state.components) {
        if (typeof c.active !== 'boolean') c.active = true;
        if (typeof c.visible !== 'boolean') c.visible = true;
      }
    }
    if (root.Mech02 && typeof root.Mech02.ensureMech02State === 'function') {
      root.Mech02.ensureMech02State(state);
    }
    return state;
  }

  // Las uniones ancladas derivan X/Y de la cavidad; sin cornerAnchor se respeta la posición guardada.
  function resolveJointAnchors(state, env) {
    const wall = state.dfm.wallThickness;
    for (const j of state.joints || []) {
      const a = j.cornerAnchor;
      if (!a) continue;
      const offsetX = env.innerW / 2 - a.dx;
      j.x = Number((env.centerX + (a.x === 'left' ? -offsetX : offsetX)).toFixed(2));
      j.y = Number((a.y === 'top' ? env.topY - wall - a.dy : wall + a.dy).toFixed(2));
    }
  }

  // Ancla una unión existente a su esquina más cercana sin moverla.
  function anchorJointToCorner(j, state, env) {
    const wall = state.dfm.wallThickness;
    const left = j.x < env.centerX;
    const top = j.y > env.centerY;
    j.cornerAnchor = {
      x: left ? 'left' : 'right',
      y: top ? 'top' : 'bottom',
      dx: Number((env.innerW / 2 - Math.abs(j.x - env.centerX)).toFixed(2)),
      dy: Number((top ? env.topY - wall - j.y : j.y - wall).toFixed(2))
    };
  }

  function isComponentActive(c) {
    return Boolean(c && c.active !== false);
  }

  function computeEnvelopeWithValidation(state, getComponentBounds) {
    ensureRebuildState(state);
    let minX = -24, maxX = 24, minY = 4, maxY = 48, minZ = -18, maxZ = 19;
    for (const c of state.components) {
      if (!isComponentActive(c)) continue;
      const b = getComponentBounds(c);
      minX = Math.min(minX, b.minX);
      maxX = Math.max(maxX, b.maxX);
      minY = Math.min(minY, b.minY);
      maxY = Math.max(maxY, b.maxY);
      if (c.type !== 'led_ring') {
        minZ = Math.min(minZ, b.minZ);
        maxZ = Math.max(maxZ, b.maxZ);
      } else {
        maxZ = Math.max(maxZ, 19.6);
      }
    }

    const pad = state.dfm.internalPadding;
    const wall = state.dfm.wallThickness;
    const bevelThickness = Math.min(2.2, wall * 0.7);

    const reqInnerW = Math.max(46, (maxX - minX) + pad * 2);
    const reqInnerH = Math.max(44, (maxY - minY) + pad * 1.6);
    const reqInnerD = Math.max(32, (maxZ - minZ) + pad * 1.4);

    let innerW = reqInnerW;
    let innerH = reqInnerH;
    let innerD = reqInnerD;
    let outerW = innerW + wall * 2;
    let outerH = innerH + wall * 2;
    let outerD = innerD + wall * 2;

    if (state.enclosure.sizeMode === 'explicit') {
      const targetW = Number(state.enclosure.width);
      const targetH = Number(state.enclosure.height);
      const targetD = Number(state.enclosure.depth);
      if (!Number.isFinite(targetW) || !Number.isFinite(targetH) || !Number.isFinite(targetD)) {
        throw new Error('Dimensiones inválidas: ancho, alto y profundidad deben ser valores numéricos en mm.');
      }
      outerW = targetW - bevelThickness * 2;
      outerH = targetH - bevelThickness * 2;
      outerD = targetD - bevelThickness * 2;
      innerW = outerW - wall * 2;
      innerH = outerH - wall * 2;
      innerD = outerD - wall * 2;

      const conflicts = [];
      const minOuterW = reqInnerW + wall * 2 + bevelThickness * 2;
      const minOuterH = reqInnerH + wall * 2 + bevelThickness * 2;
      const minOuterD = reqInnerD + wall * 2 + bevelThickness * 2;
      if (innerW < reqInnerW - 0.01) {
        conflicts.push(`Ancho ${targetW.toFixed(2)} mm < mínimo ${minOuterW.toFixed(2)} mm requerido por componentes`);
      }
      if (innerH < reqInnerH - 0.01) {
        conflicts.push(`Alto ${targetH.toFixed(2)} mm < mínimo ${minOuterH.toFixed(2)} mm requerido por componentes`);
      }
      if (innerD < reqInnerD - 0.01) {
        conflicts.push(`Profundidad ${targetD.toFixed(2)} mm < mínimo ${minOuterD.toFixed(2)} mm requerida por componentes`);
      }
      if (conflicts.length > 0) {
        throw new Error('Conflicto dimensional: ' + conflicts.join('; ') + '. Ajusta las cotas o desactiva/reubica componentes sin modificar tus valores.');
      }
    }

    const isCircular = state.enclosure?.enclosureType === 'circular_threaded';
    const actLed = isCircular ? state.components.find(c => isComponentActive(c) && c.type === 'led_ring') : null;
    const actOled = isCircular ? state.components.find(c => isComponentActive(c) && c.type === 'oled') : null;
    const centerX = isCircular
      ? (actLed ? actLed.pos.x : (actOled ? actOled.pos.x + (actOled.dims?.visOffX || 0) : (minX + maxX) / 2))
      : (minX + maxX) / 2;
    const baseY = 0;
    const centerY = isCircular
      ? (actLed ? actLed.pos.y : (actOled ? actOled.pos.y + (actOled.dims?.visOffY || 0) : baseY + outerH / 2))
      : baseY + outerH / 2;
    const centerZ = (minZ + maxZ) / 2;

    return {
      innerW, innerH, innerD,
      outerW, outerH, outerD,
      totalOuterW: outerW + bevelThickness * 2,
      totalOuterH: outerH + bevelThickness * 2,
      totalOuterD: outerD + bevelThickness * 2,
      bevelThickness,
      centerX, centerY, centerZ,
      frontZ: centerZ + outerD / 2,
      backZ: centerZ - outerD / 2,
      topY: isCircular ? (centerY + outerH / 2) : (baseY + outerH),
      splitZ: centerZ - outerD * 0.18
    };
  }

  function computeJointReinforcementSpec(j, state, env) {
    const wall = state.dfm.wallThickness;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const bossR = j.bossDia / 2;
    const r = j.reinforcement || { type: 'rib_dual', thickness: 2.2, height: 24.0 };
    const type = r.type || 'rib_dual';
    const thickness = Number(r.thickness ?? 2.2);
    const maxColH = Math.max(6.0, cavityFrontZ - env.splitZ + 0.4);
    const reqHeight = Number(r.height ?? 24.0);
    const height = Math.min(reqHeight, maxColH);

    const innerLeftX = env.centerX - env.innerW / 2;
    const innerRightX = env.centerX + env.innerW / 2;
    const innerBottomY = wall;
    const innerTopY = env.topY - wall;

    const dLeft = j.x - innerLeftX;
    const dRight = innerRightX - j.x;
    const nearestWallX = dLeft <= dRight ? innerLeftX : innerRightX;
    const signX = dLeft <= dRight ? -1 : 1;
    const distToXWallMm = Math.max(0, Math.min(dLeft, dRight) - bossR);

    const dBot = j.y - innerBottomY;
    const dTop = innerTopY - j.y;
    const nearestWallY = dBot <= dTop ? innerBottomY : innerTopY;
    const signY = dBot <= dTop ? -1 : 1;
    const distToYWallMm = Math.max(0, Math.min(dBot, dTop) - bossR);

    const wallPenetration = Math.min(wall * 0.45, 1.15);
    const xEnd = nearestWallX + signX * wallPenetration;
    const yEnd = nearestWallY + signY * wallPenetration;

    const frontBoxes = [];
    const backBoxes = [];
    const backH = Math.max(1.5, env.splitZ - (cavityBackZ - 0.5));
    const frontCenterZ = env.splitZ + height / 2;
    const backCenterZ = (cavityBackZ - 0.5 + env.splitZ) / 2;

    if (type === 'rib_dual' || type === 'rib_single') {
      const useX = type === 'rib_dual' || Math.abs(j.x - nearestWallX) <= Math.abs(j.y - nearestWallY);
      const useY = type === 'rib_dual' || Math.abs(j.y - nearestWallY) < Math.abs(j.x - nearestWallX);
      if (useX) {
        const minX = Math.min(j.x, xEnd);
        const maxX = Math.max(j.x, xEnd);
        frontBoxes.push({ w: maxX - minX, h: thickness, d: height, x: (minX + maxX) / 2, y: j.y, z: frontCenterZ, minX, maxX, minY: j.y - thickness / 2, maxY: j.y + thickness / 2, minZ: env.splitZ, maxZ: env.splitZ + height });
        backBoxes.push({ w: maxX - minX, h: thickness, d: backH, x: (minX + maxX) / 2, y: j.y, z: backCenterZ });
      }
      if (useY) {
        const minY = Math.min(j.y, yEnd);
        const maxY = Math.max(j.y, yEnd);
        frontBoxes.push({ w: thickness, h: maxY - minY, d: height, x: j.x, y: (minY + maxY) / 2, z: frontCenterZ, minX: j.x - thickness / 2, maxX: j.x + thickness / 2, minY, maxY, minZ: env.splitZ, maxZ: env.splitZ + height });
        backBoxes.push({ w: thickness, h: maxY - minY, d: backH, x: j.x, y: (minY + maxY) / 2, z: backCenterZ });
      }
    } else if (type === 'integrated') {
      const minX = Math.min(j.x - bossR * 0.5, xEnd);
      const maxX = Math.max(j.x + bossR * 0.5, xEnd);
      const minY = Math.min(j.y - bossR * 0.5, yEnd);
      const maxY = Math.max(j.y + bossR * 0.5, yEnd);
      frontBoxes.push({ w: maxX - minX, h: maxY - minY, d: height, x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: frontCenterZ, minX, maxX, minY, maxY, minZ: env.splitZ, maxZ: env.splitZ + height });
      backBoxes.push({ w: maxX - minX, h: maxY - minY, d: backH, x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: backCenterZ });
    }

    return {
      type,
      thickness,
      requestedHeight: reqHeight,
      height: Number(height.toFixed(2)),
      distToXWallMm: Number(distToXWallMm.toFixed(2)),
      distToYWallMm: Number(distToYWallMm.toFixed(2)),
      wallPenetrationMm: Number(wallPenetration.toFixed(2)),
      frontBoxes,
      backBoxes
    };
  }

  function evaluateJoint(j, state, env, getComponentBounds) {
    const wall = state.dfm.wallThickness;
    const bevel = env.bevelThickness;
    const frontSurfaceZ = env.frontZ + bevel;
    const backSurfaceZ = env.backZ - bevel;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const issues = [];

    const threadClearR = Number(j.threadClearanceRadial ?? 0.40);
    const threadClearA = Number(j.threadClearanceAxial ?? 0.25);
    const throughClearR = Number(j.throughClearanceRadial ?? 0.35);
    const holeComp = Number(j.holeCompensationMm ?? 0.00);
    const axialBottomClear = Number(j.axialBottomClearance ?? 0.50);
    const chamferDepth = Number(j.chamferDepth ?? 1.0);
    const extrusionW = Number(state.dfm?.nozzle) || 0.40;
    const sp = root.FastenerProbetas ? root.FastenerProbetas.FASTENER_SPECS[root.FastenerProbetas.specKeyForDia(j.screwDia)] : { nominalDia: j.screwDia, coreDia: j.screwDia - 0.9, pitch: 1.25, headDia: 6.0, headHeight: 2.8, hexDia: 2.6 };
    const majorThreadDia = sp.nominalDia + threadClearR * 2 + holeComp;
    const receptorRadialWall = (j.bossDia - majorThreadDia) / 2;
    const headHexRadialWall = (Math.max(sp.headDia, j.headDia) - sp.hexDia) / 2;
    const minPrintableWall = Math.max(0.79, extrusionW * 2 - 0.01);

    if (!(threadClearR >= 0.10 && threadClearR <= 0.80)) {
      issues.push(`Holgura radial de rosca (${threadClearR.toFixed(2)} mm) debe estar entre 0.10 y 0.80 mm.`);
    }
    if (!(threadClearA >= 0.05 && threadClearA <= 0.60)) {
      issues.push(`Holgura axial de rosca (${threadClearA.toFixed(2)} mm) debe estar entre 0.05 y 0.60 mm.`);
    }
    if (!(throughClearR >= 0.10 && throughClearR <= 0.80)) {
      issues.push(`Holgura radial pasante (${throughClearR.toFixed(2)} mm) fuera de rango (0.10–0.80 mm).`);
    }
    if (!(holeComp >= -0.20 && holeComp <= 0.60)) {
      issues.push(`Compensación dimensional de agujero (${holeComp.toFixed(2)} mm) fuera de rango (-0.20–0.60 mm).`);
    }
    if (!(axialBottomClear >= 0.20 && axialBottomClear <= 3.0)) {
      issues.push(`Holgura axial al fondo (${axialBottomClear.toFixed(2)} mm) debe estar entre 0.20 y 3.00 mm.`);
    }
    if (!(receptorRadialWall >= minPrintableWall)) {
      issues.push(`Espesor radial del receptor insuficiente (${receptorRadialWall.toFixed(2)} mm < ${minPrintableWall.toFixed(2)} mm para boquilla ${extrusionW.toFixed(2)} mm) en M${sp.nominalDia} sobre columna Ø${j.bossDia} mm.`);
    }
    if (!(headHexRadialWall >= 1.2)) {
      issues.push(`Material alrededor del hexágono de cabeza insuficiente (${headHexRadialWall.toFixed(2)} mm < 1.20 mm).`);
    }
    if (!(j.engagementDepth >= 4.0)) {
      issues.push(`Profundidad de rosca útil (${j.engagementDepth} mm) debe ser >= 4.0 mm.`);
    }

    const pilotTipZ = env.splitZ + j.engagementDepth + axialBottomClear;
    const residualWall = frontSurfaceZ - pilotTipZ;
    if (residualWall < 1.2) {
      issues.push(`Espesor residual insuficiente (${residualWall.toFixed(2)} mm < 1.20 mm) delante del receptor roscado.`);
    }

    const maxOffX = env.innerW / 2 - j.bossDia * 0.35;
    const minY = wall + j.bossDia * 0.35;
    const maxY = env.topY - wall - j.bossDia * 0.35;
    if (Math.abs(j.x - env.centerX) > maxOffX || j.y < minY || j.y > maxY) {
      issues.push(`Posición (${j.x.toFixed(1)}, ${j.y.toFixed(1)}) fuera de la cavidad útil.`);
    }

    const bossR = j.bossDia / 2;
    const conflicts = [];
    for (const c of state.components) {
      if (!isComponentActive(c)) continue;
      if (c.type === 'led_ring') {
        const distXY = Math.hypot(j.x - c.pos.x, j.y - c.pos.y);
        if (distXY < c.dims.outerDia / 2 + bossR + 0.5) {
          conflicts.push(c.name);
        }
        continue;
      }
      const b = getComponentBounds(c);
      const closestX = Math.max(b.minX, Math.min(j.x, b.maxX));
      const closestY = Math.max(b.minY, Math.min(j.y, b.maxY));
      const distXY = Math.hypot(j.x - closestX, j.y - closestY);
      if (distXY < bossR + 0.4) {
        const colMinZ = c.type === 'oled' ? env.splitZ : cavityBackZ;
        const colMaxZ = cavityFrontZ;
        if (b.maxZ > colMinZ && b.minZ < colMaxZ) {
          conflicts.push(c.name);
        }
      }
    }
    const reinf = computeJointReinforcementSpec(j, state, env);
    if (reinf.type !== 'none') {
      if (!(reinf.thickness >= 1.2 && reinf.thickness <= 4.5)) {
        issues.push(`Espesor de refuerzo (${reinf.thickness} mm) debe estar entre 1.2 y 4.5 mm.`);
      }
      if (!(reinf.requestedHeight >= 6.0)) {
        issues.push(`Altura de refuerzo (${reinf.requestedHeight} mm) debe ser >= 6.0 mm.`);
      }
      for (const box of reinf.frontBoxes) {
        for (const c of state.components) {
          if (!isComponentActive(c)) continue;
          if (c.type === 'led_ring') {
            const cx = Math.max(box.minX, Math.min(c.pos.x, box.maxX));
            const cy = Math.max(box.minY, Math.min(c.pos.y, box.maxY));
            if (Math.hypot(cx - c.pos.x, cy - c.pos.y) < c.dims.outerDia / 2 + 0.4) {
              conflicts.push(`Refuerzo↔${c.name}`);
            }
            continue;
          }
          const b = getComponentBounds(c);
          if (box.minX < b.maxX + 0.2 && box.maxX > b.minX - 0.2 && box.minY < b.maxY + 0.2 && box.maxY > b.minY - 0.2 && box.minZ < b.maxZ + 0.2 && box.maxZ > b.minZ - 0.2) {
            conflicts.push(`Refuerzo↔${c.name}`);
          }
        }
        if (state.cablePassage && state.cablePassage.enabled !== false) {
          const cp = state.cablePassage;
          const cpW = (Number(cp.width) || 5.5) + (Number(cp.clearance) || 0.5) * 2;
          const cpH = (Number(cp.height) || 5) + (Number(cp.clearance) || 0.5) * 2;
          if (box.minX < cp.x + cpW / 2 && box.maxX > cp.x - cpW / 2 && box.minY < cp.y + cpH / 2 && box.maxY > cp.y - cpH / 2) {
            conflicts.push('Refuerzo↔Paso OLED');
          }
        }
      }
    }
    if (conflicts.length > 0) {
      issues.push(`Interfiere con: ${[...new Set(conflicts)].join(', ')}.`);
    }

    const backWallTotal = wall + bevel;
    const counterboreActive = Boolean(j.counterbore && backWallTotal >= j.headHeight + 1.2);

    return {
      id: j.id,
      name: j.name,
      valid: issues.length === 0,
      issues,
      axis: 'Z',
      position: { x: j.x, y: j.y, splitZ: env.splitZ },
      screwDia: j.screwDia,
      pilotDia: Number((sp.coreDia + threadClearR * 2 + holeComp).toFixed(2)),
      throughHoleDia: Number((j.screwDia + throughClearR * 2 + holeComp).toFixed(2)),
      threadClearanceRadial: threadClearR,
      threadClearanceAxial: threadClearA,
      threadClearanceDiametral: Number((threadClearR * 2).toFixed(2)),
      throughClearanceRadial: throughClearR,
      holeCompensationMm: holeComp,
      axialBottomClearance: axialBottomClear,
      chamferDepth,
      receptorRadialWallMm: Number(receptorRadialWall.toFixed(2)),
      receptorTargetWarning: receptorRadialWall < 2.0 ? `Pared receptor ${receptorRadialWall.toFixed(2)} mm < objetivo 2.00 mm (limitada por internal_cradle)` : null,
      pitchMm: sp.pitch,
      coreDiaMm: sp.coreDia,
      hexDiaMm: sp.hexDia,
      screwLengthMm: Number((j.engagementDepth + env.splitZ - (counterboreActive ? backSurfaceZ + j.headHeight : backSurfaceZ)).toFixed(2)),
      bossDia: j.bossDia,
      engagementDepth: j.engagementDepth,
      residualWallMm: Number(residualWall.toFixed(2)),
      counterboreActive,
      counterboreDia: counterboreActive ? j.headDia + state.dfm.clearance : null,
      bearingSurfaceZ: counterboreActive ? backSurfaceZ + j.headHeight : backSurfaceZ,
      columnSpanZ: [env.splitZ, cavityFrontZ + 0.6],
      backSleeveSpanZ: [cavityBackZ - 0.5, env.splitZ],
      reinforcement: reinf
    };
  }

  function applyJointsToShells(CSG, THREE, state, env, frontShellCSG, backCoverCSG, getComponentBounds, outerContour) {
    ensureRebuildState(state);
    if (state.enclosure?.enclosureType !== 'circular_threaded' && state.squareClosure.mode === 'magnets') {
      const report = applyMagnetPockets(CSG, THREE, state, env, frontShellCSG, backCoverCSG, getComponentBounds, outerContour);
      root.__lastMagnetReport = report.magnetReport;
      return { ...report, jointReports: [] };
    }
    root.__lastMagnetReport = null;
    resolveJointAnchors(state, env);
    const enabled = state.joints.filter(j => j.enabled !== false);
    const wall = state.dfm.wallThickness;
    const clear = state.dfm.clearance;
    const bevel = env.bevelThickness;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const backSurfaceZ = env.backZ - bevel;
    const jointReports = [];

    for (const j of enabled) {
      const report = evaluateJoint(j, state, env, getComponentBounds);
      jointReports.push(report);
      if (!report.valid) {
        throw new Error(`Unión "${j.name}": ${report.issues.join(' ')}`);
      }

      // 1. FRONT SHELL: Receiver column fused to front inner wall + pilot bore
      const colStartZ = env.splitZ;
      const colEndZ = cavityFrontZ + 0.6;
      const colLen = Math.max(2, colEndZ - colStartZ);
      const colCenterZ = (colStartZ + colEndZ) / 2;
      const colGeom = new THREE.CylinderGeometry(j.bossDia / 2, j.bossDia / 2, colLen, 20);
      const mCol = new THREE.Matrix4().compose(
        new THREE.Vector3(j.x, j.y, colCenterZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      let colCSG = CSG.fromGeometry(colGeom, mCol);
      colGeom.dispose();
      frontShellCSG = frontShellCSG.union(colCSG);

      if (report.reinforcement && report.reinforcement.frontBoxes.length > 0) {
        for (const rb of report.reinforcement.frontBoxes) {
          const rg = new THREE.BoxGeometry(rb.w, rb.h, rb.d);
          const rm = new THREE.Matrix4().makeTranslation(rb.x, rb.y, rb.z);
          frontShellCSG = frontShellCSG.union(CSG.fromGeometry(rg, rm));
          rg.dispose();
        }
      }

      if (root.FastenerProbetas && typeof root.FastenerProbetas.buildReceptorThreadCutterCSG === 'function') {
        const recCutter = root.FastenerProbetas.buildReceptorThreadCutterCSG(CSG, THREE, j, env);
        frontShellCSG = frontShellCSG.subtract(recCutter.cutterCSG);
        const threadedCol = colCSG.subtract(recCutter.cutterCSG);
        report.helicalTravel = root.FastenerProbetas.simulateHelicalScrewTravel(CSG, THREE, j, report, env, threadedCol);
        // Diagnóstico: se muestra como advertencia en Validación; no bloquea la exportación.
      } else {
        const pilotLen = j.engagementDepth + 0.4;
        const pilotCenterZ = env.splitZ + j.engagementDepth / 2 - 0.2;
        const pilotGeom = new THREE.CylinderGeometry(j.pilotDia / 2, j.pilotDia / 2, pilotLen, 16);
        const mPilot = new THREE.Matrix4().compose(
          new THREE.Vector3(j.x, j.y, pilotCenterZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        frontShellCSG = frontShellCSG.subtract(CSG.fromGeometry(pilotGeom, mPilot));
        pilotGeom.dispose();
      }

      // 2. BACK COVER: Mating sleeve boss + through-hole + bearing surface / optional counterbore
      const sleeveStartZ = cavityBackZ - 0.5;
      const sleeveEndZ = env.splitZ;
      const sleeveLen = Math.max(1.5, sleeveEndZ - sleeveStartZ);
      const sleeveCenterZ = (sleeveStartZ + sleeveEndZ) / 2;
      const sleeveGeom = new THREE.CylinderGeometry(j.bossDia / 2, j.bossDia / 2, sleeveLen, 20);
      const mSleeve = new THREE.Matrix4().compose(
        new THREE.Vector3(j.x, j.y, sleeveCenterZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      backCoverCSG = backCoverCSG.union(CSG.fromGeometry(sleeveGeom, mSleeve));
      sleeveGeom.dispose();

      if (report.reinforcement && report.reinforcement.backBoxes.length > 0) {
        for (const rb of report.reinforcement.backBoxes) {
          const rg = new THREE.BoxGeometry(rb.w, rb.h, rb.d);
          const rm = new THREE.Matrix4().makeTranslation(rb.x, rb.y, rb.z);
          backCoverCSG = backCoverCSG.union(CSG.fromGeometry(rg, rm));
          rg.dispose();
        }
      }

      const throughR = (j.screwDia + 2 * Number(j.throughClearanceRadial ?? 0.35) + Number(j.holeCompensationMm ?? 0)) / 2;
      const throughLen = (env.splitZ - backSurfaceZ) + 1.2;
      const throughCenterZ = (backSurfaceZ + env.splitZ) / 2;
      const throughGeom = new THREE.CylinderGeometry(throughR, throughR, throughLen, 16);
      const mThrough = new THREE.Matrix4().compose(
        new THREE.Vector3(j.x, j.y, throughCenterZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      backCoverCSG = backCoverCSG.subtract(CSG.fromGeometry(throughGeom, mThrough));
      throughGeom.dispose();

      if (report.counterboreActive) {
        const cbR = (j.headDia + clear) / 2;
        const cbLen = j.headHeight + 0.4;
        const cbCenterZ = backSurfaceZ + j.headHeight / 2 - 0.2;
        const cbGeom = new THREE.CylinderGeometry(cbR, cbR, cbLen, 20);
        const mCb = new THREE.Matrix4().compose(
          new THREE.Vector3(j.x, j.y, cbCenterZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        backCoverCSG = backCoverCSG.subtract(CSG.fromGeometry(cbGeom, mCb));
        cbGeom.dispose();
      }
    }

    return { frontShellCSG, backCoverCSG, jointReports };
  }

  function magnetFootprint(magnets) {
    const clearance = Number(magnets.clearanceMm);
    if (magnets.shape === 'round') {
      const r = Number(magnets.diameterMm) / 2 + clearance;
      return { minX: -r, maxX: r, minY: -r, maxY: r, radius: r };
    }
    const w = Number(magnets.widthMm) + 2 * clearance;
    const h = (magnets.shape === 'rectangular' ? Number(magnets.lengthMm) : Number(magnets.widthMm)) + 2 * clearance;
    return { minX: -w / 2, maxX: w / 2, minY: -h / 2, maxY: h / 2, width: w, height: h };
  }

  function pointInContour(point, contour) {
    let inside = false;
    for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
      const a = contour[i], b = contour[j];
      if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  function distanceToContour(point, contour) {
    let distance = Infinity;
    for (let i = 0; i < contour.length; i++) {
      const a = contour[i], b = contour[(i + 1) % contour.length];
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      distance = Math.min(distance, Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy)));
    }
    return distance;
  }

  function magnetSupportPoints(position, fp, minPrintable, round, count = 32) {
    const angle = Number(position.rotationDeg || 0) * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle), vertices = [], points = [];
    const add = (x, y) => vertices.push({ x, y });
    if (round) {
      const radius = fp.radius + minPrintable;
      for (let i = 0; i < count; i++) { const a = 2 * Math.PI * i / count; add(radius * Math.cos(a), radius * Math.sin(a)); }
    } else {
      const hx = fp.width / 2 + minPrintable, hy = fp.height / 2 + minPrintable;
      add(-hx, -hy); add(hx, -hy); add(hx, hy); add(-hx, hy);
    }
    const perimeter = [];
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], b = vertices[(i + 1) % vertices.length];
      perimeter.push(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    for (const point of perimeter) points.push({
      x: Number(position.x) + point.x * c - point.y * s,
      y: Number(position.y) + point.x * s + point.y * c
    });
    return points;
  }

  function fitMagnetPositionsToContour(state, env, outerContour) {
    if (typeof outerContour !== 'function') return [];
    const magnets = state.squareClosure.magnets, fp = magnetFootprint(magnets);
    const minPrintable = Math.max(0.8, Number(state.dfm.nozzle || 0.4) * 2), adjusted = [];
    for (const position of magnets.positions || []) {
      const requested = { x: Number(position.x), y: Number(position.y) };
      const fits = candidate => magnetSupportPoints(candidate, fp, minPrintable, magnets.shape === 'round')
        .every(point => outerContour(point.x, point.y));
      if (fits(position)) continue;
      let dx = env.centerX - requested.x, dy = env.centerY - requested.y;
      const length = Math.hypot(dx, dy);
      if (!length) throw new Error(`No se puede desplazar hacia el interior el apoyo ${position.id || ''}.`);
      dx /= length; dy /= length;
      let low = 0, high = 0.001;
      let candidate = { ...position };
      while (high <= 8) {
        candidate = { ...position, x: requested.x + dx * high, y: requested.y + dy * high };
        if (fits(candidate)) break;
        high *= 2;
      }
      if (high > 8) throw new Error(`No se puede alojar el apoyo ${position.id || ''} dentro del contorno de la carcasa.`);
      for (let i = 0; i < 32; i++) {
        const mid = (low + high) / 2;
        candidate = { ...position, x: requested.x + dx * mid, y: requested.y + dy * mid };
        if (fits(candidate)) high = mid; else low = mid;
      }
      position.x = requested.x + dx * high;
      position.y = requested.y + dy * high;
      adjusted.push({ id: position.id || null, requested, resolved: { x: position.x, y: position.y }, displacementMm: high });
    }
    return adjusted;
  }

  function evaluateMagnetSet(state, env, getComponentBounds, THREE, outerContour) {
    const m = state.squareClosure.magnets;
    const positions = Array.isArray(m.positions) ? m.positions : [];
    const issues = [];
    const dims = m.shape === 'round' ? [Number(m.diameterMm)] : [Number(m.widthMm), ...(m.shape === 'rectangular' ? [Number(m.lengthMm)] : [])];
    if (!['round', 'square', 'rectangular'].includes(m.shape)) issues.push('Forma de imán no reconocida.');
    if (dims.some(v => !Number.isFinite(v) || v < 2 || v > 20)) issues.push('Dimensiones del imán deben estar entre 2 y 20 mm.');
    if (!(Number(m.thicknessMm) >= 0.8 && Number(m.thicknessMm) <= 8)) issues.push('Espesor del imán debe estar entre 0.8 y 8 mm.');
    if (!(Number(m.clearanceMm) >= 0 && Number(m.clearanceMm) <= 0.8)) issues.push('Holgura debe estar entre 0 y 0.8 mm.');
    if (positions.length < 2 || positions.length > 8) issues.push('La cantidad de imanes debe estar entre 2 y 8.');
    if (positions.some(p => !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y)))) issues.push('Todas las posiciones requieren X e Y en mm.');
    if (issues.length) return { valid: false, issues, magnets: [] };

    const fp = magnetFootprint(m);
    const wall = Number(state.dfm.wallThickness);
    const minPrintable = Math.max(0.8, Number(state.dfm.nozzle || 0.4) * 2);
    const reports = positions.map((p, index) => {
      const rot = Number(p.rotationDeg || 0) * Math.PI / 180;
      const cos = Math.abs(Math.cos(rot)), sin = Math.abs(Math.sin(rot));
      const halfX = fp.radius ?? (fp.width * cos + fp.height * sin) / 2;
      const halfY = fp.radius ?? (fp.width * sin + fp.height * cos) / 2;
      const localX = Math.abs(Number(p.x) - env.centerX);
      const y = Number(p.y), top = env.topY;
      const bossHalfX = halfX + minPrintable, bossHalfY = halfY + minPrintable;
      const outerMargin = Math.min(env.outerW / 2 - localX - bossHalfX, y - bossHalfY, top - y - bossHalfY);
      const attachesToShell = localX + bossHalfX > env.innerW / 2 + 0.1 || y < wall + bossHalfY || y > top - wall - bossHalfY;
      const residual = minPrintable;
      const localIssues = [];
      if (typeof outerContour === 'function' || (Array.isArray(outerContour) && outerContour.length >= 3)) {
        const supportPoints = magnetSupportPoints(p, fp, minPrintable, m.shape === 'round');
        const insideContour = typeof outerContour === 'function'
          ? point => outerContour(point.x, point.y)
          : point => pointInContour(point, outerContour);
        const outside = supportPoints.filter(point => !insideContour(point));
        if (outside.length) {
          if (Array.isArray(outerContour)) {
            const overshoot = Math.max(...outside.map(point => distanceToContour(point, outerContour)));
            localIssues.push(`apoyo sobresale ${overshoot.toFixed(2)} mm del contorno`);
          } else {
            localIssues.push('el apoyo queda fuera del contorno de la carcasa');
          }
        }
      } else if (outerMargin < -0.01) localIssues.push(`apoyo sobresale ${Math.abs(outerMargin).toFixed(2)} mm del contorno`);
      if (!attachesToShell) localIssues.push('el apoyo no se une a la pared de la carcasa');
      if (residual < minPrintable) localIssues.push(`espesor residual ${residual.toFixed(2)} mm < ${minPrintable.toFixed(2)} mm`);
      for (const c of state.components || []) {
        if (!isComponentActive(c)) continue;
        if (c.type === 'led_ring') {
          if (Math.hypot(Number(p.x) - c.pos.x, Number(p.y) - c.pos.y) < c.dims.outerDia / 2 + Math.max(bossHalfX, bossHalfY)) localIssues.push(`interfiere con ${c.name}`);
          continue;
        }
        const b = getComponentBounds(c);
        const supportDepth = Number(m.thicknessMm) + minPrintable;
        const minZ = env.splitZ - supportDepth, maxZ = env.splitZ + supportDepth;
        if (Number(p.x) - bossHalfX < b.maxX && Number(p.x) + bossHalfX > b.minX && Number(p.y) - bossHalfY < b.maxY && Number(p.y) + bossHalfY > b.minY && minZ < b.maxZ && maxZ > b.minZ) localIssues.push(`interfiere con ${c.name}`);
      }
      for (const hole of state.holes || []) {
        if (hole.enabled === false || !['front_shell', 'back_cover'].includes(hole.target || 'back_cover') || !['front', 'back'].includes(hole.face || 'front')) continue;
        const hx = env.centerX + (Number(hole.u) || 0), hy = env.centerY + (Number(hole.v) || 0);
        const span = Math.max(Number(hole.w) || 8, Number(hole.type === 'circle' ? hole.w : hole.h) || Number(hole.w) || 8) / 2;
        if (Math.abs(Number(p.x) - hx) < bossHalfX + span && Math.abs(Number(p.y) - hy) < bossHalfY + span) localIssues.push(`interfiere con la abertura ${hole.name || hole.id}`);
      }
      for (const anchor of state.keyringAnchors || []) {
        if (anchor.enabled === false || !['front_shell', 'back_cover'].includes(anchor.target)) continue;
        const alongY = anchor.surface === '+x' || anchor.surface === '-x';
        const ax = alongY ? (anchor.surface === '+x' ? env.outerW / 2 : -env.outerW / 2) : env.centerX + Number(anchor.uMm || 0);
        const ay = alongY ? env.centerY + Number(anchor.uMm || 0) : (anchor.surface === '+y' ? env.topY : 0);
        const az = env.centerZ + Number(anchor.zMm || 0);
        const halfAlong = (Number(anchor.widthMm) || 8) / 2 + (Number(anchor.reinforcementMm) || 0);
        const halfZ = (Number(anchor.lengthMm) || 14) / 2 + (Number(anchor.reinforcementMm) || 0);
        if (Math.abs(Number(p.x) - ax) < bossHalfX + halfAlong && Math.abs(Number(p.y) - ay) < bossHalfY + halfAlong && Math.abs(env.splitZ - az) < Number(m.thicknessMm) + minPrintable + halfZ) localIssues.push(`puede interferir con la argolla ${anchor.name || anchor.id}`);
      }
      for (const mount of state.screwlessMounts || []) {
        if (mount.enabled === false || !['front_shell', 'back_cover'].includes(mount.target) || !root.ScrewlessMounts?.getMountWorldTransform || !THREE) continue;
        const tr = root.ScrewlessMounts.getMountWorldTransform(THREE, mount, env, state);
        const radius = Math.max(Number(mount.length || 8), Number(mount.arm2Length || 6), Number(mount.height || 4), Number(mount.supportThickness || 2)) / 2 + minPrintable;
        const supportDepth = Number(m.thicknessMm) + minPrintable;
        if (Math.abs(Number(p.x) - tr.pos.x) < bossHalfX + radius && Math.abs(Number(p.y) - tr.pos.y) < bossHalfY + radius && Math.abs(env.splitZ - tr.pos.z) < supportDepth + radius) localIssues.push(`puede interferir con el soporte ${mount.name || mount.id}`);
      }
      for (let i = 0; i < index; i++) {
        const q = positions[i];
        const qRot = Number(q.rotationDeg || 0) * Math.PI / 180;
        const qx = (fp.radius ?? (fp.width * Math.abs(Math.cos(qRot)) + fp.height * Math.abs(Math.sin(qRot))) / 2) + minPrintable;
        const qy = (fp.radius ?? (fp.width * Math.abs(Math.sin(qRot)) + fp.height * Math.abs(Math.cos(qRot))) / 2) + minPrintable;
        if (Math.abs(Number(p.x) - Number(q.x)) < bossHalfX + qx && Math.abs(Number(p.y) - Number(q.y)) < bossHalfY + qy) localIssues.push(`apoyo solapa con el del imán ${i + 1}`);
      }
      return { id: p.id || `magnet_${index + 1}`, position: { x: Number(p.x), y: Number(p.y), rotationDeg: Number(p.rotationDeg || 0) }, residualWallMm: Number(residual.toFixed(2)), pocketDepthMm: Number(m.thicknessMm), supportDepthMm: Number((Number(m.thicknessMm) + minPrintable).toFixed(2)), supportFootprintMm: { width: Number((bossHalfX * 2).toFixed(2)), height: Number((bossHalfY * 2).toFixed(2)) }, valid: !localIssues.length, issues: localIssues };
    });
    const allIssues = reports.flatMap((r, i) => r.issues.map(issue => `Imán ${i + 1}: ${issue}.`));
    return { valid: allIssues.length === 0, issues: allIssues, magnets: reports, shape: m.shape, count: positions.length, clearanceMm: Number(m.clearanceMm), paired: true, alignment: 'same XY and rotation on both halves' };
  }

  function makeMagnetCutter(CSG, THREE, magnet, position, env, side) {
    const depth = Number(magnet.thicknessMm);
    const z = env.splitZ + (side === 'front' ? depth / 2 : -depth / 2);
    const rot = Number(position.rotationDeg || 0) * Math.PI / 180;
    let geometry;
    if (magnet.shape === 'round') geometry = new THREE.CylinderGeometry(Number(magnet.diameterMm) / 2 + Number(magnet.clearanceMm), Number(magnet.diameterMm) / 2 + Number(magnet.clearanceMm), depth + 0.04, 32);
    else {
      const w = Number(magnet.widthMm) + Number(magnet.clearanceMm) * 2;
      const h = (magnet.shape === 'rectangular' ? Number(magnet.lengthMm) : Number(magnet.widthMm)) + Number(magnet.clearanceMm) * 2;
      geometry = new THREE.BoxGeometry(w, h, depth + 0.04);
    }
    const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot);
    if (magnet.shape === 'round') quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(Number(position.x), Number(position.y), z), quaternion, new THREE.Vector3(1, 1, 1));
    const cutter = CSG.fromGeometry(geometry, matrix);
    geometry.dispose();
    return cutter;
  }

  function makeMagnetSupport(CSG, THREE, magnet, position, env, side, minPrintable) {
    const depth = Number(magnet.thicknessMm) + minPrintable;
    const z = env.splitZ + (side === 'front' ? depth / 2 : -depth / 2);
    const rot = Number(position.rotationDeg || 0) * Math.PI / 180;
    const fp = magnetFootprint(magnet);
    let geometry;
    if (magnet.shape === 'round') geometry = new THREE.CylinderGeometry(fp.radius + minPrintable, fp.radius + minPrintable, depth, 32);
    else geometry = new THREE.BoxGeometry(fp.width + 2 * minPrintable, fp.height + 2 * minPrintable, depth);
    const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot);
    if (magnet.shape === 'round') quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(Number(position.x), Number(position.y), z), quaternion, new THREE.Vector3(1, 1, 1));
    const support = CSG.fromGeometry(geometry, matrix);
    geometry.dispose();
    return support;
  }

  function applyMagnetPockets(CSG, THREE, source, env, frontShellCSG, backCoverCSG, getComponentBounds, outerContour) {
    // El ajuste al contorno vale para este sólido; las posiciones que el usuario guardó no se reescriben.
    const state = { ...source, squareClosure: { ...source.squareClosure, magnets: structuredClone(source.squareClosure.magnets) } };
    const adjustedPositions = fitMagnetPositionsToContour(state, env, outerContour);
    const report = evaluateMagnetSet(state, env, getComponentBounds, THREE, outerContour);
    if (!report.valid) throw new Error(`Cierre magnético: ${report.issues.join(' ')}`);
    report.adjustedPositions = adjustedPositions;
    const minPrintable = Math.max(0.8, Number(state.dfm.nozzle || 0.4) * 2);
    for (const position of state.squareClosure.magnets.positions) {
      frontShellCSG = frontShellCSG.union(makeMagnetSupport(CSG, THREE, state.squareClosure.magnets, position, env, 'front', minPrintable));
      backCoverCSG = backCoverCSG.union(makeMagnetSupport(CSG, THREE, state.squareClosure.magnets, position, env, 'back', minPrintable));
      frontShellCSG = frontShellCSG.subtract(makeMagnetCutter(CSG, THREE, state.squareClosure.magnets, position, env, 'front'));
      backCoverCSG = backCoverCSG.subtract(makeMagnetCutter(CSG, THREE, state.squareClosure.magnets, position, env, 'back'));
    }
    return { frontShellCSG, backCoverCSG, magnetReport: report };
  }

  function createMagnetPreviewMeshes(THREE, state, env, explodeFactor = 0, isExploded = false) {
    const group = new THREE.Group();
    group.name = 'magnet_closure_preview';
    const m = state.squareClosure?.magnets;
    if (!m || state.squareClosure.mode !== 'magnets') return group;
    const mat = new THREE.MeshStandardMaterial({ color: '#4F9DCE', metalness: 0.72, roughness: 0.24, transparent: true, opacity: 0.72, depthWrite: false });
    for (const p of m.positions || []) for (const side of [-1, 1]) {
      const depth = Number(m.thicknessMm);
      const geom = m.shape === 'round'
        ? new THREE.CylinderGeometry(Number(m.diameterMm) / 2, Number(m.diameterMm) / 2, depth, 32)
        : new THREE.BoxGeometry(Number(m.widthMm), m.shape === 'rectangular' ? Number(m.lengthMm) : Number(m.widthMm), depth);
      if (m.shape === 'round') geom.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geom, mat.clone());
      mesh.position.set(Number(p.x), Number(p.y), env.splitZ + side * (depth / 2 + (isExploded ? 62 * explodeFactor : 0)));
      mesh.rotation.z = Number(p.rotationDeg || 0) * Math.PI / 180;
      mesh.userData.referenceOnly = true;
      group.add(mesh);
    }
    return group;
  }

  function createVirtualScrewMeshes(THREE, state, env, explodeFactor, isExploded) {
    const group = new THREE.Group();
    group.name = 'virtual_screws_reference';
    if (!state.showVirtualScrews || !Array.isArray(state.joints)) return group;

    const bevel = env.bevelThickness;
    const wall = state.dfm.wallThickness;
    const backSurfaceZ = env.backZ - bevel;
    const backWallTotal = wall + bevel;
    const explodeZ = isExploded ? -62 * explodeFactor : 0;

    const mat = new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.72, roughness: 0.28 });

    for (const j of state.joints) {
      if (j.enabled === false) continue;
      const counterboreActive = Boolean(j.counterbore && backWallTotal >= j.headHeight + 1.2);
      const headSeatZ = counterboreActive ? backSurfaceZ + j.headHeight : backSurfaceZ;
      const shaftLen = (env.splitZ + j.engagementDepth) - headSeatZ;
      const screwGroup = new THREE.Group();
      screwGroup.userData = { kind: 'joint', id: j.id };

      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(j.headDia / 2, j.headDia / 2, j.headHeight, 16),
        mat
      );
      head.rotation.x = Math.PI / 2;
      head.position.set(j.x, j.y, headSeatZ - j.headHeight / 2 + explodeZ);
      head.userData = { kind: 'joint', id: j.id };
      screwGroup.add(head);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(j.screwDia / 2, j.screwDia / 2, shaftLen, 14),
        mat
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(j.x, j.y, headSeatZ + shaftLen / 2 + explodeZ);
      shaft.userData = { kind: 'joint', id: j.id };
      screwGroup.add(shaft);

      if (isExploded && explodeFactor > 0) {
        // Línea guía desde la punta del tornillo hasta la boca de su alojamiento en la frontal desplazada.
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(j.x, j.y, headSeatZ + shaftLen + explodeZ),
            new THREE.Vector3(j.x, j.y, env.splitZ + 28 * explodeFactor)
          ]),
          new THREE.LineDashedMaterial({ color: 0x00C8E0, dashSize: 2, gapSize: 1.5 })
        );
        line.computeLineDistances();
        screwGroup.add(line);
      }

      group.add(screwGroup);
    }
    return group;
  }

  function createScrewReferenceGeometry(CSG, THREE, joint, report) {
    if (root.FastenerProbetas && typeof root.FastenerProbetas.buildEnclosureScrewCSG === 'function') {
      return root.FastenerProbetas.buildEnclosureScrewCSG(CSG, THREE, joint, report).csg.toGeometry();
    }
    const shaftLen = report.engagementDepth + report.position.splitZ - report.bearingSurfaceZ;
    if (!(shaftLen > 0) || !(joint.screwDia > 0) || !(joint.headDia > 0) || !(joint.headHeight > 0)) {
      throw new Error(`Longitud de tornillo no válida para ${joint.name || joint.id}.`);
    }
    const head = new THREE.CylinderGeometry(joint.headDia / 2, joint.headDia / 2, joint.headHeight, 24);
    const shaft = new THREE.CylinderGeometry(joint.screwDia / 2, joint.screwDia / 2, shaftLen + 0.05, 24);
    head.rotateX(Math.PI / 2);
    shaft.rotateX(Math.PI / 2);
    const headMatrix = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, -joint.headHeight / 2), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    const shaftMatrix = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, shaftLen / 2 - 0.025), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    const solid = CSG.fromGeometry(head, headMatrix).union(CSG.fromGeometry(shaft, shaftMatrix));
    head.dispose(); shaft.dispose();
    return solid.toGeometry();
  }

  function applyCablePassageToCradle(CSG, THREE, cradleCSG, state, oledComps, mcuComps, getComponentBounds) {
    if (!cradleCSG || !state.cablePassage || state.cablePassage.enabled === false) return cradleCSG;
    const p = state.cablePassage;
    const width = Number(p.width), height = Number(p.height), radius = Number(p.radius) || 0;
    if (!(width >= 2 && height >= 2 && radius >= 0 && radius <= Math.min(width, height) / 2)) {
      throw new Error('Paso OLED inválido: ancho y alto deben ser >= 2 mm y el radio no puede superar la mitad de la sección.');
    }
    const oled = oledComps[0], mcu = mcuComps[0];
    if (!oled || !mcu) throw new Error('El paso de cables requiere una OLED y un microcontrolador activos en el diseño.');
    const clearance = Math.max(0, Number(p.clearance) || 0);
    const cutW = width + clearance * 2, cutH = height + clearance * 2;
    const centerX = Number(p.x), centerY = Number(p.y);
    const oledBottom = oled.pos.y - oled.dims.pcbH / 2;
    const mcuBottom = mcu.pos.y - mcu.dims.h / 2;
    if (Math.abs(centerX - oled.pos.x) + cutW / 2 > oled.dims.pcbW / 2 - 0.2 || centerY + cutH / 2 > oledBottom - 0.5 || centerY + cutH / 2 >= mcuBottom) {
      throw new Error(`Paso OLED inviable: la sección debe quedar bajo la placa OLED (borde ${oledBottom.toFixed(2)} mm) y la ESP32 (borde ${mcuBottom.toFixed(2)} mm), y dentro de la zona inferior de la OLED.`);
    }
    const startZ = mcu.pos.z + (Number(mcu.dims.d) || 4.6) / 2 + 0.2;
    const endZ = oled.pos.z - (Number(oled.dims.pcbT) || 1.6) + 0.2;
    if (!(endZ > startZ)) throw new Error('Paso OLED inviable: la OLED y el microcontrolador no dejan un tramo continuo de canal en la cuna.');
    const minX = centerX - cutW / 2, maxX = centerX + cutW / 2;
    const minY = centerY - cutH / 2, maxY = centerY + cutH / 2;
    const oledFrameLowerEdge = oled.pos.y - (oled.dims.pcbH + 4.0) / 2;
    if (maxY <= oledFrameLowerEdge + 0.2) throw new Error(`Paso OLED inválido: la sección no cruza el marco de soporte, cuyo borde inferior está en ${oledFrameLowerEdge.toFixed(2)} mm.`);
    for (const comp of state.components.filter(c => isComponentActive(c))) {
      if (!getComponentBounds) continue;
      const b = getComponentBounds(comp);
      const overlaps = minX < b.maxX + 0.2 && maxX > b.minX - 0.2 && minY < b.maxY + 0.2 && maxY > b.minY - 0.2 && startZ < b.maxZ + 0.2 && endZ > b.minZ - 0.2;
      if (overlaps) throw new Error(`Paso OLED rechazado: la ruta ${cutW.toFixed(1)} × ${cutH.toFixed(1)} mm a (${centerX.toFixed(1)}, ${centerY.toFixed(1)}) interfiere con ${comp.name}.`);
    }
    const shape = makeRoundedRectShape2D(THREE, cutW, cutH, Math.min(radius + clearance, cutW * 0.49, cutH * 0.49));
    const geom = new THREE.ExtrudeGeometry(shape, { depth: endZ - startZ, bevelEnabled: false, curveSegments: 12 });
    geom.translate(centerX, centerY, startZ);
    const cutter = CSG.fromGeometry(geom);
    geom.dispose();
    return cradleCSG.subtract(cutter);
  }

  function makeRoundedRectShape2D(THREE, w, h, r) {
    const rr = Math.min(Math.max(0.05, r), w * 0.49, h * 0.49);
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + rr, y);
    s.lineTo(x + w - rr, y);
    s.quadraticCurveTo(x + w, y, x + w, y + rr);
    s.lineTo(x + w, y + h - rr);
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    s.lineTo(x + rr, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - rr);
    s.lineTo(x, y + rr);
    s.quadraticCurveTo(x, y, x + rr, y);
    return s;
  }

  function buildHoleCutterGeometryAndMatrix(THREE, hole, env, wall) {
    const bevel = env.bevelThickness || Math.min(2.2, wall * 0.7);
    const outerR = env.outerDiaMm ? (env.outerDiaMm / 2) : null;
    const defaultDepth = outerR
      ? Math.min(outerR * 0.85, Math.max(8, wall * 2.5 + 3.0))
      : Math.max(8, wall * 4.5);
    const cutDepth = hole.depth > 0 ? hole.depth : defaultDepth;
    const type = hole.type || 'circle';
    const w = Math.max(1.0, Number(hole.w) || 8.0);
    const h = Math.max(1.0, Number(hole.h) || w);
    const rad = type === 'usbc'
      ? Math.min(Number(hole.radius) || 1.6, w * 0.49, h * 0.49)
      : Math.min(Number(hole.radius) || 2.0, w * 0.49, h * 0.49);

    let geom;
    if (type === 'circle') {
      geom = new THREE.CylinderGeometry(w / 2, w / 2, cutDepth, 24);
      geom.rotateX(Math.PI / 2);
    } else if (type === 'rect') {
      geom = new THREE.BoxGeometry(w, h, cutDepth);
    } else {
      const shape = makeRoundedRectShape2D(THREE, w, h, rad);
      geom = new THREE.ExtrudeGeometry(shape, { depth: cutDepth, bevelEnabled: false, curveSegments: 10 });
      geom.translate(0, 0, -cutDepth / 2);
    }

    const u = Number(hole.u) || 0;
    const v = Number(hole.v) || 0;
    const rotRad = THREE.MathUtils.degToRad(Number(hole.rot) || 0);
    const face = hole.face || 'front';

    let pos = new THREE.Vector3();
    let quat = new THREE.Quaternion();

    if (face === 'cylindrical' || (outerR && ['top', 'bottom', 'left', 'right'].includes(face))) {
      const rSurf = outerR || (Math.max(env.outerW, env.outerH) / 2 + bevel);
      const rCenter = rSurf - wall * 0.4;
      let angDeg = 0;
      let zPos = env.centerZ + v;
      let tangentOff = 0;
      if (face === 'cylindrical') {
        angDeg = Number(hole.angleDeg ?? u) || 0;
        zPos = env.centerZ + v;
      } else if (face === 'right') {
        angDeg = 0; tangentOff = 0; zPos = env.centerZ + u;
      } else if (face === 'top') {
        angDeg = 90; tangentOff = u; zPos = env.centerZ + v;
      } else if (face === 'left') {
        angDeg = 180; tangentOff = 0; zPos = env.centerZ + u;
      } else if (face === 'bottom') {
        angDeg = 270; tangentOff = u; zPos = env.centerZ + v;
      }
      const angRad = THREE.MathUtils.degToRad(angDeg);
      const nx = Math.cos(angRad);
      const ny = Math.sin(angRad);
      const tx = -ny;
      const ty = nx;
      if (face === 'left' || face === 'right') {
        pos.set(env.centerX + nx * rCenter, env.centerY + v, zPos);
      } else {
        pos.set(env.centerX + nx * rCenter + tx * tangentOff, env.centerY + ny * rCenter + ty * tangentOff, zPos);
      }
      // Orient local +Z along outward radial normal (nx, ny, 0) and local +Y along +Z (or tangential), then apply rotRad around normal
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(-ny, nx, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(nx, ny, 0)
      );
      quat.setFromRotationMatrix(basis);
      if (rotRad !== 0) {
        quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rotRad));
      }
    } else if (face === 'front') {
      pos.set(env.centerX + u, env.centerY + v, env.frontZ + bevel - wall * 0.4);
      quat.setFromEuler(new THREE.Euler(0, 0, rotRad));
    } else if (face === 'back') {
      pos.set(env.centerX + u, env.centerY + v, env.backZ - bevel + wall * 0.4);
      quat.setFromEuler(new THREE.Euler(0, Math.PI, rotRad));
    } else if (face === 'top') {
      pos.set(env.centerX + u, env.topY + bevel, env.centerZ + v);
      quat.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, rotRad));
    } else if (face === 'bottom') {
      pos.set(env.centerX + u, 0, env.centerZ + v);
      quat.setFromEuler(new THREE.Euler(Math.PI / 2, 0, rotRad));
    } else if (face === 'right') {
      pos.set(env.centerX + env.outerW / 2 + bevel, env.centerY + v, env.centerZ + u);
      quat.setFromEuler(new THREE.Euler(0, Math.PI / 2, rotRad));
    } else if (face === 'left') {
      pos.set(env.centerX - env.outerW / 2 - bevel, env.centerY + v, env.centerZ + u);
      quat.setFromEuler(new THREE.Euler(0, -Math.PI / 2, rotRad));
    }

    const matrix = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
    return { geom, matrix, center: pos.clone(), face };
  }

  function evaluateHolesMechanical(state, env, closureReport, getComponentBounds) {
    const holes = Array.isArray(state.holes) ? state.holes : [];
    const isCirc = state.enclosure?.enclosureType === 'circular_threaded';
    const wall = Number(state.dfm?.wallThickness) || 2.5;
    const reports = [];

    for (const hole of holes) {
      if (hole.enabled === false) continue;
      const warnings = [];
      const w = Math.max(1.0, Number(hole.w) || 8.0);
      const h = hole.type === 'circle' ? w : Math.max(1.0, Number(hole.h) || w);
      const halfSpan = Math.max(w, h) / 2;
      const face = hole.face || 'front';
      const u = Number(hole.u) || 0;
      const v = Number(hole.v) || 0;
      const target = hole.target || 'back_cover';

      if (isCirc && closureReport) {
        const zCenter = (face === 'cylindrical' || face === 'top' || face === 'bottom')
          ? (env.centerZ + v)
          : (face === 'left' || face === 'right') ? (env.centerZ + u) : null;

        if (zCenter !== null) {
          const zMin = zCenter - halfSpan;
          const zMax = zCenter + halfSpan;
          const eng = Number(closureReport.engagementLenMm) || 7.5;
          if (typeof closureReport.splitFrontZ === 'number') {
            if (zMin < closureReport.splitFrontZ + eng && zMax > closureReport.splitFrontZ) {
              warnings.push('Conflicto con rosca frontal / plano de separación.');
            }
          }
          if (typeof closureReport.splitBackZ === 'number') {
            if (zMin < closureReport.splitBackZ + eng && zMax > closureReport.splitBackZ) {
              warnings.push('Conflicto con rosca posterior / plano de separación.');
            }
          }
          if (face === 'bottom' || (face === 'cylindrical' && Math.abs(((Number(hole.angleDeg ?? u) || 0) % 360 + 360) % 360 - 270) < 35)) {
            warnings.push('Zona inferior próxima a la base plana integrada.');
          }
        }
        if (target === 'center_body' && !closureReport.isThreePiece) {
          warnings.push('La pieza central solo existe en la variante circular de 3 piezas.');
        }
        if (face === 'front') {
          for (const c of (state.components || []).filter(x => x.active !== false && (x.type === 'oled' || x.type === 'led_ring'))) {
            const hx = env.centerX + u, hy = env.centerY + v;
            const r = Math.hypot(hx - c.pos.x, hy - c.pos.y);
            const compR = c.type === 'led_ring' ? (c.dims.outerDia / 2 + 2) : (Math.hypot(c.dims.pcbW, c.dims.pcbH) / 2);
            if (r < compR + halfSpan) {
              warnings.push(`Proximidad o interferencia con alojamiento frontal (${c.name}).`);
            }
          }
        }
      }

      if (getComponentBounds && (face === 'front' || face === 'back')) {
        const hx = env.centerX + u, hy = env.centerY + v;
        const hz = face === 'front' ? env.frontZ : env.backZ;
        for (const c of (state.components || []).filter(x => x.active !== false)) {
          const b = getComponentBounds(c);
          if (hx + halfSpan > b.minX && hx - halfSpan < b.maxX &&
              hy + halfSpan > b.minY && hy - halfSpan < b.maxY &&
              hz + wall > b.minZ && hz - wall < b.maxZ) {
            warnings.push(`Posible interferencia con componente (${c.name}).`);
          }
        }
      }

      reports.push({ id: hole.id, name: hole.name, target, face, warnings });
    }
    return reports;
  }

  function applyHolesToParts(CSG, THREE, state, env, wall, partsMap) {
    ensureRebuildState(state);
    for (const hole of state.holes) {
      if (hole.enabled === false) continue;
      const targetKey = hole.target || 'back_cover';
      const targetCSG = partsMap[targetKey];
      if (!targetCSG) continue;
      const { geom, matrix } = buildHoleCutterGeometryAndMatrix(THREE, hole, env, wall);
      partsMap[targetKey] = targetCSG.subtract(CSG.fromGeometry(geom, matrix));
      geom.dispose();
    }
    return partsMap;
  }

  function createHolePreviewMesh(THREE, hole, env, wall) {
    const { geom, matrix } = buildHoleCutterGeometryAndMatrix(THREE, hole, env, wall);
    const mat = new THREE.MeshBasicMaterial({ color: '#00C8E0', transparent: true, opacity: 0.55, wireframe: false, depthTest: true });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.applyMatrix4(matrix);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geom),
      new THREE.LineBasicMaterial({ color: '#FFFFFF' })
    );
    mesh.add(edges);
    return mesh;
  }

  function buildButtonCapCSG(CSG, THREE, btn, env, wall) {
    const d = btn.dims;
    const capR = d.dia / 2;
    const extH = d.extH || 3.5;
    const flangeH = 1.4;
    const flangeY = env.topY - wall - 0.3;
    const stemBottomY = flangeY;
    const stemTopY = env.topY + extH;
    const stemH = Math.max(2.0, stemTopY - stemBottomY);
    const stemCenterY = (stemBottomY + stemTopY) / 2;

    const stem = new THREE.CylinderGeometry(capR, capR, stemH, 16);
    const flange = new THREE.CylinderGeometry(capR + 1.6, capR + 1.6, flangeH, 16);
    const mStem = new THREE.Matrix4().makeTranslation(btn.pos.x, stemCenterY, btn.pos.z);
    const mFlange = new THREE.Matrix4().makeTranslation(btn.pos.x, flangeY, btn.pos.z);
    const capCSG = CSG.fromGeometry(stem, mStem).union(CSG.fromGeometry(flange, mFlange));
    stem.dispose();
    flange.dispose();
    return capCSG;
  }

  function buildInternalCradleCSG(CSG, THREE, env, wall, baseH, includeBase, oledComps, mcuComps) {
    let cradleCSG = null;
    const addBox = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const p = CSG.fromGeometry(g, new THREE.Matrix4().makeTranslation(x, y, z));
      g.dispose();
      cradleCSG = cradleCSG ? cradleCSG.union(p) : p;
    };

    const railX = Math.min(env.innerW * 0.36, 21.0);
    const railY = Math.max(baseH + 14, env.centerY - 4);
    let minZ = -10.5;
    let maxZ = 14.5;

    for (const oled of oledComps) {
      const d = oled.dims;
      const frameW = d.pcbW + 4.0;
      const frameH = d.pcbH + 4.0;
      const frameT = 2.4;
      const frameZ = oled.pos.z - d.pcbT - frameT / 2;
      maxZ = Math.max(maxZ, frameZ + frameT / 2);

      const outerF = new THREE.BoxGeometry(frameW, frameH, frameT);
      const mF = new THREE.Matrix4().makeTranslation(oled.pos.x, oled.pos.y, frameZ);
      let fCSG = CSG.fromGeometry(outerF, mF);
      outerF.dispose();

      const holeF = new THREE.BoxGeometry(Math.max(8, d.pcbW - 9), Math.max(8, d.pcbH - 9), frameT + 4);
      fCSG = fCSG.subtract(CSG.fromGeometry(holeF, mF));
      holeF.dispose();

      const hx = (d.holeSpacingX || d.pcbW - 5) / 2;
      const hy = (d.holeSpacingY || d.pcbH - 5) / 2;
      const hr = Math.max(0.8, (d.holeDia || 2.2) / 2);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const mh = new THREE.CylinderGeometry(hr, hr, frameT + 4, 8);
          const mm = new THREE.Matrix4().compose(
            new THREE.Vector3(oled.pos.x + sx * hx, oled.pos.y + sy * hy, frameZ),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
            new THREE.Vector3(1, 1, 1)
          );
          fCSG = fCSG.subtract(CSG.fromGeometry(mh, mm));
          mh.dispose();
        }
      }
      cradleCSG = cradleCSG ? cradleCSG.union(fCSG) : fCSG;

      // Cross-bridges connecting OLED frame to side rails
      for (const side of [-1, 1]) {
        const targetX = env.centerX + side * railX;
        const edgeX = oled.pos.x + side * (frameW / 2 - 1.0);
        const spanW = Math.abs(targetX - edgeX) + 3.0;
        addBox(spanW, 4.0, frameT, (targetX + edgeX) / 2, railY, frameZ);
      }
    }

    for (const mcu of mcuComps) {
      const d = mcu.dims;
      const trayW = d.w + 3.2;
      const trayH = d.h + 3.2;
      const trayT = 2.2;
      const trayZ = mcu.pos.z + d.d / 2 + 1.3;
      minZ = Math.min(minZ, trayZ - trayT / 2);

      addBox(trayW, trayH, trayT, mcu.pos.x, mcu.pos.y, trayZ);
      for (const side of [-1, 1]) {
        const targetX = env.centerX + side * railX;
        const edgeX = mcu.pos.x + side * (trayW / 2 - 1.0);
        const spanW = Math.abs(targetX - edgeX) + 3.0;
        addBox(spanW, 4.0, trayT, (targetX + edgeX) / 2, railY, trayZ);
      }
    }

    if (cradleCSG) {
      const railLen = Math.max(10, (maxZ - minZ) + 2.0);
      const railCenterZ = (minZ + maxZ) / 2;
      const floorY = includeBase ? baseH : wall;
      const legH = Math.max(6, railY - floorY + 2.0);
      const legCenterY = (railY + floorY) / 2;

      for (const side of [-1, 1]) {
        const rx = env.centerX + side * railX;
        addBox(3.0, 4.0, railLen, rx, railY, railCenterZ);
        addBox(3.0, legH, 4.0, rx, legCenterY, env.centerZ);
      }
    }

    return cradleCSG;
  }

  root.Rebuild01Core = {
    ensureRebuildState,
    resolveJointAnchors,
    anchorJointToCorner,
    computeEnvelopeWithValidation,
    evaluateJoint,
    applyJointsToShells,
    evaluateMagnetSet,
    createMagnetPreviewMeshes,
    createVirtualScrewMeshes,
    createScrewReferenceGeometry,
    buildHoleCutterGeometryAndMatrix,
    applyHolesToParts,
    createHolePreviewMesh,
    evaluateHolesMechanical,
    buildButtonCapCSG,
    buildInternalCradleCSG,
    applyCablePassageToCradle,
    computeJointReinforcementSpec,
    isComponentActive
  };
})(typeof window !== 'undefined' ? window : globalThis);
