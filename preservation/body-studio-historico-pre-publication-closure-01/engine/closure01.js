(function (root) {
  'use strict';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function ensureClosureState(state) {
    if (!state.enclosure) {
      state.enclosure = {
        sizeMode: 'auto',
        width: 67.86,
        height: 61.47,
        depth: 54.14,
        includeBase: true
      };
    }
    if (!['square', 'circular_threaded'].includes(state.enclosure.enclosureType)) {
      state.enclosure.enclosureType = 'square';
    }
    if (typeof state.enclosure.lateralMaxSpanMm !== 'number') state.enclosure.lateralMaxSpanMm = 12.0;
    if (typeof state.enclosure.lateralReinforcementMm !== 'number') state.enclosure.lateralReinforcementMm = 3.0;
    if (typeof state.enclosure.lateralFilletMm !== 'number') state.enclosure.lateralFilletMm = 0.75;
    if ('lateralVentsEnabled' in state.enclosure) delete state.enclosure.lateralVentsEnabled;

    if (!state.circularThread || typeof state.circularThread !== 'object') {
      state.circularThread = {};
    }
    const ct = state.circularThread;
    if (typeof ct.pitchMm !== 'number') ct.pitchMm = 3.0;
    if (typeof ct.threadHeightMm !== 'number') ct.threadHeightMm = 1.1;
    if (typeof ct.radialClearanceMm !== 'number') ct.radialClearanceMm = 0.40;
    if (typeof ct.axialClearanceMm !== 'number') ct.axialClearanceMm = 0.25;
    if (typeof ct.turns !== 'number') ct.turns = 2.5;
    if (typeof ct.leadInChamferDeg !== 'number') ct.leadInChamferDeg = 45;
    if (typeof ct.rootFilletMm !== 'number') ct.rootFilletMm = 0.50;
    if (typeof ct.minResidualWallMm !== 'number') ct.minResidualWallMm = 2.40;
    if ('safetyScrewDia' in ct) delete ct.safetyScrewDia;
    if ('safetyScrews' in ct) delete ct.safetyScrews;
    if (typeof ct.modularThreePiece !== 'boolean') ct.modularThreePiece = false;
    if (typeof ct.modularThresholdMm !== 'number') ct.modularThresholdMm = 80.0;

    if (!state.frontSeats || typeof state.frontSeats !== 'object') {
      state.frontSeats = {};
    }
    const fs = state.frontSeats;
    if (typeof fs.ledRadialClearanceMm !== 'number') fs.ledRadialClearanceMm = 0.40;
    if (typeof fs.oledSideClearanceMm !== 'number') fs.oledSideClearanceMm = 0.35;
    if (typeof fs.reliefHeightMm !== 'number') fs.reliefHeightMm = 2.0;
    if (typeof fs.oledSupportHeightMm !== 'number') fs.oledSupportHeightMm = 6.0;
    if (typeof fs.reliefThicknessMm !== 'number') fs.reliefThicknessMm = 1.6;
    if (typeof fs.leadInChamferMm !== 'number') fs.leadInChamferMm = 0.5;
    if (typeof fs.filletMm !== 'number') fs.filletMm = 0.5;

    if (Array.isArray(state.joints)) {
      for (const j of state.joints) {
        if (typeof j.threadClearanceRadial !== 'number') j.threadClearanceRadial = 0.40;
        if (typeof j.threadClearanceAxial !== 'number') j.threadClearanceAxial = 0.25;
        if (typeof j.throughClearanceRadial !== 'number') j.throughClearanceRadial = 0.35;
        if (typeof j.holeCompensationMm !== 'number') j.holeCompensationMm = 0.00;
        if (typeof j.axialBottomClearance !== 'number') j.axialBottomClearance = 0.50;
      }
    }
    return state;
  }

  /**
   * Square enclosure lateral reinforcements & interspersed small openings.
   * Decouples opening span from total enclosure depth so unsupported spans stay <= lateralMaxSpanMm.
   */
  function applySquareLateralReinforcements(CSG, THREE, hollowShellCSG, env, state, getComponentBounds) {
    ensureClosureState(state);
    const enc = state.enclosure;
    const wall = state.dfm.wallThickness;
    const margin = 3.0;
    const zMin = env.backZ + wall + margin;
    const zMax = env.backZ + wall + env.innerD - margin;
    const usableSpan = Math.max(4.0, zMax - zMin);

    const maxSpan = clamp(Number(enc.lateralMaxSpanMm) || 12.0, 4.0, 24.0);
    const ribT = clamp(Number(enc.lateralReinforcementMm) || 3.0, 1.5, 6.0);
    const fillet = clamp(Number(enc.lateralFilletMm) || 0.75, 0.5, 1.0);

    const bayCount = Math.max(1, Math.ceil(usableSpan / maxSpan));
    const ribCount = Math.max(0, bayCount - 1);
    const bayLen = Math.max(2.0, (usableSpan - ribCount * ribT) / bayCount);

    const ribDepth = 2.0;
    const ribH = Math.min(12.0, Math.max(6.0, env.innerH * 0.24));
    const ribY = env.centerY;

    const activeComps = (state.components || []).filter(c => c.active !== false);
    const boxHitsElectronics = (minX, maxX, minY, maxY, minZ, maxZ) => {
      for (const c of activeComps) {
        if (c.type === 'led_ring') {
          const cx = clamp(c.pos.x, minX, maxX);
          const cy = clamp(c.pos.y, minY, maxY);
          const cz = clamp(c.pos.z, minZ, maxZ);
          if (Math.hypot(cx - c.pos.x, cy - c.pos.y) < c.dims.outerDia / 2 + 0.6 &&
              cz >= c.pos.z - c.dims.h / 2 - 0.6 && cz <= c.pos.z + c.dims.h / 2 + 0.6) {
            return true;
          }
          continue;
        }
        const b = getComponentBounds(c);
        if (minX < b.maxX + 0.4 && maxX > b.minX - 0.4 &&
            minY < b.maxY + 0.4 && maxY > b.minY - 0.4 &&
            minZ < b.maxZ + 0.4 && maxZ > b.minZ - 0.4) {
          return true;
        }
      }
      return false;
    };

    const ribPositionsZ = [];
    let ribsAdded = 0;
    for (let i = 0; i < ribCount; i++) {
      const zRib = zMin + (i + 1) * bayLen + (i + 0.5) * ribT;
      ribPositionsZ.push(Number(zRib.toFixed(2)));
      for (const side of [-1, 1]) {
        const xInnerWall = env.centerX + side * (env.innerW / 2);
        const rx = xInnerWall - side * (ribDepth / 2 - 0.35);
        const minX = rx - ribDepth / 2;
        const maxX = rx + ribDepth / 2;
        const minY = ribY - ribH / 2;
        const maxY = ribY + ribH / 2;
        const minZ = zRib - ribT / 2;
        const maxZ = zRib + ribT / 2;
        if (boxHitsElectronics(minX, maxX, minY, maxY, minZ, maxZ)) continue;

        const mainRib = new THREE.BoxGeometry(ribDepth + 0.7, ribH, ribT);
        hollowShellCSG = hollowShellCSG.union(CSG.fromGeometry(mainRib, new THREE.Matrix4().makeTranslation(rx, ribY, zRib)));
        mainRib.dispose();

        // Transition fillet/chamfer steps (0.5-1.0 mm) at top & bottom of rib
        if (fillet >= 0.45) {
          for (const sy of [-1, 1]) {
            const fg = new THREE.BoxGeometry(ribDepth * 0.65 + 0.5, fillet, ribT + fillet * 0.8);
            const fy = ribY + sy * (ribH / 2 + fillet * 0.4);
            const fx = xInnerWall - side * (ribDepth * 0.32 - 0.25);
            hollowShellCSG = hollowShellCSG.union(CSG.fromGeometry(fg, new THREE.Matrix4().makeTranslation(fx, fy, zRib)));
            fg.dispose();
          }
        }
        ribsAdded++;
      }
    }

    return {
      hollowShellCSG,
      report: {
        bayCount,
        ribCount,
        ribsAdded,
        bayLenMm: Number(bayLen.toFixed(2)),
        maxSpanMm: maxSpan,
        ribThicknessMm: ribT,
        filletMm: fillet,
        solidWalls: true,
        ribPositionsZ
      }
    };
  }

  /**
   * Build a watertight helical thread ridge (axis +Z) for circular perimeter closure.
   */
  function buildPerimeterThreadGeometry(THREE, opts) {
    const {
      rRoot,
      rCrest,
      pitch,
      zStart,
      zEnd,
      segsPerTurn = 36,
      crestFrac = 0.36,
      rootFrac = 0.78
    } = opts;
    const totalLen = zEnd - zStart;
    const turns = totalLen / pitch;
    const totalSegs = Math.max(16, Math.round(turns * segsPerTurn));

    const positions = [];
    const indices = [];
    const pushQuad = (a, b, c, d) => {
      indices.push(a, b, c, a, c, d);
    };

    for (let i = 0; i <= totalSegs; i++) {
      const u = i / totalSegs;
      const theta = u * turns * Math.PI * 2;
      const zCenter = zStart + u * totalLen;
      const fade = Math.min(1, u * 10, (1 - u) * 10);
      const rTip = rRoot + (rCrest - rRoot) * fade;
      const dzCrest = (pitch * crestFrac * 0.5) * Math.max(0.25, fade);
      const dzRoot = pitch * rootFrac * 0.5;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      positions.push(
        rRoot * ct, rRoot * st, zCenter - dzRoot,
        rTip * ct, rTip * st, zCenter - dzCrest,
        rTip * ct, rTip * st, zCenter + dzCrest,
        rRoot * ct, rRoot * st, zCenter + dzRoot
      );
    }

    for (let i = 0; i < totalSegs; i++) {
      const o0 = i * 4;
      const o1 = (i + 1) * 4;
      pushQuad(o0 + 0, o1 + 0, o1 + 1, o0 + 1);
      pushQuad(o0 + 1, o1 + 1, o1 + 2, o0 + 2);
      pushQuad(o0 + 2, o1 + 2, o1 + 3, o0 + 3);
      pushQuad(o0 + 3, o1 + 3, o1 + 0, o0 + 0);
    }

    const last = totalSegs * 4;
    indices.push(0, 1, 2, 0, 2, 3);
    indices.push(last + 0, last + 3, last + 2, last + 0, last + 2, last + 1);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  function makeCylinderZ(THREE, rOut, len, segs = 48) {
    const g = new THREE.CylinderGeometry(rOut, rOut, len, segs);
    g.rotateX(Math.PI / 2);
    return g;
  }

  function makeAnnulusZ(CSG, THREE, rOut, rIn, zStart, zEnd, cx, cy, segs = 48) {
    const len = Math.max(0.4, zEnd - zStart);
    const zMid = (zStart + zEnd) / 2;
    const m = new THREE.Matrix4().makeTranslation(cx, cy, zMid);
    const gOut = makeCylinderZ(THREE, rOut, len, segs);
    let solid = CSG.fromGeometry(gOut, m);
    gOut.dispose();
    if (rIn > 0.2) {
      const gIn = makeCylinderZ(THREE, rIn, len + 0.6, segs);
      solid = solid.subtract(CSG.fromGeometry(gIn, m));
      gIn.dispose();
    }
    return solid;
  }

  /**
   * Build a watertight prism along Z for the integrated flat resting base on the circular enclosure.
   * Top profile follows an arc of radius (outerR - 0.5) so it embeds cleanly into the outer wall
   * without ever reaching the internal cavity or perimeter threads.
   */
  function buildIntegratedFlatBaseGeometry(THREE, opts) {
    const { cx, cy, outerR, flatW, drop, zStart, zEnd } = opts;
    const rEmbed = outerR - 0.5;
    const yBot = cy - outerR - drop;
    const halfFlat = flatW / 2;
    const topHalfW = Math.min(rEmbed * 0.85, halfFlat + 1.5);
    const arcSegs = 24;

    const poly = [
      [cx - halfFlat, yBot],
      [cx + halfFlat, yBot]
    ];
    for (let i = 0; i <= arcSegs; i++) {
      const t = i / arcSegs;
      const x = cx + topHalfW - t * (2 * topHalfW);
      const dx = x - cx;
      const y = cy - Math.sqrt(Math.max(0, rEmbed * rEmbed - dx * dx));
      poly.push([x, y]);
    }

    const n = poly.length;
    const positions = [];
    for (let i = 0; i < n; i++) positions.push(poly[i][0], poly[i][1], zStart);
    for (let i = 0; i < n; i++) positions.push(poly[i][0], poly[i][1], zEnd);
    const yMid = (yBot + (cy - rEmbed)) * 0.5;
    const idxCenterStart = 2 * n;
    const idxCenterEnd = 2 * n + 1;
    positions.push(cx, yMid, zStart);
    positions.push(cx, yMid, zEnd);

    const indices = [];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      // Back cap (-Z)
      indices.push(idxCenterStart, next, i);
      // Front cap (+Z)
      indices.push(idxCenterEnd, n + i, n + next);
      // Side quad
      indices.push(i, next, n + next, i, n + next, n + i);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  /**
   * Build the circular threaded enclosure (2-piece or 3-piece modular) with hidden perimeter threads,
   * closure stop, angular alignment marker, and integrated flat resting base (screwless closure).
   */
  function buildCircularThreadedEnclosure(CSG, THREE, state, env, getComponentBounds, helpers) {
    ensureClosureState(state);
    const ct = state.circularThread;
    const wall = state.dfm.wallThickness;
    const tol = state.dfm.tolerance;
    const clear = state.dfm.clearance;

    const pitch = clamp(Number(ct.pitchMm) || 3.0, 1.5, 6.0);
    const threadH = clamp(Number(ct.threadHeightMm) || 1.1, 0.6, 2.0);
    const radClear = clamp(Number(ct.radialClearanceMm) || 0.40, 0.15, 0.80);
    const axClear = clamp(Number(ct.axialClearanceMm) || 0.25, 0.10, 0.60);
    const turns = clamp(Number(ct.turns) || 2.5, 1.5, 4.0);
    const engLen = Number((turns * pitch).toFixed(2));
    const minResWall = Math.max(2.0, Number(ct.minResidualWallMm) || 2.4);

    let outerDia = Math.max(env.totalOuterW || env.outerW, env.totalOuterH || env.outerH);
    const activeComps = (state.components || []).filter(c => c.active !== false);
    const getCircularCompBounds = c => {
      const b = getComponentBounds(c);
      if (c.type === 'imu') {
        const dy = (env.centerY - 12.0) - c.pos.y;
        return { ...b, minY: b.minY + dy, maxY: b.maxY + dy };
      }
      return b;
    };
    if (state.enclosure?.sizeMode !== 'explicit') {
      let maxCompR = 0;
      for (const c of activeComps) {
        if (c.type === 'led_ring' || c.type === 'button') continue;
        const b = getCircularCompBounds(c);
        const cr = Math.hypot(
          Math.max(Math.abs(b.minX - env.centerX), Math.abs(b.maxX - env.centerX)),
          Math.max(Math.abs(b.minY - env.centerY), Math.abs(b.maxY - env.centerY))
        );
        if (cr > maxCompR) maxCompR = cr;
      }
      const minCircularDia = 2 * (maxCompR + 1.0 + minResWall * 2 + threadH + radClear);
      outerDia = Math.max(outerDia, minCircularDia);
    }
    const outerR = outerDia / 2;
    const innerR = outerR - wall;

    // Threaded ring radii (locally thickened inward if needed so residual wall >= minResWall)
    const rFemaleRoot = outerR - minResWall;
    const rFemaleCrest = rFemaleRoot - threadH;
    const rMaleCrest = rFemaleRoot - radClear;
    const rMaleRoot = rMaleCrest - threadH;
    const rMaleInner = rMaleRoot - minResWall;

    if (rMaleInner <= 18.0) {
      throw new Error(`Diámetro insuficiente para carcasa circular roscada (radio interno de unión ${rMaleInner.toFixed(2)} mm). Aumenta ancho/alto.`);
    }

    const bevel = env.bevelThickness || 0;
    const totalD = env.totalOuterD || env.outerD;
    const frontZ = env.frontZ + bevel;
    const backZ = env.backZ - bevel;
    const isThreePiece = Boolean(ct.modularThreePiece && totalD > Number(ct.modularThresholdMm || 80));

    // Determine split planes first so we can check electronics clearance at the actual ring Z zones
    let splitFrontZ = env.splitZ;
    let splitBackZ = null;
    if (isThreePiece) {
      const frontCapMin = Math.max(20.0, engLen + 10.0);
      const backCapMin = Math.max(12.0, engLen + 5.0);
      splitFrontZ = frontZ - frontCapMin;
      splitBackZ = backZ + backCapMin;
      if (splitFrontZ - (splitBackZ + engLen) < 6.0) {
        splitFrontZ = (frontZ + backZ) / 2 + 4.0;
        splitBackZ = splitFrontZ - engLen - 6.0;
      }
    }

    const ringZones = [[splitFrontZ - 0.5, splitFrontZ + engLen + 1.6]];
    if (splitBackZ !== null) ringZones.push([splitBackZ - 0.5, splitBackZ + engLen + 1.6]);

    // Check internal clearance against active electronics in the threaded ring Z zones
    for (const c of activeComps) {
      if (c.type === 'led_ring' || c.type === 'button') continue;
      const b = getCircularCompBounds(c);
      const inRingZ = ringZones.some(([z0, z1]) => b.minZ < z1 && b.maxZ > z0);
      if (!inRingZ) continue;
      const maxCornerR = Math.hypot(
        Math.max(Math.abs(b.minX - env.centerX), Math.abs(b.maxX - env.centerX)),
        Math.max(Math.abs(b.minY - env.centerY), Math.abs(b.maxY - env.centerY))
      );
      if (maxCornerR > rMaleInner - 0.5) {
        throw new Error(`Conflicto en carcasa circular: "${c.name}" (radio ${maxCornerR.toFixed(1)} mm) invade el anillo roscado interior (radio ${rMaleInner.toFixed(1)} mm).`);
      }
    }

    // Helper: create a female threaded socket on a solid extending from zSplit to zSplit + engLen
    const carveFemaleThread = (solidCSG, zSplit) => {
      const zThreadStart = zSplit + 0.3;
      const zThreadEnd = zSplit + engLen - 0.3;
      const bore = makeCylinderZ(THREE, rFemaleCrest, engLen + 0.8, 48);
      solidCSG = solidCSG.subtract(CSG.fromGeometry(bore, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, zSplit + engLen / 2)));
      bore.dispose();

      // 45 deg lead-in chamfer at zSplit
      const cham = new THREE.CylinderGeometry(rFemaleCrest, rFemaleCrest + 0.9, 1.1, 48);
      cham.rotateX(Math.PI / 2);
      solidCSG = solidCSG.subtract(CSG.fromGeometry(cham, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, zSplit + 0.45)));
      cham.dispose();

      const tCutter = buildPerimeterThreadGeometry(THREE, {
        rRoot: rFemaleCrest - 0.15,
        rCrest: rFemaleRoot,
        pitch,
        zStart: zThreadStart,
        zEnd: zThreadEnd,
        segsPerTurn: 36,
        crestFrac: 0.38,
        rootFrac: 0.80
      });
      solidCSG = solidCSG.subtract(CSG.fromGeometry(tCutter, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, 0)));
      tCutter.dispose();
      return solidCSG;
    };

    // Helper: create a male threaded spigot extending from zSplit to zSplit + engLen - axClear
    const buildMaleSpigot = (zSplit) => {
      const zTip = zSplit + engLen - axClear;
      let spigot = makeAnnulusZ(CSG, THREE, rMaleRoot, rMaleInner, zSplit - 0.5, zTip, env.centerX, env.centerY, 48);
      // Radial bridge flange connecting spigot (rMaleInner..rMaleRoot) solidly to outer shell wall (innerR..outerR)
      const bridge = makeAnnulusZ(CSG, THREE, outerR - 0.1, rMaleInner, zSplit - 2.2, zSplit, env.centerX, env.centerY, 48);
      spigot = spigot.union(bridge);
      const tRidge = buildPerimeterThreadGeometry(THREE, {
        rRoot: rMaleRoot - 0.12,
        rCrest: rMaleCrest,
        pitch,
        zStart: zSplit + 0.4,
        zEnd: zTip - 0.4,
        segsPerTurn: 36,
        crestFrac: 0.34,
        rootFrac: 0.72
      });
      spigot = spigot.union(CSG.fromGeometry(tRidge, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, 0)));
      tRidge.dispose();
      return spigot;
    };

    const isAct = c => c.active !== false;
    const oledComps = state.components.filter(c => isAct(c) && c.type === 'oled');
    const ledComps = state.components.filter(c => isAct(c) && c.type === 'led_ring');
    const mcuComps = state.components.filter(c => isAct(c) && c.type === 'mcu');
    const btnComps = state.components.filter(c => isAct(c) && c.type === 'button');

    // Determine split planes (computed above)

    // 1. FRONT SHELL: outer cylinder [splitFrontZ, frontZ] with inner cavity + OLED + LED + button
    const frontLen = frontZ - splitFrontZ;
    const gFrontOut = makeCylinderZ(THREE, outerR, frontLen, 48);
    let frontShellCSG = CSG.fromGeometry(gFrontOut, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, splitFrontZ + frontLen / 2));
    gFrontOut.dispose();

    const frontCavityEnd = env.frontZ - wall;
    const frontCavLen = frontCavityEnd - (splitFrontZ - 0.5);
    if (frontCavLen > 1.0) {
      const gFrontCav = makeCylinderZ(THREE, innerR, frontCavLen, 48);
      frontShellCSG = frontShellCSG.subtract(CSG.fromGeometry(gFrontCav, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, splitFrontZ - 0.5 + frontCavLen / 2)));
      gFrontCav.dispose();
    }

    // Local thickened female socket ring on front_shell (overlaps inside outer wall, avoiding coplanar outerR)
    const frontRing = makeAnnulusZ(CSG, THREE, innerR + 0.6, rFemaleCrest - 1.2, splitFrontZ + 0.05, splitFrontZ + engLen + 1.6, env.centerX, env.centerY, 48);
    frontShellCSG = frontShellCSG.union(frontRing);
    frontShellCSG = carveFemaleThread(frontShellCSG, splitFrontZ);

    // Angular alignment marker on outer rim at 0 deg (+X), embedded 1.0 mm into wall
    const markF = new THREE.BoxGeometry(1.6, 1.4, 2.2);
    frontShellCSG = frontShellCSG.union(CSG.fromGeometry(markF, new THREE.Matrix4().makeTranslation(env.centerX + outerR - 0.5, env.centerY, splitFrontZ + 1.1)));
    markF.dispose();

    // OLED cutout
    for (const oled of oledComps) {
      const d = oled.dims;
      const cutGeom = new THREE.BoxGeometry(d.visW + tol * 2, d.visH + tol * 2, wall * 4.5);
      const m = new THREE.Matrix4().makeTranslation(oled.pos.x + (d.visOffX || 0), oled.pos.y + (d.visOffY || 0), frontZ);
      frontShellCSG = frontShellCSG.subtract(CSG.fromGeometry(cutGeom, m));
      cutGeom.dispose();
    }

    // LED windows + spokes + optional diffuser
    let ledDiffuserGeom = null;
    let mech02LedReports = [];
    if (root.Mech02 && ledComps.length > 0) {
      const m2 = root.Mech02.buildLedFrontAndDiffuser(CSG, THREE, frontShellCSG, ledComps, env, state);
      frontShellCSG = m2.hollowShellCSG;
      ledDiffuserGeom = m2.ledDiffuserGeom;
      mech02LedReports = m2.ledReports || [];
    }

    const cres = buildFrontInteriorSeats(CSG, THREE, frontShellCSG, env, state, { isCircular: true, innerR });
    frontShellCSG = cres.frontShellCSG;

    // Button perforation & cap
    let buttonCapGeom = null;
    for (const btn of btnComps) {
      const d = btn.dims;
      const holeR = (d.dia / 2) + clear + tol;
      const btnHole = new THREE.CylinderGeometry(holeR, holeR, wall * 5, 16);
      const mHole = new THREE.Matrix4().makeTranslation(btn.pos.x, env.centerY + outerR - wall, btn.pos.z);
      frontShellCSG = frontShellCSG.subtract(CSG.fromGeometry(btnHole, mHole));
      btnHole.dispose();
      if (root.Rebuild01Core) {
        buttonCapGeom = root.Rebuild01Core.buildButtonCapCSG(CSG, THREE, btn, { ...env, topY: env.centerY + outerR }, wall).toGeometry();
      }
    }

    // 2. BACK COVER & optional CENTER BODY
    let backCoverCSG = null;
    let centerBodyCSG = null;

    if (!isThreePiece) {
      // 2-piece: back_cover [backZ, splitFrontZ] + male spigot [splitFrontZ, splitFrontZ + engLen]
      const backLen = splitFrontZ - backZ;
      const gBackOut = makeCylinderZ(THREE, outerR, backLen, 48);
      backCoverCSG = CSG.fromGeometry(gBackOut, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, backZ + backLen / 2));
      gBackOut.dispose();

      const backCavLen = Math.max(1.0, backLen - wall + 0.5);
      const gBackCav = makeCylinderZ(THREE, innerR, backCavLen, 48);
      backCoverCSG = backCoverCSG.subtract(CSG.fromGeometry(gBackCav, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, backZ + wall + backCavLen / 2)));
      gBackCav.dispose();

      backCoverCSG = backCoverCSG.union(buildMaleSpigot(splitFrontZ));
      const markB = new THREE.BoxGeometry(1.6, 1.4, 2.2);
      backCoverCSG = backCoverCSG.union(CSG.fromGeometry(markB, new THREE.Matrix4().makeTranslation(env.centerX + outerR - 0.5, env.centerY, splitFrontZ - 1.1)));
      markB.dispose();
    } else {
      // 3-piece: center_body [splitBackZ, splitFrontZ] + front male spigot + rear female socket
      const centerLen = splitFrontZ - splitBackZ;
      centerBodyCSG = makeAnnulusZ(CSG, THREE, outerR, innerR, splitBackZ, splitFrontZ, env.centerX, env.centerY, 48);
      // Rear female ring (overlaps inside outer wall, avoiding coplanar outerR)
      const rearRing = makeAnnulusZ(CSG, THREE, innerR + 0.6, rFemaleCrest - 1.2, splitBackZ + 0.05, splitBackZ + engLen + 1.6, env.centerX, env.centerY, 48);
      centerBodyCSG = centerBodyCSG.union(rearRing);
      centerBodyCSG = carveFemaleThread(centerBodyCSG, splitBackZ);
      // Front male spigot
      centerBodyCSG = centerBodyCSG.union(buildMaleSpigot(splitFrontZ));

      const markCF = new THREE.BoxGeometry(1.6, 1.4, 2.2);
      centerBodyCSG = centerBodyCSG.union(CSG.fromGeometry(markCF, new THREE.Matrix4().makeTranslation(env.centerX + outerR - 0.5, env.centerY, splitFrontZ - 1.1)));
      markCF.dispose();
      const markCR = new THREE.BoxGeometry(1.6, 1.4, 2.2);
      centerBodyCSG = centerBodyCSG.union(CSG.fromGeometry(markCR, new THREE.Matrix4().makeTranslation(env.centerX - outerR + 0.5, env.centerY, splitBackZ + 1.1)));
      markCR.dispose();

      // Back cover [backZ, splitBackZ] + male spigot into center_body
      const backLen = splitBackZ - backZ;
      const gBackOut = makeCylinderZ(THREE, outerR, backLen, 48);
      backCoverCSG = CSG.fromGeometry(gBackOut, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, backZ + backLen / 2));
      gBackOut.dispose();
      const backCavLen = Math.max(1.0, backLen - wall + 0.5);
      const gBackCav = makeCylinderZ(THREE, innerR, backCavLen, 48);
      backCoverCSG = backCoverCSG.subtract(CSG.fromGeometry(gBackCav, new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, backZ + wall + backCavLen / 2)));
      gBackCav.dispose();
      backCoverCSG = backCoverCSG.union(buildMaleSpigot(splitBackZ));

      const markBR = new THREE.BoxGeometry(1.6, 1.4, 2.2);
      backCoverCSG = backCoverCSG.union(CSG.fromGeometry(markBR, new THREE.Matrix4().makeTranslation(env.centerX - outerR + 0.5, env.centerY, splitBackZ - 1.1)));
      markBR.dispose();
    }

    // 3. INTEGRATED FLAT RESTING BASE (compact, non-rolling, clear of threads and rotating pieces)
    const flatBaseW = clamp(outerDia * 0.42, 22, 46);
    const flatBaseDrop = 2.2;
    const flatBaseZStart = isThreePiece ? (splitBackZ + 1.0) : (backZ + 0.4);
    const flatBaseZEnd = splitFrontZ - 1.0;
    if (flatBaseZEnd > flatBaseZStart + 2.0) {
      const baseGeom = buildIntegratedFlatBaseGeometry(THREE, {
        cx: env.centerX,
        cy: env.centerY,
        outerR,
        flatW: flatBaseW,
        drop: flatBaseDrop,
        zStart: flatBaseZStart,
        zEnd: flatBaseZEnd
      });
      const baseCSG = CSG.fromGeometry(baseGeom);
      baseGeom.dispose();
      if (isThreePiece && centerBodyCSG) {
        centerBodyCSG = centerBodyCSG.union(baseCSG);
      } else {
        backCoverCSG = backCoverCSG.union(baseCSG);
      }
    }

    // 3b. SECONDARY COMPACT FRONT FLAT BASE (discreet anti-rocking support on front_shell, coplanar at -Y)
    const frontBaseW = clamp(outerDia * 0.24, 14, 24);
    const frontBaseLen = clamp((frontZ - splitFrontZ) * 0.25, 4.5, 8.0);
    const frontBaseZEnd = frontZ - 0.5;
    let frontBaseZStart = Math.max(splitFrontZ + engLen + 1.0, frontBaseZEnd - frontBaseLen);
    if (frontBaseZEnd <= frontBaseZStart + 2.0) {
      frontBaseZStart = Math.max(splitFrontZ + 1.2, frontBaseZEnd - frontBaseLen);
    }
    if (frontBaseZEnd > frontBaseZStart + 1.5) {
      const frontBaseGeom = buildIntegratedFlatBaseGeometry(THREE, {
        cx: env.centerX,
        cy: env.centerY,
        outerR,
        flatW: frontBaseW,
        drop: flatBaseDrop,
        zStart: frontBaseZStart,
        zEnd: frontBaseZEnd
      });
      const frontBaseCSG = CSG.fromGeometry(frontBaseGeom);
      frontBaseGeom.dispose();
      frontShellCSG = frontShellCSG.union(frontBaseCSG);
    }

    // 4. Recorrido helicoidal de cada unión roscada (20%, 50%, 80%, 100%).
    // Movimiento de tornillo sobre el EJE DE LA CARCASA: giro y avance acoplados por el paso (rosca a derechas).
    const helicalSteps = [];
    let maxInterCm3 = 0;
    let measured = true;
    const interfaces = [{ name: 'frontal', socket: frontShellCSG, z: splitFrontZ }];
    if (isThreePiece && centerBodyCSG) interfaces.push({ name: 'posterior', socket: centerBodyCSG, z: splitBackZ });
    for (const { name, socket, z } of interfaces) {
      const spigotProbeGeom = buildMaleSpigot(z).toGeometry();
      for (const frac of [0.2, 0.5, 0.8, 1.0]) {
        const dz = -(1 - frac) * engLen;
        const dTheta = (dz / pitch) * Math.PI * 2;
        const m = new THREE.Matrix4().makeTranslation(env.centerX, env.centerY, dz)
          .multiply(new THREE.Matrix4().makeRotationZ(dTheta))
          .multiply(new THREE.Matrix4().makeTranslation(-env.centerX, -env.centerY, 0));
        const inter = socket.intersect(CSG.fromGeometry(spigotProbeGeom, m));
        if (typeof inter.volumeMm3 !== 'function') measured = false;
        const volCm3 = measured ? Number((Math.max(0, inter.volumeMm3()) / 1000).toFixed(5)) : 0;
        if (volCm3 > maxInterCm3) maxInterCm3 = volCm3;
        helicalSteps.push({ interface: name, fraction: frac, axialOffsetMm: Number(dz.toFixed(2)), rotationDeg: Number((dTheta * 180 / Math.PI).toFixed(1)), intersectionCm3: volCm3 });
      }
      spigotProbeGeom.dispose();
    }

    // 5. Internal cradle adapted for circular inner radius (only if includeInternalCradle !== false)
    let cradleCSG = null;
    if (root.Rebuild01Core && state.enclosure?.includeInternalCradle !== false) {
      const envCradle = { ...env, innerW: Math.min(env.innerW, rMaleInner * 1.65) };
      const baseH = Math.max(3.2, wall * 1.25);
      cradleCSG = root.Rebuild01Core.buildInternalCradleCSG(CSG, THREE, envCradle, wall, baseH, false, oledComps, mcuComps);
      cradleCSG = root.Rebuild01Core.applyCablePassageToCradle(CSG, THREE, cradleCSG, state, oledComps, mcuComps, getComponentBounds);
    }

    env.outerDiaMm = outerDia;
    const envWithSplits = { ...env, splitFrontZ, splitBackZ, outerDiaMm: outerDia, engagementLenMm: engLen };

    // 5b. Apply screwless mounts to circular parts
    let screwlessPinParts = [];
    if (root.ScrewlessMounts) {
      const cMap = { front_shell: frontShellCSG, back_cover: backCoverCSG };
      if (centerBodyCSG) cMap.center_body = centerBodyCSG;
      const smRes = root.ScrewlessMounts.applyScrewlessMountsToParts(CSG, THREE, cMap, envWithSplits, state);
      frontShellCSG = cMap.front_shell;
      backCoverCSG = cMap.back_cover;
      if (centerBodyCSG) centerBodyCSG = cMap.center_body;
      screwlessPinParts = smRes.pinParts || [];
      if (typeof window !== 'undefined') window.__screwlessReport = smRes.reports || [];
    }

    // 5c. Apply custom openings (Aberturas) to circular parts
    if (root.Rebuild01Core && Array.isArray(state.holes) && state.holes.length > 0) {
      const hMap = { front_shell: frontShellCSG, back_cover: backCoverCSG };
      if (centerBodyCSG) hMap.center_body = centerBodyCSG;
      root.Rebuild01Core.applyHolesToParts(CSG, THREE, state, envWithSplits, wall, hMap);
      frontShellCSG = hMap.front_shell;
      backCoverCSG = hMap.back_cover;
      if (centerBodyCSG) centerBodyCSG = hMap.center_body;
    }

    // 5d. Rotulación sobre las caras planas.
    let labelFaces = null;
    if (root.TextLabels) {
      const faces = labelFaces = { front_shell: frontShellCSG, back_cover: backCoverCSG };
      root.TextLabels.apply(CSG, state, envWithSplits, faces, { front: frontZ, back: backZ });
      frontShellCSG = faces.front_shell;
      backCoverCSG = faces.back_cover;
    }

    // 6. Package printable parts (strictly only circular variant parts)
    const parts = [
      {
        id: 'front_shell',
        name: 'Frontal Roscado',
        purpose: 'Frontal circular con ventanas LED, OLED y rosca hembra oculta',
        geometry: frontShellCSG.toGeometry(),
        color: state.style.shellColor,
        opacity: 1.0,
        explodeDir: new THREE.Vector3(0, 0, 32)
      },
      ...(centerBodyCSG ? [{
        id: 'center_body',
        name: 'Cuerpo Central Roscado',
        purpose: 'Módulo central intermedio con doble interfaz roscada',
        geometry: centerBodyCSG.toGeometry(),
        color: state.style.centerColor || '#64748B',
        opacity: 1.0,
        explodeDir: new THREE.Vector3(0, 0, 0)
      }] : []),
      {
        id: 'back_cover',
        name: 'Posterior Roscado',
        purpose: 'Tapa posterior circular con rosca macho oculta y cerrada por defecto',
        geometry: backCoverCSG.toGeometry(),
        color: state.style.backColor,
        opacity: 1.0,
        explodeDir: new THREE.Vector3(0, 0, -34)
      },
      ...(cradleCSG ? [{
        id: 'internal_cradle',
        name: 'Soporte Interno PCB / OLED',
        purpose: 'Soporte estacionario de electrónica aislado de la rotación',
        geometry: cradleCSG.toGeometry(),
        color: '#475569',
        opacity: 1.0,
        explodeDir: new THREE.Vector3(0, 14, 4)
      }] : [])
    ];

    if (ledDiffuserGeom) {
      parts.push({
        id: 'led_diffuser',
        name: 'Difusor Anular LED',
        purpose: 'Difusor frontal desmontable opcional',
        geometry: ledDiffuserGeom,
        color: state.style.diffuserColor || '#00C8E0',
        opacity: 0.72,
        explodeDir: new THREE.Vector3(0, 0, 44)
      });
    }
    if (buttonCapGeom) {
      parts.push({
        id: 'button_cap',
        name: 'Botón Actuador Físico',
        purpose: 'Actuador imprimible',
        geometry: buttonCapGeom,
        color: state.style.buttonColor,
        opacity: 1.0,
        explodeDir: new THREE.Vector3(0, 26, 0)
      });
    }
    for (const pp of screwlessPinParts) {
      parts.push(pp);
    }
    if (labelFaces) root.TextLabels.inlayParts(THREE, labelFaces, parts);

    return {
      parts,
      mech02LedReports,
      circularReport: {
        enclosureType: 'circular_threaded',
        outerDiaMm: Number(outerDia.toFixed(2)),
        rFemaleRootMm: Number(rFemaleRoot.toFixed(2)),
        rFemaleCrestMm: Number(rFemaleCrest.toFixed(2)),
        rMaleCrestMm: Number(rMaleCrest.toFixed(2)),
        rMaleRootMm: Number(rMaleRoot.toFixed(2)),
        rMaleInnerMm: Number(rMaleInner.toFixed(2)),
        residualWallMm: minResWall,
        pitchMm: pitch,
        threadHeightMm: threadH,
        radialClearanceMm: radClear,
        axialClearanceMm: axClear,
        turns,
        engagementLenMm: engLen,
        isThreePiece,
        splitFrontZ: Number(splitFrontZ.toFixed(2)),
        splitBackZ: splitBackZ !== null ? Number(splitBackZ.toFixed(2)) : null,
        flatBase: {
          integratedOn: isThreePiece ? 'center_body' : 'back_cover',
          widthMm: Number(flatBaseW.toFixed(2)),
          dropMm: flatBaseDrop,
          zStartMm: Number(flatBaseZStart.toFixed(2)),
          zEndMm: Number(flatBaseZEnd.toFixed(2))
        },
        frontFlatBase: {
          integratedOn: 'front_shell',
          widthMm: Number(frontBaseW.toFixed(2)),
          dropMm: flatBaseDrop,
          zStartMm: Number(frontBaseZStart.toFixed(2)),
          zEndMm: Number(frontBaseZEnd.toFixed(2))
        },
        helicalTravel: {
          pitchMm: pitch,
          helixSense: 'right-hand',
          measured,
          maxIntersectionCm3: measured ? maxInterCm3 : null,
          passed: measured && maxInterCm3 <= 0.0001,
          steps: helicalSteps
        },
        electronicsTwistSafe: true,
        frontSeats: cres.report,
        assemblySequence: [
          '1. Instalar anillo LED WS2812B en asiento anular interior del frontal con cables hacia 270°.',
          '2. Instalar módulo OLED completo (PCB 35.5×33.7 mm) en esquineras interiores sin presionar el cristal.',
          '3. Conectar cables con holgura hacia internal_cradle estacionario antes de roscar la tapa/cuerpo central.',
          '4. Mantener el frontal fijo mientras se rosca el cuerpo central / posterior; conectar USB-C al final.'
        ]
      }
    };
  }

  /**
   * Build interior positioning reliefs on front_shell for LED ring and complete OLED PCB module.
   * Independent of internal_cradle; preserves exterior openings, LED windows, spokes, and diffuser.
   */
  function buildFrontInteriorSeats(CSG, THREE, frontShellCSG, env, state, opts = {}) {
    ensureClosureState(state);
    const fs = state.frontSeats;
    const wall = state.dfm.wallThickness;
    const nozzle = Number(state.dfm?.nozzle) || 0.40;
    const ledClear = clamp(Number(fs.ledRadialClearanceMm ?? 0.40), 0.10, 1.20);
    const oledClear = clamp(Number(fs.oledSideClearanceMm ?? 0.35), 0.10, 1.20);
    const relH = clamp(Number(fs.reliefHeightMm ?? 2.0), 0.80, 4.50);
    const relT = clamp(Number(fs.reliefThicknessMm ?? 1.6), 0.80, 3.60);
    const oledH = clamp(Number(fs.oledSupportHeightMm ?? 6.0), 0.80, 12.0);
    const chamfer = clamp(Number(fs.leadInChamferMm ?? 0.5), 0.0, 1.2);
    const fillet = clamp(Number(fs.filletMm ?? 0.5), 0.0, 1.2);

    if (relT < nozzle * 2 - 0.01) {
      throw new Error(`Espesor de relieve frontal (${relT.toFixed(2)} mm) menor que 2 perímetros de boquilla (${(nozzle * 2).toFixed(2)} mm).`);
    }

    const cavityFrontZ = env.backZ + wall + env.innerD;
    const isAct = c => c.active !== false;
    const ledComps = (state.components || []).filter(c => isAct(c) && c.type === 'led_ring');
    const oledComps = (state.components || []).filter(c => isAct(c) && c.type === 'oled');

    const warnings = [];
    let ledPadsAdded = 0;
    let oledBracketsAdded = 0;
    let oledLedOverlap = null;

    // Check OLED PCB corners vs LED ring inner diameter
    if (ledComps.length > 0 && oledComps.length > 0) {
      const led = ledComps[0];
      const oled = oledComps[0];
      const ledInR = Number(led.dims.innerDia) / 2;
      const hw = Number(oled.dims.pcbW) / 2;
      const hh = Number(oled.dims.pcbH) / 2;
      let maxCornerR = 0;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const r = Math.hypot((oled.pos.x + sx * hw) - led.pos.x, (oled.pos.y + sy * hh) - led.pos.y);
          if (r > maxCornerR) maxCornerR = r;
        }
      }
      const compatible = maxCornerR <= ledInR && Number(oled.dims.pcbW) <= Number(led.dims.innerDia);
      oledLedOverlap = {
        compatible,
        oledPcbW: Number(oled.dims.pcbW),
        oledPcbH: Number(oled.dims.pcbH),
        ledInnerDia: Number(led.dims.innerDia),
        ledInnerR: Number(ledInR.toFixed(2)),
        oledMaxCornerR: Number(maxCornerR.toFixed(2)),
        clearanceMm: Number((ledInR - maxCornerR).toFixed(2))
      };
      if (!compatible) {
        warnings.push(`Incompatibilidad XY: esquinas PCB OLED (R=${maxCornerR.toFixed(2)} mm, ancho ${oled.dims.pcbW} mm) exceden Ø interior LED (${led.dims.innerDia} mm, R=${ledInR.toFixed(2)} mm). El anillo LED se aloja en el bolsillo frontal y la PCB OLED apoya detrás sobre esquineras en la cara interior.`);
      }
    }

    const unionBox = (w, h, d, x, y, z, rotZ = 0) => {
      if (opts.isCircular && opts.innerR) {
        const rCorner = Math.hypot(Math.abs(x - env.centerX) + w / 2, Math.abs(y - env.centerY) + h / 2);
        if (rCorner > opts.innerR + 0.4) return false;
      }
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rotZ)),
        new THREE.Vector3(1, 1, 1)
      );
      frontShellCSG = frontShellCSG.union(CSG.fromGeometry(g, m));
      g.dispose();
      return true;
    };

    // 1. LED ring interior locating reliefs (segmented supports + detachable retention + cable passage at 270 deg)
    for (const led of ledComps) {
      const d = led.dims;
      const rLocate = d.outerDia / 2 + ledClear + relT / 2;
      const zCenter = cavityFrontZ - relH / 2 + 0.2;
      // Safe angles: 0 deg (+X), 90 deg (+Y), 180 deg (-X); leave 270 deg (-Y) completely open for cables/terminals
      const safeAnglesDeg = [0, 90, 180];
      for (const deg of safeAnglesDeg) {
        const rad = THREE.MathUtils.degToRad(deg);
        const px = led.pos.x + Math.cos(rad) * rLocate;
        const py = led.pos.y + Math.sin(rad) * rLocate;
        if (unionBox(relT, 5.5, relH + 0.4, px, py, zCenter, rad)) {
          ledPadsAdded++;
          if (fillet >= 0.3) {
            const fx = led.pos.x + Math.cos(rad) * (rLocate + relT / 2 + fillet * 0.35);
            const fy = led.pos.y + Math.sin(rad) * (rLocate + relT / 2 + fillet * 0.35);
            unionBox(fillet, 5.5 + fillet, fillet + 0.4, fx, fy, cavityFrontZ - fillet / 2 + 0.2, rad);
          }
          // Detachable retention lip on 0 deg & 180 deg tabs
          if (deg === 0 || deg === 180) {
            const lx = led.pos.x + Math.cos(rad) * (rLocate - 0.55);
            const ly = led.pos.y + Math.sin(rad) * (rLocate - 0.55);
            unionBox(0.9, 3.2, 0.7, lx, ly, cavityFrontZ - relH + 0.35, rad);
          }
          // Lead-in chamfer ramp at tip
          if (chamfer >= 0.25) {
            const cx = led.pos.x + Math.cos(rad) * (rLocate + 0.25);
            const cy = led.pos.y + Math.sin(rad) * (rLocate + 0.25);
            unionBox(Math.max(0.6, relT - chamfer * 0.6), 5.0, chamfer, cx, cy, cavityFrontZ - relH - chamfer * 0.3, rad);
          }
        }
      }
    }

    const oledBox = (w, h, d, x, y, z, rotZ = 0) => {
      if (opts.isCircular && opts.innerR) {
        const rCorner = Math.hypot(Math.abs(x - env.centerX) + w / 2, Math.abs(y - env.centerY) + h / 2);
        if (rCorner > opts.innerR + 0.4) return false;
      }
      const g = new THREE.BoxGeometry(w, h, d);
      const piece = CSG.fromGeometry(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rotZ)), new THREE.Vector3(1, 1, 1)));
      g.dispose();
      oledSolid = oledSolid ? oledSolid.union(piece) : piece;
      return true;
    };

    // 2. OLED complete PCB interior seat (4 corner L-brackets + non-glass edge stand-offs + open bottom cable/header gap)
    // Soportes de la OLED: se acumulan aparte para recortar el espacio del anillo LED antes de unirlos.
    let oledSolid = null;
    for (const oled of oledComps) {
      const d = oled.dims;
      const seatW = d.pcbW + oledClear * 2;
      const seatH = d.pcbH + oledClear * 2;
      const armLen = 5.5;
      const zCenter = cavityFrontZ - oledH / 2 + 0.2;

      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          // X-wall arm of corner L-bracket
          const xArm = oled.pos.x + sx * (seatW / 2 + relT / 2);
          const yArm = oled.pos.y + sy * (seatH / 2 - armLen / 2 + relT);
          const okX = oledBox(relT, armLen, oledH + 0.4, xArm, yArm, zCenter);

          // Y-wall arm of corner L-bracket
          const xTop = oled.pos.x + sx * (seatW / 2 - armLen / 2 + relT);
          const yTop = oled.pos.y + sy * (seatH / 2 + relT / 2);
          const okY = oledBox(armLen, relT, oledH + 0.4, xTop, yTop, zCenter);

          if (okX || okY) {
            oledBracketsAdded++;
            if (fillet >= 0.3) {
              oledBox(relT + fillet, relT + fillet, fillet + 0.4, oled.pos.x + sx * (seatW / 2 + relT / 2), oled.pos.y + sy * (seatH / 2 + relT / 2), cavityFrontZ - fillet / 2 + 0.2);
            }
            // Non-glass edge stand-off pad under PCB perimeter rim (only at top/bottom PCB rim outside glassH)
            const glassHalfH = (d.glassH || 23.0) / 2;
            const pcbRimY = d.pcbH / 2 - 1.1;
            if (pcbRimY > glassHalfH + 0.4) {
              const padX = oled.pos.x + sx * (d.pcbW / 2 - 2.4);
              const padY = oled.pos.y + sy * pcbRimY;
              oledBox(4.0, 1.8, 0.8, padX, padY, cavityFrontZ - 0.3);
            }
          }
        }
      }
    }

    // El anillo LED (cuerpo completo más su holgura radial) ocupa un espacio que los soportes no pueden invadir:
    // se recorta hasta su cara posterior más la holgura; por encima, junto a la pared, la altura es la configurada.
    let oledClippedMm3 = 0;
    if (oledSolid) {
      const before = oledSolid.volumeMm3();
      for (const led of ledComps) {
        const r = Number(led.dims.outerDia) / 2 + ledClear;
        const top = led.pos.z + Number(led.dims.h || 0) / 2 + ledClear;
        const bottom = cavityFrontZ - Math.max(oledH, 0) - 2;
        if (top > bottom) {
          const g = new THREE.CylinderGeometry(r, r, top - bottom, 64);
          g.rotateX(Math.PI / 2);
          oledSolid = oledSolid.subtract(CSG.fromGeometry(g, new THREE.Matrix4().makeTranslation(led.pos.x, led.pos.y, (top + bottom) / 2)));
          g.dispose();
        }
      }
      oledClippedMm3 = Number((before - oledSolid.volumeMm3()).toFixed(2));
      frontShellCSG = frontShellCSG.union(oledSolid);
    }

    return {
      frontShellCSG,
      report: {
        ledRadialClearanceMm: ledClear,
        oledSideClearanceMm: oledClear,
        reliefHeightMm: relH,
        oledSupportHeightMm: oledH,
        oledClippedForLedMm3: oledClippedMm3,
        reliefThicknessMm: relT,
        leadInChamferMm: chamfer,
        filletMm: fillet,
        ledPadsAdded,
        oledBracketsAdded,
        oledLedOverlap,
        warnings,
        independentOfCradle: true
      }
    };
  }

  root.Closure01 = {
    ensureClosureState,
    applySquareLateralReinforcements,
    buildCircularThreadedEnclosure,
    buildFrontInteriorSeats
  };
})(typeof window !== 'undefined' ? window : globalThis);
