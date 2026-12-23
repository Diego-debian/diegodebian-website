(function (root) {
  'use strict';

  /**
   * Ensure BODY-MECH-02 parameters exist on state without altering legacy geometry fields.
   */
  function ensureMech02State(state) {
    if (!state || typeof state !== 'object') return state;
    if (!state.dfm || typeof state.dfm !== 'object') state.dfm = {};
    if (typeof state.dfm.minScrewSupportClearance !== 'number') {
      state.dfm.minScrewSupportClearance = 1.0;
    }

    if (Array.isArray(state.components)) {
      for (const c of state.components) {
        if (c && c.type === 'led_ring') {
          const d = c.dims || (c.dims = {});
          if (typeof d.spokeCount !== 'number') d.spokeCount = 6;
          if (typeof d.spokeWidth !== 'number') d.spokeWidth = 2.5;
          if (typeof d.spokeDepth !== 'number') d.spokeDepth = 2.0;
          if (typeof d.rotationDeg !== 'number') d.rotationDeg = 15;
          if (typeof d.winInnerDia !== 'number') d.winInnerDia = Number(d.innerDia) || 35.0;
          if (typeof d.winOuterDia !== 'number') d.winOuterDia = Number(d.outerDia) || 45.0;
          if (typeof d.pocketDepth !== 'number') d.pocketDepth = Number(d.h) || 3.2;
          if (typeof d.mountClearance !== 'number') d.mountClearance = 0.2;
          if (typeof d.diffuser !== 'boolean') d.diffuser = false;
          if (typeof d.diffuserH !== 'number') d.diffuserH = 1.8;
          if (typeof d.diffuserClearance !== 'number') d.diffuserClearance = 0.25;
          if (!d.diffuserMount) d.diffuserMount = 'front';
          if (typeof d.ledCableEnabled !== 'boolean') d.ledCableEnabled = true;
          if (typeof d.ledCableAngleDeg !== 'number') d.ledCableAngleDeg = 270;
          if (typeof d.ledCableWidth !== 'number') d.ledCableWidth = 5.0;
          if (typeof d.ledCableHeight !== 'number') d.ledCableHeight = 3.5;
          if (typeof d.ledCableClear !== 'number') d.ledCableClear = 0.4;
        }
      }
    }
    return state;
  }

  function normalizeAngleDeg(deg) {
    let a = deg % 360;
    if (a < 0) a += 360;
    return a;
  }

  function shortestAngleDiffDeg(a, b) {
    const d = Math.abs(normalizeAngleDeg(a) - normalizeAngleDeg(b));
    return d > 180 ? 360 - d : d;
  }

  /**
   * Geometric perpendicular light-path check (+Z) for each WS2812B LED against spokes.
   * Note: Geometric ray/footprint check only, not an optical simulation.
   */
  function analyzeLedLightPath(led) {
    const d = led.dims || {};
    const ledCount = Math.max(1, Math.round(Number(d.ledCount) || 12));
    const spokeCount = Math.round(Number(d.spokeCount) || 6);
    const spokeWidth = Number(d.spokeWidth) || 2.5;
    const rotDeg = Number(d.rotationDeg) || 0;
    const winIn = Number(d.winInnerDia) || Number(d.innerDia) || 35.0;
    const winOut = Number(d.winOuterDia) || Number(d.outerDia) || 45.0;
    const rMid = (winIn + winOut) / 4;
    const ledHalfSpanDeg = (Math.atan2(2.5, Math.max(4, rMid)) * 180) / Math.PI;
    const spokeHalfSpanDeg = (Math.atan2(spokeWidth / 2, Math.max(4, rMid)) * 180) / Math.PI;

    const spokeAngles = [];
    for (let k = 0; k < spokeCount; k++) {
      spokeAngles.push(normalizeAngleDeg(rotDeg + (k * 360) / spokeCount));
    }

    const leds = [];
    let obstructedCount = 0;
    for (let i = 0; i < ledCount; i++) {
      const angle = normalizeAngleDeg((i * 360) / ledCount);
      let blockedBy = null;
      let minAngularGapDeg = 360;
      for (const sa of spokeAngles) {
        const diff = shortestAngleDiffDeg(angle, sa);
        const gap = diff - (spokeHalfSpanDeg + ledHalfSpanDeg * 0.45);
        if (gap < minAngularGapDeg) minAngularGapDeg = gap;
        if (diff < spokeHalfSpanDeg + 0.5) blockedBy = sa;
      }
      const obstructed = blockedBy !== null;
      if (obstructed) obstructedCount++;
      leds.push({ index: i, angleDeg: Number(angle.toFixed(1)), obstructed, blockedBySpokeDeg: blockedBy, minAngularGapDeg: Number(minAngularGapDeg.toFixed(2)) });
    }

    return {
      ledCount,
      spokeCount,
      spokeWidth,
      rotationDeg: rotDeg,
      winInnerDia: winIn,
      winOuterDia: winOut,
      clearCount: ledCount - obstructedCount,
      obstructedCount,
      allClear: obstructedCount === 0,
      spokeAngles,
      leds,
      note: 'Análisis geométrico perpendicular al plano emisor (+Z); no sustituye ensayo fotométrico ni óptico real.'
    };
  }

  /**
   * Build spoked LED windows, interior LED pocket, LED cable passage, and optional detachable diffuser.
   */
  function buildLedFrontAndDiffuser(CSG, THREE, hollowShellCSG, ledComps, env, state) {
    ensureMech02State(state);
    const wall = state.dfm.wallThickness;
    const clear = state.dfm.clearance;
    const tol = state.dfm.tolerance;
    const frontSurfaceZ = env.frontZ + env.bevelThickness;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const frontWallTotal = frontSurfaceZ - cavityFrontZ;

    let ledDiffuserGeom = null;
    const ledReports = [];

    for (const led of ledComps) {
      const d = led.dims || {};
      const spokeCount = Math.round(Number(d.spokeCount));
      const spokeWidth = Number(d.spokeWidth);
      const spokeDepth = Number(d.spokeDepth);
      const rotDeg = Number(d.rotationDeg) || 0;
      const winIn = Number(d.winInnerDia);
      const winOut = Number(d.winOuterDia);
      const pocketDepth = Number(d.pocketDepth);
      const mountClear = Number(d.mountClearance ?? tol);

      if (![3, 4, 6, 8].includes(spokeCount)) {
        throw new Error(`Cantidad de radios inválida (${d.spokeCount}): solo se admite 3, 4, 6 u 8.`);
      }
      if (!(spokeWidth >= 1.4 && spokeWidth <= 8.0)) {
        throw new Error(`Ancho de radio inválido (${spokeWidth} mm): debe estar entre 1.4 y 8.0 mm.`);
      }
      if (!(winOut > winIn + 3.0) || winIn < 18.0) {
        throw new Error(`Diámetros de ventana LED incompatibles (interior ${winIn} mm, exterior ${winOut} mm).`);
      }
      if (!(spokeDepth >= 1.2 && spokeDepth <= frontWallTotal + 0.5)) {
        throw new Error(`Profundidad estructural de radios (${spokeDepth} mm) incompatible con pared frontal (${frontWallTotal.toFixed(2)} mm).`);
      }
      if (!(pocketDepth >= 1.5 && pocketDepth <= frontWallTotal + 0.2)) {
        throw new Error(`Profundidad de alojamiento LED (${pocketDepth} mm) excede el espesor frontal (${frontWallTotal.toFixed(2)} mm).`);
      }

      const od = Math.max(d.outerDia, winOut) + mountClear * 2 + 0.6;
      const id = Math.max(4, Math.min(d.innerDia, winIn) - mountClear * 2 - 0.6);

      // 1. Interior LED ring pocket (from cavityFrontZ forward by pocketDepth)
      const pocketCenterZ = cavityFrontZ + pocketDepth / 2 - 0.15;
      const pocketCutDepth = pocketDepth + 0.3;
      const mPocket = new THREE.Matrix4().compose(
        new THREE.Vector3(led.pos.x, led.pos.y, pocketCenterZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      const pOut = new THREE.CylinderGeometry(od / 2, od / 2, pocketCutDepth, 32);
      let pocketCSG = CSG.fromGeometry(pOut, mPocket);
      pOut.dispose();
      const pIn = new THREE.CylinderGeometry(id / 2, id / 2, pocketCutDepth + 2, 36);
      pocketCSG = pocketCSG.subtract(CSG.fromGeometry(pIn, mPocket));
      pIn.dispose();

      // 2. Through-windows between integral structural spokes
      const throughDepth = frontWallTotal + 2.4;
      const throughCenterZ = (cavityFrontZ + frontSurfaceZ) / 2;
      const mThrough = new THREE.Matrix4().compose(
        new THREE.Vector3(led.pos.x, led.pos.y, throughCenterZ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      const wOut = new THREE.CylinderGeometry((winOut + tol * 2) / 2, (winOut + tol * 2) / 2, throughDepth, 36);
      let windowsCutCSG = CSG.fromGeometry(wOut, mThrough);
      wOut.dispose();
      const wIn = new THREE.CylinderGeometry((winIn - tol * 2) / 2, (winIn - tol * 2) / 2, throughDepth + 2, 36);
      windowsCutCSG = windowsCutCSG.subtract(CSG.fromGeometry(wIn, mThrough));
      wIn.dispose();

      // Subtract the integral spokes from the window cutter so spokes stay part of front_shell
      const rMid = (winIn + winOut) / 4;
      const radialLen = (winOut - winIn) / 2 + 5.2;
      const spokeZ = frontSurfaceZ - spokeDepth / 2 + 0.4;
      let spokesUnion = null;
      for (let k = 0; k < spokeCount; k++) {
        const angRad = THREE.MathUtils.degToRad(rotDeg + (k * 360) / spokeCount);
        const sx = led.pos.x + Math.cos(angRad) * rMid;
        const sy = led.pos.y + Math.sin(angRad) * rMid;
        const box = new THREE.BoxGeometry(spokeWidth, radialLen, spokeDepth + 0.9);
        const mSpoke = new THREE.Matrix4().compose(
          new THREE.Vector3(sx, sy, spokeZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, angRad - Math.PI / 2)),
          new THREE.Vector3(1, 1, 1)
        );
        const sCSG = CSG.fromGeometry(box, mSpoke);
        box.dispose();
        spokesUnion = spokesUnion ? spokesUnion.union(sCSG) : sCSG;
      }
      if (spokesUnion) {
        windowsCutCSG = windowsCutCSG.subtract(spokesUnion);
      }
      hollowShellCSG = hollowShellCSG.subtract(pocketCSG.union(windowsCutCSG));

      // 3. LED wiring passage from LED pocket into internal electronics cavity (without piercing outer front face)
      let cablePassageReport = { enabled: false };
      if (d.ledCableEnabled !== false) {
        const cAng = THREE.MathUtils.degToRad(Number(d.ledCableAngleDeg ?? 270));
        const cw = Math.max(2.5, Number(d.ledCableWidth) || 5.0) + (Number(d.ledCableClear) || 0.4) * 2;
        const ch = Math.max(2.0, Number(d.ledCableHeight) || 3.5);
        const cDepth = Math.min(pocketDepth + 1.2, frontWallTotal - 1.2);
        if (cDepth >= 1.5) {
          const rCable = (winIn + winOut) / 4 - 2.5;
          const cx = led.pos.x + Math.cos(cAng) * rCable;
          const cy = led.pos.y + Math.sin(cAng) * rCable;
          const cz = cavityFrontZ + cDepth / 2 - 0.4;
          const cGeom = new THREE.BoxGeometry(cw, ch + 3.0, cDepth + 0.8);
          const mCable = new THREE.Matrix4().compose(
            new THREE.Vector3(cx, cy, cz),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, cAng - Math.PI / 2)),
            new THREE.Vector3(1, 1, 1)
          );
          hollowShellCSG = hollowShellCSG.subtract(CSG.fromGeometry(cGeom, mCable));
          cGeom.dispose();
          cablePassageReport = {
            enabled: true,
            angleDeg: Number(d.ledCableAngleDeg ?? 270),
            widthMm: Number(cw.toFixed(2)),
            heightMm: Number(ch.toFixed(2)),
            depthMm: Number(cDepth.toFixed(2)),
            center: [Number(cx.toFixed(2)), Number(cy.toFixed(2)), Number(cz.toFixed(2))],
            conductors: '3 hilos (5V, GND, DIN WS2812B)'
          };
        }
      }

      // 4. Optional detachable annular diffuser (recommended front mount with retention seat)
      if (d.diffuser) {
        const diffH = Math.max(1.2, Number(d.diffuserH) || 1.8);
        const diffClear = Math.max(0.1, Number(d.diffuserClearance) ?? clear);
        const mountMode = d.diffuserMount === 'back' ? 'back' : 'front';
        const seatOutDia = winOut + diffClear * 2 + 1.6;
        const seatInDia = Math.max(4, winIn - diffClear * 2 - 1.6);
        const diffZ = mountMode === 'front'
          ? frontSurfaceZ - diffH / 2 + 0.15
          : cavityFrontZ + pocketDepth - diffH / 2;

        if (mountMode === 'front') {
          // Carve stepped retention seat in front face without severing spokes behind it
          const maxSafeSeat = Math.max(0.45, frontWallTotal - pocketDepth - 0.45);
          const seatDepth = Math.min(diffH * 0.5, maxSafeSeat);
          const mSeat = new THREE.Matrix4().compose(
            new THREE.Vector3(led.pos.x, led.pos.y, frontSurfaceZ - seatDepth / 2 + 0.1),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
            new THREE.Vector3(1, 1, 1)
          );
          const sOut = new THREE.CylinderGeometry(seatOutDia / 2, seatOutDia / 2, seatDepth + 0.2, 36);
          let seatCSG = CSG.fromGeometry(sOut, mSeat);
          sOut.dispose();
          const sIn = new THREE.CylinderGeometry(seatInDia / 2, seatInDia / 2, seatDepth + 2, 36);
          seatCSG = seatCSG.subtract(CSG.fromGeometry(sIn, mSeat));
          sIn.dispose();
          hollowShellCSG = hollowShellCSG.subtract(seatCSG);
        }

        const dOut = new THREE.CylinderGeometry((seatOutDia - diffClear * 2) / 2, (seatOutDia - diffClear * 2) / 2, diffH, 36);
        const mDiff = new THREE.Matrix4().compose(
          new THREE.Vector3(led.pos.x, led.pos.y, diffZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
          new THREE.Vector3(1, 1, 1)
        );
        let diffCSG = CSG.fromGeometry(dOut, mDiff);
        dOut.dispose();
        const dIn = new THREE.CylinderGeometry((seatInDia + diffClear * 2) / 2, (seatInDia + diffClear * 2) / 2, diffH + 2, 36);
        diffCSG = diffCSG.subtract(CSG.fromGeometry(dIn, mDiff));
        dIn.dispose();
        ledDiffuserGeom = diffCSG.toGeometry();
      }

      ledReports.push({
        id: led.id,
        lightPath: analyzeLedLightPath(led),
        cablePassage: cablePassageReport,
        diffuserEnabled: Boolean(d.diffuser),
        diffuserMount: d.diffuserMount || 'front',
        recommendedDiffuserMaterial: 'PETG Translúcido / Natural o PMMA'
      });
    }

    return { hollowShellCSG, ledDiffuserGeom, ledReports };
  }

  /**
   * Compute 3D surface-to-surface distance between a cylinder (boss/tool) along Z and an AABB.
   */
  function cylinderZToBoxSurfaceDistance(cx, cy, r, zMin, zMax, box) {
    const dx = cx < box.minX ? box.minX - cx : (cx > box.maxX ? cx - box.maxX : 0);
    const dy = cy < box.minY ? box.minY - cy : (cy > box.maxY ? cy - box.maxY : 0);
    const radialDist = Math.max(0, Math.hypot(dx, dy) - r);
    const dz = zMax < box.minZ ? box.minZ - zMax : (zMin > box.maxZ ? zMin - box.maxZ : 0);
    return Math.hypot(radialDist, dz);
  }

  function boxToBoxSurfaceDistance(a, b) {
    const dx = a.maxX < b.minX ? b.minX - a.maxX : (b.maxX < a.minX ? a.minX - b.maxX : 0);
    const dy = a.maxY < b.minY ? b.minY - a.maxY : (b.maxY < a.minY ? a.minY - b.maxY : 0);
    const dz = a.maxZ < b.minZ ? b.minZ - a.maxZ : (b.maxZ < a.minZ ? a.minZ - b.maxZ : 0);
    return Math.hypot(dx, dy, dz);
  }

  /**
   * Build AABB list for internal electronic supports (internal_cradle) & cable channels.
   */
  function getSupportBoxes(state, env) {
    const wall = state.dfm.wallThickness;
    const baseH = state.style?.includeBase !== false ? Math.max(4.0, wall * 1.6) : 0;
    const railX = Math.min(env.innerW * 0.36, 21.0);
    const railY = Math.max(baseH + 14, env.centerY - 4);
    const boxes = [];

    const oledComps = (state.components || []).filter(c => c.active !== false && c.type === 'oled');
    const mcuComps = (state.components || []).filter(c => c.active !== false && c.type === 'mcu');
    let minZ = -10.5, maxZ = 14.5;

    for (const oled of oledComps) {
      const d = oled.dims;
      const frameW = d.pcbW + 4.0, frameH = d.pcbH + 4.0, frameT = 2.4;
      const frameZ = oled.pos.z - d.pcbT - frameT / 2;
      maxZ = Math.max(maxZ, frameZ + frameT / 2);
      boxes.push({
        name: 'Marco soporte OLED',
        minX: oled.pos.x - frameW / 2, maxX: oled.pos.x + frameW / 2,
        minY: oled.pos.y - frameH / 2, maxY: oled.pos.y + frameH / 2,
        minZ: frameZ - frameT / 2, maxZ: frameZ + frameT / 2
      });
    }
    for (const mcu of mcuComps) {
      const d = mcu.dims;
      const trayW = d.w + 3.2, trayH = d.h + 3.2, trayT = 2.2;
      const trayZ = mcu.pos.z + d.d / 2 + 1.3;
      minZ = Math.min(minZ, trayZ - trayT / 2);
      boxes.push({
        name: 'Bandeja soporte MCU',
        minX: mcu.pos.x - trayW / 2, maxX: mcu.pos.x + trayW / 2,
        minY: mcu.pos.y - trayH / 2, maxY: mcu.pos.y + trayH / 2,
        minZ: trayZ - trayT / 2, maxZ: trayZ + trayT / 2
      });
    }
    if (boxes.length > 0) {
      const railLen = Math.max(10, (maxZ - minZ) + 2.0);
      const railCenterZ = (minZ + maxZ) / 2;
      const floorY = state.enclosure?.includeBase !== false ? baseH : wall;
      const legH = Math.max(6, railY - floorY + 2.0);
      const legCenterY = (railY + floorY) / 2;
      for (const side of [-1, 1]) {
        const rx = env.centerX + side * railX;
        boxes.push({
          name: side < 0 ? 'Riel soporte Izq.' : 'Riel soporte Der.',
          minX: rx - 1.5, maxX: rx + 1.5,
          minY: railY - 2.0, maxY: railY + 2.0,
          minZ: railCenterZ - railLen / 2, maxZ: railCenterZ + railLen / 2
        });
        boxes.push({
          name: side < 0 ? 'Pata soporte Izq.' : 'Pata soporte Der.',
          minX: rx - 1.5, maxX: rx + 1.5,
          minY: legCenterY - legH / 2, maxY: legCenterY + legH / 2,
          minZ: env.centerZ - 2.0, maxZ: env.centerZ + 2.0
        });
      }
    }
    return boxes;
  }

  /**
   * Real CSG volumetric intersection check between internal_cradle and all enabled screw joints
   * (bosses, back sleeves, and reinforcement ribs).
   */
  function verifyZeroCradleJointIntersection(CSG, THREE, state, env, cradleCSG) {
    if (!cradleCSG) return { checked: false, intersectionVolumeCm3: 0, passed: true };
    const wall = state.dfm.wallThickness;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const enabled = (state.joints || []).filter(j => j.enabled !== false);
    let jointsUnion = null;

    for (const j of enabled) {
      const bossR = j.bossDia / 2;
      const colLen = Math.max(2.0, (cavityFrontZ + 0.6) - env.splitZ);
      const colGeom = new THREE.CylinderGeometry(bossR, bossR, colLen, 20);
      const mCol = new THREE.Matrix4().compose(
        new THREE.Vector3(j.x, j.y, env.splitZ + colLen / 2),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      let jCSG = CSG.fromGeometry(colGeom, mCol);
      colGeom.dispose();

      const sleeveLen = Math.max(1.5, env.splitZ - (cavityBackZ - 0.5));
      const sleeveGeom = new THREE.CylinderGeometry(bossR, bossR, sleeveLen, 20);
      const mSleeve = new THREE.Matrix4().compose(
        new THREE.Vector3(j.x, j.y, (cavityBackZ - 0.5) + sleeveLen / 2),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1)
      );
      jCSG = jCSG.union(CSG.fromGeometry(sleeveGeom, mSleeve));
      sleeveGeom.dispose();

      const reinf = root.Rebuild01Core ? root.Rebuild01Core.computeJointReinforcementSpec(j, state, env) : null;
      if (reinf && reinf.type !== 'none') {
        for (const rb of (reinf.frontBoxes || [])) {
          const g = new THREE.BoxGeometry(rb.maxX - rb.minX, rb.maxY - rb.minY, rb.maxZ - rb.minZ);
          const m = new THREE.Matrix4().makeTranslation((rb.minX + rb.maxX) / 2, (rb.minY + rb.maxY) / 2, (rb.minZ + rb.maxZ) / 2);
          jCSG = jCSG.union(CSG.fromGeometry(g, m));
          g.dispose();
        }
      }
      jointsUnion = jointsUnion ? jointsUnion.union(jCSG) : jCSG;
    }

    if (!jointsUnion) return { checked: true, intersectionVolumeCm3: 0, passed: true };
    const inter = cradleCSG.intersect(jointsUnion);
    const volMm3 = inter && typeof inter.volume === 'function' ? inter.volume() : 0;
    const volCm3 = Number((Math.max(0, volMm3) / 1000).toFixed(5));
    return { checked: true, intersectionVolumeCm3: volCm3, passed: volCm3 <= 0.0001 };
  }

  /**
   * Measure real surface-to-surface clearances from all joints (boss + reinforcement + tool access)
   * to electronic supports, components, and cable passages.
   */
  function measureJointSupportClearances(state, env, getComponentBounds) {
    ensureMech02State(state);
    const minReq = Number(state.dfm?.minScrewSupportClearance ?? 2.0);
    const wall = state.dfm.wallThickness;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const backSurfaceZ = env.backZ - env.bevelThickness;
    const supportBoxes = getSupportBoxes(state, env);
    const enabledJoints = (state.joints || []).filter(j => j.enabled !== false);
    const rows = [];

    for (const j of enabledJoints) {
      const bossR = j.bossDia / 2;
      const toolAccessDia = Math.max(j.headDia + 1.5, 7.2);
      const toolR = toolAccessDia / 2;
      const reinf = root.Rebuild01Core ? root.Rebuild01Core.computeJointReinforcementSpec(j, state, env) : { frontBoxes: [] };

      let minSupportDist = Infinity;
      let nearestSupportName = '—';
      for (const sb of supportBoxes) {
        let d = cylinderZToBoxSurfaceDistance(j.x, j.y, bossR, env.splitZ, cavityFrontZ + 0.6, sb);
        for (const rb of (reinf.frontBoxes || [])) {
          d = Math.min(d, boxToBoxSurfaceDistance(rb, sb));
        }
        if (d < minSupportDist) {
          minSupportDist = d;
          nearestSupportName = sb.name;
        }
      }

      let minCompDist = Infinity;
      let nearestCompName = '—';
      for (const c of (state.components || [])) {
        if (c.active === false) continue;
        if (c.type === 'led_ring') {
          const d = Math.max(0, Math.hypot(j.x - c.pos.x, j.y - c.pos.y) - (c.dims.outerDia / 2 + bossR));
          if (d < minCompDist) { minCompDist = d; nearestCompName = c.name; }
        } else if (getComponentBounds) {
          const b = getComponentBounds(c);
          const d = cylinderZToBoxSurfaceDistance(j.x, j.y, bossR, env.splitZ, cavityFrontZ, b);
          if (d < minCompDist) { minCompDist = d; nearestCompName = c.name; }
        }
      }

      // Tool access clearance from back surface (-Z)
      const maxOffX = env.innerW / 2 - toolR * 0.4;
      const toolClear = Math.abs(j.x - env.centerX) <= maxOffX;

      const minClearance = Math.min(minSupportDist, minCompDist);
      rows.push({
        id: j.id,
        name: j.name,
        x: j.x,
        y: j.y,
        minSupportDistMm: Number(minSupportDist.toFixed(2)),
        nearestSupport: nearestSupportName,
        minCompDistMm: Number(minCompDist.toFixed(2)),
        nearestComp: nearestCompName,
        minClearanceMm: Number(minClearance.toFixed(2)),
        requiredMinMm: minReq,
        toolAccessDiaMm: Number(toolAccessDia.toFixed(2)),
        toolAccessOk: toolClear,
        passed: minClearance >= minReq - 0.01 && toolClear
      });
    }

    return {
      requiredMinMm: minReq,
      allPassed: rows.every(r => r.passed),
      minObservedMm: rows.length ? Math.min(...rows.map(r => r.minClearanceMm)) : 0,
      joints: rows
    };
  }

  /**
   * Build 3 small manufacturing test samples (Section 12):
   * 1. Sector of LED housing with 2 spokes
   * 2. Sector of diffuser ring
   * 3. Single reinforced screw boss with pilot hole
   */
  function buildSampleGeometries(CSG, THREE, state, env, frontShellCSG, ledDiffuserGeom) {
    const samples = [];
    const led = (state.components || []).find(c => c.active !== false && c.type === 'led_ring');
    const frontSurfaceZ = env.frontZ + env.bevelThickness;
    const cavityFrontZ = env.backZ + state.dfm.wallThickness + env.innerD;

    if (led && frontShellCSG) {
      const box = new THREE.BoxGeometry(40, 30, (frontSurfaceZ - cavityFrontZ) + 4);
      const m = new THREE.Matrix4().makeTranslation(led.pos.x + 12, led.pos.y + 10, (frontSurfaceZ + cavityFrontZ) / 2);
      const sectorCSG = frontShellCSG.intersect(CSG.fromGeometry(box, m));
      box.dispose();
      samples.push({ id: 'sample_led_sector', name: 'Muestra Sector LED (2 radios)', geometry: sectorCSG.toGeometry() });
    }
    if (led && ledDiffuserGeom) {
      const dCSG = CSG.fromGeometry(ledDiffuserGeom);
      const box = new THREE.BoxGeometry(32, 22, 10);
      const m = new THREE.Matrix4().makeTranslation(led.pos.x + 12, led.pos.y + 10, frontSurfaceZ);
      const dSector = dCSG.intersect(CSG.fromGeometry(box, m));
      box.dispose();
      samples.push({ id: 'sample_diffuser_sector', name: 'Muestra Sector Difusor', geometry: dSector.toGeometry() });
    }
    const j0 = (state.joints || []).find(j => j.enabled !== false);
    if (j0 && frontShellCSG) {
      const box = new THREE.BoxGeometry(18, 18, 26);
      const m = new THREE.Matrix4().makeTranslation(j0.x, j0.y, env.splitZ + 11);
      const jSector = frontShellCSG.intersect(CSG.fromGeometry(box, m));
      box.dispose();
      samples.push({ id: 'sample_reinforced_joint', name: 'Muestra Unión Reforzada + Piloto', geometry: jSector.toGeometry() });
    }
    return samples;
  }

  root.Mech02 = {
    ensureMech02State,
    analyzeLedLightPath,
    buildLedFrontAndDiffuser,
    measureJointSupportClearances,
    verifyZeroCradleJointIntersection,
    buildSampleGeometries
  };
})(typeof window !== 'undefined' ? window : globalThis);
