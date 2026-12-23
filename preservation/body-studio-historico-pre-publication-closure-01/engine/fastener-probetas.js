(function (root) {
  'use strict';

  /**
   * Build a closed, outward-wound THREE.BufferGeometry for a helical trapezoidal thread ridge.
   * Sweeps a 4-point trapezoidal cross-section (inner root -> outer crest -> outer crest -> inner root)
   * along a Z-axis helix from zStart to zEnd, with closed start/end caps.
   */
  function buildHelicalThreadGeometry(THREE, opts) {
    const innerR = opts.innerR;
    const outerR = opts.outerR;
    const pitch = opts.pitch;
    const zStart = opts.zStart;
    const zEnd = opts.zEnd;
    const segsPerTurn = opts.segsPerTurn || 24;
    const crestFrac = opts.crestFrac || 0.28;
    const rootFrac = opts.rootFrac || 0.72;

    const length = zEnd - zStart;
    const turns = Math.max(0.5, length / pitch);
    const totalSteps = Math.max(12, Math.round(turns * segsPerTurn));

    // Profile offsets in Z relative to helix centerline (4 points forming closed quad loop)
    const halfRoot = (pitch * rootFrac) / 2;
    const halfCrest = (pitch * crestFrac) / 2;
    const profile = [
      [innerR, -halfRoot],
      [outerR, -halfCrest],
      [outerR,  halfCrest],
      [innerR,  halfRoot]
    ];

    const positions = [];
    const indices = [];

    for (let s = 0; s <= totalSteps; s++) {
      const t = s / totalSteps;
      const theta = t * turns * Math.PI * 2;
      const zBase = zStart + t * length;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Smooth lead-in / lead-out radial taper on first & last 0.35 turn
      let rScale = 1.0;
      const edgeT = Math.min(t * turns, (1 - t) * turns);
      if (edgeT < 0.35) rScale = Math.max(0.05, edgeT / 0.35);

      for (let p = 0; p < 4; p++) {
        const pr = innerR + (profile[p][0] - innerR) * rScale;
        const pz = zBase + profile[p][1];
        positions.push(pr * cosT, pr * sinT, pz);
      }
    }

    // Side quads between step s and s+1
    for (let s = 0; s < totalSteps; s++) {
      const a0 = s * 4;
      const b0 = (s + 1) * 4;
      for (let p = 0; p < 4; p++) {
        const pn = (p + 1) % 4;
        const v0 = a0 + p;
        const v1 = a0 + pn;
        const v2 = b0 + pn;
        const v3 = b0 + p;
        indices.push(v0, v2, v1, v0, v3, v2);
      }
    }

    // Start cap (step 0) and End cap (step totalSteps)
    indices.push(0, 1, 2, 0, 2, 3);
    const last = totalSteps * 4;
    indices.push(last + 0, last + 2, last + 1, last + 0, last + 3, last + 2);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  /**
   * Standard FDM fastener specs for M3, M4, and M5 printable screws.
   */
  const FASTENER_SPECS = {
    M3: { label: 'M3', nominalDia: 3.0, coreDia: 2.1, pitch: 1.25, threadDepth: 0.45, headDia: 6.0, headHeight: 2.8, hexDia: 2.6, shaftLen: 16.0, recOuterDia: 7.4 },
    M4: { label: 'M4', nominalDia: 4.0, coreDia: 2.9, pitch: 1.50, threadDepth: 0.55, headDia: 7.6, headHeight: 3.4, hexDia: 3.2, shaftLen: 16.0, recOuterDia: 8.8 },
    M5: { label: 'M5', nominalDia: 5.0, coreDia: 3.7, pitch: 1.75, threadDepth: 0.65, headDia: 9.2, headHeight: 4.0, hexDia: 4.0, shaftLen: 16.0, recOuterDia: 10.2 }
  };

  /**
   * Build a printable FDM screw CSG solid along +Z (head at Z <= 0, threaded shaft along +Z).
   */
  function buildPrintableScrewCSG(CSG, THREE, specKey) {
    const sp = FASTENER_SPECS[specKey];
    if (!sp) throw new Error(`Unknown fastener spec: ${specKey}`);

    const headR = sp.headDia / 2;
    const coreR = sp.coreDia / 2;
    const outerR = sp.nominalDia / 2;

    // 1. Robust cylindrical head
    const headGeom = new THREE.CylinderGeometry(headR, headR, sp.headHeight, 24);
    headGeom.rotateX(Math.PI / 2);
    let screwCSG = CSG.fromGeometry(headGeom, new THREE.Matrix4().makeTranslation(0, 0, -sp.headHeight / 2));
    headGeom.dispose();

    // 2. Rounded/conical stress-relief fillet transition between head and shaft
    const filletH = 1.2;
    const filletGeom = new THREE.CylinderGeometry(coreR, Math.min(headR - 0.3, coreR + 1.0), filletH, 24);
    filletGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(filletGeom, new THREE.Matrix4().makeTranslation(0, 0, filletH / 2 - 0.05)));
    filletGeom.dispose();

    // 3. Solid core shaft + chamfered lead-in tip
    const tipLen = 1.4;
    const bodyLen = sp.shaftLen - tipLen;
    const shaftGeom = new THREE.CylinderGeometry(coreR, coreR, bodyLen + 0.2, 24);
    shaftGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(shaftGeom, new THREE.Matrix4().makeTranslation(0, 0, bodyLen / 2)));
    shaftGeom.dispose();

    const tipGeom = new THREE.CylinderGeometry(coreR * 0.55, coreR, tipLen, 24);
    tipGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(tipGeom, new THREE.Matrix4().makeTranslation(0, 0, bodyLen + tipLen / 2)));
    tipGeom.dispose();

    // 4. Helical external thread ridge
    const threadGeom = buildHelicalThreadGeometry(THREE, {
      innerR: coreR - 0.12,
      outerR: outerR,
      pitch: sp.pitch,
      zStart: 1.8,
      zEnd: sp.shaftLen - 1.6,
      segsPerTurn: 24
    });
    screwCSG = screwCSG.union(CSG.fromGeometry(threadGeom));
    threadGeom.dispose();

    // 5. Hex socket drive recess on top of head
    const hexDepth = Math.min(sp.headHeight - 0.9, 2.0);
    const hexGeom = new THREE.CylinderGeometry(sp.hexDia / 2, sp.hexDia / 2, hexDepth + 0.4, 6);
    hexGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.subtract(CSG.fromGeometry(hexGeom, new THREE.Matrix4().makeTranslation(0, 0, -sp.headHeight + hexDepth / 2 - 0.1)));
    hexGeom.dispose();

    return { csg: screwCSG, spec: sp };
  }

  /**
   * Build simple raised bar/dot markers on the receptor base to identify diameter & clearance.
   */
  function addEngravedMarker(CSG, THREE, baseCSG, diamIndex, clearIndex, baseW, baseH) {
    let out = baseCSG;
    // Left bars = diameter (1=M3, 2=M4, 3=M5)
    for (let i = 0; i < diamIndex; i++) {
      const g = new THREE.BoxGeometry(0.9, 2.2, 0.7);
      const m = new THREE.Matrix4().makeTranslation(-baseW / 2 + 1.4 + i * 1.4, -baseH / 2 + 1.8, 3.0 + 0.25);
      out = out.union(CSG.fromGeometry(g, m));
      g.dispose();
    }
    // Right dots = clearance (1=0.20mm, 2=0.30mm, 3=0.40mm)
    for (let i = 0; i < clearIndex; i++) {
      const g = new THREE.CylinderGeometry(0.55, 0.55, 0.7, 10);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Matrix4().makeTranslation(baseW / 2 - 1.4 - i * 1.4, -baseH / 2 + 1.8, 3.0 + 0.25);
      out = out.union(CSG.fromGeometry(g, m));
      g.dispose();
    }
    return out;
  }

  /**
   * Build a compatible threaded receptor test block with chamfered entry and configurable thread clearance.
   */
  function buildPrintableReceptorCSG(CSG, THREE, specKey, radialClearanceMm) {
    const sp = FASTENER_SPECS[specKey];
    if (!sp) throw new Error(`Unknown fastener spec: ${specKey}`);

    const blockH = 14.0;
    const baseW = sp.recOuterDia + 5.0;
    const baseD = sp.recOuterDia + 5.0;

    // Base flange (3 mm thick) + cylindrical boss column (14 mm tall)
    const baseGeom = new THREE.BoxGeometry(baseW, baseD, 3.0);
    let recCSG = CSG.fromGeometry(baseGeom, new THREE.Matrix4().makeTranslation(0, 0, 1.5));
    baseGeom.dispose();

    const colGeom = new THREE.CylinderGeometry(sp.recOuterDia / 2, sp.recOuterDia / 2, blockH, 28);
    colGeom.rotateX(Math.PI / 2);
    recCSG = recCSG.union(CSG.fromGeometry(colGeom, new THREE.Matrix4().makeTranslation(0, 0, blockH / 2)));
    colGeom.dispose();

    // Engraved identifier bars (diameter) and dots (clearance)
    const diamIdx = specKey === 'M3' ? 1 : specKey === 'M4' ? 2 : 3;
    const clearIdx = radialClearanceMm <= 0.22 ? 1 : radialClearanceMm <= 0.32 ? 2 : 3;
    recCSG = addEngravedMarker(CSG, THREE, recCSG, diamIdx, clearIdx, baseW, baseD);

    // Core bore + oversized helical thread cutter (from top Z = blockH down to Z = 2.0)
    const boreR = sp.coreDia / 2 + radialClearanceMm;
    const outerThreadR = sp.nominalDia / 2 + radialClearanceMm;
    const boreLen = blockH - 1.8;

    const boreGeom = new THREE.CylinderGeometry(boreR, boreR, boreLen + 0.6, 24);
    boreGeom.rotateX(Math.PI / 2);
    let cutterCSG = CSG.fromGeometry(boreGeom, new THREE.Matrix4().makeTranslation(0, 0, blockH - boreLen / 2 + 0.2));
    boreGeom.dispose();

    const threadCutter = buildHelicalThreadGeometry(THREE, {
      innerR: boreR - 0.15,
      outerR: outerThreadR,
      pitch: sp.pitch,
      zStart: 2.2,
      zEnd: blockH + 0.4,
      segsPerTurn: 24,
      crestFrac: 0.34,
      rootFrac: 0.78
    });
    cutterCSG = cutterCSG.union(CSG.fromGeometry(threadCutter));
    threadCutter.dispose();

    // Chamfered 45° lead-in entry at Z = blockH
    const leadGeom = new THREE.CylinderGeometry(outerThreadR, outerThreadR + 0.75, 1.2, 24);
    leadGeom.rotateX(Math.PI / 2);
    cutterCSG = cutterCSG.union(CSG.fromGeometry(leadGeom, new THREE.Matrix4().makeTranslation(0, 0, blockH - 0.3)));
    leadGeom.dispose();

    recCSG = recCSG.subtract(cutterCSG);
    return {
      csg: recCSG,
      spec: sp,
      radialClearanceMm,
      boreDiaMm: Number((boreR * 2).toFixed(2)),
      threadMajorDiaMm: Number((outerThreadR * 2).toFixed(2)),
      residualWallMm: Number(((sp.recOuterDia - outerThreadR * 2) / 2).toFixed(2))
    };
  }

  /**
   * Generate all 3 test screws, 9 test receptors, and 1 combined calibration plate.
   */
  function buildAllProbetas(CSG, THREE) {
    const screws = [];
    const receptors = [];
    const plateItems = [];
    const specs = ['M3', 'M4', 'M5'];
    const clearances = [0.20, 0.30, 0.40];

    let rowY = 0;
    for (const sk of specs) {
      const sc = buildPrintableScrewCSG(CSG, THREE, sk);
      const scGeom = sc.csg.toGeometry();
      screws.push({ id: `screw_${sk}`, name: `Tornillo FDM ${sk} (Paso ${sc.spec.pitch}mm)`, geometry: scGeom, spec: sc.spec });

      // Orient screw upright on head for support-free printing on plate
      const mUp = new THREE.Matrix4().compose(
        new THREE.Vector3(-28, rowY, sc.spec.headHeight),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1, 1)
      );
      plateItems.push(CSG.fromGeometry(scGeom, mUp));

      let colX = -6;
      for (const cl of clearances) {
        const clTag = Math.round(cl * 100);
        const rec = buildPrintableReceptorCSG(CSG, THREE, sk, cl);
        const rGeom = rec.csg.toGeometry();
        receptors.push({
          id: `receptor_${sk}_C${clTag}`,
          name: `Receptor ${sk} (Holgura ${cl.toFixed(2)}mm)`,
          geometry: rGeom,
          meta: rec
        });
        plateItems.push(CSG.fromGeometry(rGeom, new THREE.Matrix4().makeTranslation(colX, rowY, 0)));
        colX += 18;
      }
      rowY += 20;
    }

    // Thin connecting calibration tray (1.2 mm thick, overlapping Z=0..0.2) under all probetas
    const plateBase = new THREE.BoxGeometry(90, 62, 1.2);
    let plateCSG = CSG.fromGeometry(plateBase, new THREE.Matrix4().makeTranslation(-2, 20, -0.4));
    plateBase.dispose();
    for (const item of plateItems) {
      plateCSG = plateCSG.union(item);
    }

    return {
      screws,
      receptors,
      plate: { id: 'calibration_plate_all', name: 'Placa de Calibración Completa (3 Tornillos + 9 Receptores)', geometry: plateCSG.toGeometry() }
    };
  }

  function specKeyForDia(screwDia) {
    const d = Number(screwDia);
    if (d >= 4.75) return 'M5';
    if (d >= 3.75) return 'M4';
    return 'M3';
  }

  /**
   * Build the real printable FDM screw for an enclosure joint (head at Z <= 0, shaft along +Z).
   */
  function buildEnclosureScrewCSG(CSG, THREE, joint, report) {
    const sk = specKeyForDia(joint.screwDia);
    const sp = FASTENER_SPECS[sk];
    const shaftLen = report.engagementDepth + report.position.splitZ - report.bearingSurfaceZ;
    if (!(shaftLen > 2) || !(joint.headDia > 0) || !(joint.headHeight > 0)) {
      throw new Error(`Longitud de tornillo no válida para ${joint.name || joint.id}.`);
    }

    const headDia = Math.max(sp.headDia, Number(joint.headDia) || sp.headDia);
    const headH = Math.max(sp.headHeight, Number(joint.headHeight) || sp.headHeight);
    const headR = headDia / 2;
    const coreR = sp.coreDia / 2;
    const outerR = sp.nominalDia / 2;
    const hexDia = sp.hexDia;

    // Head
    const headGeom = new THREE.CylinderGeometry(headR, headR, headH, 24);
    headGeom.rotateX(Math.PI / 2);
    let screwCSG = CSG.fromGeometry(headGeom, new THREE.Matrix4().makeTranslation(0, 0, -headH / 2));
    headGeom.dispose();

    // Fillet neck transition
    const filletH = 1.2;
    const filletGeom = new THREE.CylinderGeometry(coreR, Math.min(headR - 0.3, coreR + 0.95), filletH, 24);
    filletGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(filletGeom, new THREE.Matrix4().makeTranslation(0, 0, filletH / 2 - 0.05)));
    filletGeom.dispose();

    // Unthreaded shank + core through engagement zone + lead-in tip
    const tipLen = 1.4;
    const bodyLen = Math.max(2.0, shaftLen - tipLen);
    const shaftGeom = new THREE.CylinderGeometry(coreR, coreR, bodyLen + 0.2, 24);
    shaftGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(shaftGeom, new THREE.Matrix4().makeTranslation(0, 0, bodyLen / 2)));
    shaftGeom.dispose();

    const tipGeom = new THREE.CylinderGeometry(coreR * 0.55, coreR, tipLen, 24);
    tipGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.union(CSG.fromGeometry(tipGeom, new THREE.Matrix4().makeTranslation(0, 0, bodyLen + tipLen / 2)));
    tipGeom.dispose();

    // Helical thread synchronized from Z_engageStart = (shaftLen - engagementDepth)
    const zEngageStart = Math.max(1.6, shaftLen - report.engagementDepth);
    const zEngageEnd = Math.max(zEngageStart + sp.pitch, shaftLen - 1.5);
    const threadGeom = buildHelicalThreadGeometry(THREE, {
      innerR: coreR - 0.12,
      outerR: outerR,
      pitch: sp.pitch,
      zStart: zEngageStart,
      zEnd: zEngageEnd,
      segsPerTurn: 24
    });
    screwCSG = screwCSG.union(CSG.fromGeometry(threadGeom));
    threadGeom.dispose();

    // Hex socket recess
    const hexDepth = Math.min(headH - 0.9, 2.0);
    const hexGeom = new THREE.CylinderGeometry(hexDia / 2, hexDia / 2, hexDepth + 0.4, 6);
    hexGeom.rotateX(Math.PI / 2);
    screwCSG = screwCSG.subtract(CSG.fromGeometry(hexGeom, new THREE.Matrix4().makeTranslation(0, 0, -headH + hexDepth / 2 - 0.1)));
    hexGeom.dispose();

    return { csg: screwCSG, spec: sp, headDia, headH, hexDia, shaftLen, zEngageStart, zEngageEnd };
  }

  /**
   * Build the threaded receptor cutter (in world Z coordinates) for front_shell.
   */
  function buildReceptorThreadCutterCSG(CSG, THREE, joint, env) {
    const sk = specKeyForDia(joint.screwDia);
    const sp = FASTENER_SPECS[sk];
    const radialClear = Number(joint.threadClearanceRadial ?? 0.40);
    const axialClear = Number(joint.threadClearanceAxial ?? 0.25);
    const holeComp = Number(joint.holeCompensationMm ?? 0.00);
    const axialBottom = Number(joint.axialBottomClearance ?? 0.50);
    const chamfer = Number(joint.chamferDepth ?? 1.0);
    const splitZ = env.splitZ;

    const boreR = sp.coreDia / 2 + radialClear + holeComp / 2;
    const outerThreadR = sp.nominalDia / 2 + radialClear + holeComp / 2;
    const boreDepth = joint.engagementDepth + axialBottom;
    const zStart = splitZ - 0.3;
    const zEnd = splitZ + boreDepth;

    const boreGeom = new THREE.CylinderGeometry(boreR, boreR, zEnd - zStart, 24);
    boreGeom.rotateX(Math.PI / 2);
    let cutterCSG = CSG.fromGeometry(boreGeom, new THREE.Matrix4().makeTranslation(joint.x, joint.y, (zStart + zEnd) / 2));
    boreGeom.dispose();

    const axialFracBoost = Math.min(0.14, axialClear / sp.pitch);
    const threadCutter = buildHelicalThreadGeometry(THREE, {
      innerR: boreR - 0.14,
      outerR: outerThreadR,
      pitch: sp.pitch,
      zStart: splitZ,
      zEnd: splitZ + joint.engagementDepth + 0.2,
      segsPerTurn: 24,
      crestFrac: 0.34 + axialFracBoost * 0.5,
      rootFrac: Math.min(0.88, 0.78 + axialFracBoost)
    });
    cutterCSG = cutterCSG.union(CSG.fromGeometry(threadCutter, new THREE.Matrix4().makeTranslation(joint.x, joint.y, 0)));
    threadCutter.dispose();

    if (chamfer > 0.1) {
      const chGeom = new THREE.CylinderGeometry(outerThreadR, outerThreadR + chamfer * 0.75, chamfer + 0.3, 24);
      chGeom.rotateX(Math.PI / 2);
      cutterCSG = cutterCSG.union(CSG.fromGeometry(chGeom, new THREE.Matrix4().makeTranslation(joint.x, joint.y, splitZ + chamfer / 2 - 0.15)));
      chGeom.dispose();
    }

    return { cutterCSG, spec: sp, boreR, outerThreadR, boreDepth };
  }

  /**
   * Simulate synchronized helical insertion/extraction travel (5 steps: 0% to 100%)
   * and verify zero volumetric interference against the receptor column.
   */
  function simulateHelicalScrewTravel(CSG, THREE, joint, report, env, receptorColCSG) {
    const sk = specKeyForDia(joint.screwDia);
    const sp = FASTENER_SPECS[sk];
    const screwBuilt = buildEnclosureScrewCSG(CSG, THREE, joint, report);
    const screwGeom = screwBuilt.csg.toGeometry();
    const steps = [];
    let maxInterCm3 = 0;
    let measured = true;

    for (const frac of [0.2, 0.5, 0.8, 1.0]) {
      const dz = -(1 - frac) * report.engagementDepth;
      const dTheta = -((1 - frac) * report.engagementDepth / sp.pitch) * Math.PI * 2;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(joint.x, joint.y, report.bearingSurfaceZ + dz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, dTheta)),
        new THREE.Vector3(1, 1, 1)
      );
      const sMoved = CSG.fromGeometry(screwGeom, m);
      const inter = receptorColCSG.intersect(sMoved);
      // Sin volumen (motor BSP de respaldo) no se puede medir: nunca se informa como correcto.
      if (typeof inter.volumeMm3 !== 'function') measured = false;
      const volCm3 = measured ? Number((Math.max(0, inter.volumeMm3()) / 1000).toFixed(5)) : 0;
      if (volCm3 > maxInterCm3) maxInterCm3 = volCm3;
      steps.push({ fraction: frac, axialOffsetMm: Number(dz.toFixed(2)), rotationDeg: Number((dTheta * 180 / Math.PI).toFixed(1)), intersectionCm3: volCm3 });
    }
    screwGeom.dispose();

    return {
      pitchMm: sp.pitch,
      helixSense: 'right-hand',
      measured,
      maxIntersectionCm3: measured ? maxInterCm3 : null,
      passed: measured && maxInterCm3 <= 0.0001, // 0,1 mm³: ruido numérico
      steps
    };
  }

  root.FastenerProbetas = {
    FASTENER_SPECS,
    specKeyForDia,
    buildHelicalThreadGeometry,
    buildPrintableScrewCSG,
    buildPrintableReceptorCSG,
    buildAllProbetas,
    buildEnclosureScrewCSG,
    buildReceptorThreadCutterCSG,
    simulateHelicalScrewTravel
  };
})(typeof window !== 'undefined' ? window : globalThis);
