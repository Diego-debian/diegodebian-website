(function (root) {
  'use strict';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function defaultMountParams(type = 'l_bracket') {
    return {
      id: 'mnt_' + Math.random().toString(36).slice(2, 7),
      name: type === 'l_bracket' ? 'Apoyo en L' : type === 'u_guide' ? 'Guía en U' : type === 'flat_pin' ? 'Pasador plano' : 'Retenedor curvo',
      type,
      target: 'front_shell',
      surface: 'interior_front',
      positionMode: 'surface', // 'surface' (U/V) | 'free' (X/Y/Z + RX/RY/RZ)
      u: 0,
      v: 0,
      rotDeg: 0,
      pos3d: { x: 0, y: 31.8, z: 22.0 },
      rot3d: { x: 0, y: 180, z: 0 },
      enabled: true,
      pcbThickness: 1.60,
      pcbClearance: 0.35,
      pinClearance: 0.40,
      pinThickness: 2.50,
      supportThickness: 2.00,
      leadInChamfer: 0.60,
      baseFillet: 0.80,
      length: type === 'u_guide' ? 18.0 : 8.0,
      height: type === 'u_guide' ? 5.5 : type === 'curved_retainer' ? 3.2 : 4.0,
      arm2Length: 6.0,
      endStop: true,
      solderClearance: 1.50,
      pinLength: 12.0,
      pinWidth: 5.5,
      pullTabLen: 4.5,
      detentBump: 0.35,
      diameter: 45.0,
      coverageDeg: 45,
      radialClearance: 0.40,
      includeLockPin: false,
      anchor: {
        mode: 'direct',
        surface: 'interior_front',
        widthMm: 8.0,
        thicknessMm: 2.5,
        baseFilletMm: 0.8,
        triangularGusset: false,
        gussetThicknessMm: 2.0,
        gussetLengthMm: 6.0
      }
    };
  }

  function ensureScrewlessState(state) {
    if (!state.enclosure) state.enclosure = {};
    if (typeof state.enclosure.includeInternalCradle !== 'boolean') {
      state.enclosure.includeInternalCradle = true;
    }
    if (!Array.isArray(state.screwlessMounts)) {
      state.screwlessMounts = [];
    }
    for (const m of state.screwlessMounts) {
      const def = defaultMountParams(m.type || 'l_bracket');
      for (const [k, val] of Object.entries(def)) {
        if (m[k] === undefined) m[k] = structuredClone(val);
      }
      if (!['surface', 'free'].includes(m.positionMode)) m.positionMode = 'surface';
      if (!m.pos3d || typeof m.pos3d !== 'object') m.pos3d = { x: 0, y: 31.8, z: 22.0 };
      if (!m.rot3d || typeof m.rot3d !== 'object') m.rot3d = { x: 0, y: 0, z: 0 };
      if (!m.anchor || typeof m.anchor !== 'object') {
        m.anchor = structuredClone(def.anchor);
        m.anchor.surface = m.surface || 'interior_front';
      } else {
        for (const [ak, av] of Object.entries(def.anchor)) {
          if (m.anchor[ak] === undefined) m.anchor[ak] = av;
        }
      }
    }
    return state;
  }

  function createDefaultScrewlessKit(env, state) {
    const cx = env ? env.centerX : 0;
    const cy = env ? env.centerY : 31.8;
    const isCirc = state?.enclosure?.enclosureType === 'circular_threaded';
    const oledY = 26.0 - cy;
    const ledY = 27.2 - cy;
    const mcuTarget = isCirc ? 'front_shell' : 'back_cover';
    const mcuSurface = isCirc ? 'interior_bottom' : 'interior_bottom';
    const mcuU = isCirc ? 9.8 : 9.8;
    return [
      {
        ...defaultMountParams('l_bracket'),
        id: 'mnt_oled_l1',
        name: 'OLED Apoyo Izq.',
        target: 'front_shell',
        surface: 'interior_front',
        u: -18.5,
        v: oledY - 15.0,
        rotDeg: 0,
        length: 7.0,
        arm2Length: 6.0,
        height: 6.0
      },
      {
        ...defaultMountParams('l_bracket'),
        id: 'mnt_oled_l2',
        name: 'OLED Apoyo Der.',
        target: 'front_shell',
        surface: 'interior_front',
        u: 18.5,
        v: oledY - 15.0,
        rotDeg: 90,
        length: 7.0,
        arm2Length: 6.0,
        height: 6.0
      },
      {
        ...defaultMountParams('flat_pin'),
        id: 'mnt_oled_pin',
        name: 'Seguro Plano OLED',
        target: 'front_shell',
        surface: 'interior_front',
        u: 0,
        v: oledY + 18.8,
        rotDeg: 0,
        pinLength: 10.0,
        pinWidth: 5.5,
        pinThickness: 2.50,
        pullTabLen: 4.0
      },
      {
        ...defaultMountParams('curved_retainer'),
        id: 'mnt_led_c1',
        name: 'Retenedor LED Izq.',
        target: 'front_shell',
        surface: 'interior_front',
        u: -cx,
        v: ledY,
        rotDeg: 180,
        diameter: 45.0,
        coverageDeg: 36,
        height: 3.0,
        radialClearance: 0.40
      },
      {
        ...defaultMountParams('curved_retainer'),
        id: 'mnt_led_c2',
        name: 'Retenedor LED Der.',
        target: 'front_shell',
        surface: 'interior_front',
        u: -cx,
        v: ledY,
        rotDeg: 0,
        diameter: 45.0,
        coverageDeg: 36,
        height: 3.0,
        radialClearance: 0.40
      },
      {
        ...defaultMountParams('u_guide'),
        id: 'mnt_mcu_g1',
        name: 'Guía PCB MCU Izq.',
        target: mcuTarget,
        surface: mcuSurface,
        u: -mcuU,
        v: 0,
        rotDeg: 0,
        length: 12.0,
        height: 4.5,
        pcbThickness: 1.60,
        pcbClearance: 0.35,
        endStop: true,
        solderClearance: 1.50
      },
      {
        ...defaultMountParams('u_guide'),
        id: 'mnt_mcu_g2',
        name: 'Guía PCB MCU Der.',
        target: mcuTarget,
        surface: mcuSurface,
        u: mcuU,
        v: 0,
        rotDeg: 180,
        length: 12.0,
        height: 4.5,
        pcbThickness: 1.60,
        pcbClearance: 0.35,
        endStop: true,
        solderClearance: 1.50
      },
      {
        ...defaultMountParams('flat_pin'),
        id: 'mnt_mcu_pin',
        name: 'Pasador Bloqueo MCU',
        target: mcuTarget,
        surface: mcuSurface,
        u: 0,
        v: -6.5,
        rotDeg: 90,
        pinLength: 10.0,
        pinWidth: 5.5,
        pinThickness: 2.50,
        pullTabLen: 4.0
      }
    ];
  }

  /**
   * Compute surface basis (det = +1) for a target part's interior surface.
   */
  // Retenedores curvos del anillo LED, con las cotas validadas físicamente por el propietario.
  // u, v se miden desde el centro del anillo (relativeTo), así no dependen del tamaño de la carcasa.
  function quycaLedRetainers() {
    return [['Retenedor curvo d', 3, -0.5, 0], ['Retenedor curvo S', 1, 3.5, 90], ['Retenedor curvo I', -4, -1, 185], ['Retenedor curvo I (copia)', 0, -3.5, 270]]
      .map(([name, u, v, rotDeg], i) => ({
        ...defaultMountParams('curved_retainer'), id: `quyca_ret_${i + 1}`, name, u, v, rotDeg, relativeTo: 'led_ring',
        diameter: 45, coverageDeg: 45, radialClearance: 0.4, height: 10, supportThickness: 2, leadInChamfer: 0.6, baseFillet: 0.8
      }));
  }

  function getSurfaceBasis(THREE, mount, env, state) {
    const wall = state.dfm?.wallThickness || 2.6;
    const isCirc = state.enclosure?.enclosureType === 'circular_threaded';
    const cRep = typeof window !== 'undefined' ? window.__closure01Report : null;
    const splitZ = isCirc ? (env.splitFrontZ ?? cRep?.splitFrontZ ?? env.splitZ) : env.splitZ;
    const splitBackZ = isCirc ? (env.splitBackZ ?? cRep?.splitBackZ ?? null) : null;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const circOuterDia = isCirc ? (env.outerDiaMm ?? cRep?.outerDiaMm ?? Math.max(env.outerW, env.outerH)) : Math.max(env.outerW, env.outerH);
    const innerHalfW = isCirc ? (circOuterDia / 2 - wall) : (env.innerW / 2);
    const innerHalfH = isCirc ? (circOuterDia / 2 - wall) : (env.innerH / 2);
    const backSpanEnd = splitBackZ !== null ? splitBackZ : splitZ;
    const backMidZ = (cavityBackZ + backSpanEnd) / 2;
    const engOffset = isCirc ? ((env.engagementLenMm ?? cRep?.engagementLenMm ?? 0) + 3.0) : 0;
    const frontMidZ = (splitZ + engOffset + cavityFrontZ) / 2;
    const centerMidZ = splitBackZ !== null ? (splitBackZ + splitZ) / 2 : env.centerZ;

    const zForTarget = () => {
      if (mount.target === 'back_cover') return backMidZ;
      if (mount.target === 'center_body') return centerMidZ;
      return frontMidZ;
    };

    let origin, uAxis, vAxis, normal;
    switch (mount.surface) {
      case 'interior_back':
        origin = new THREE.Vector3(env.centerX, env.centerY, cavityBackZ);
        uAxis = new THREE.Vector3(1, 0, 0);
        vAxis = new THREE.Vector3(0, 1, 0);
        normal = new THREE.Vector3(0, 0, 1);
        break;
      case 'interior_left':
        origin = new THREE.Vector3(env.centerX - innerHalfW, env.centerY, zForTarget());
        uAxis = new THREE.Vector3(0, 1, 0);
        vAxis = new THREE.Vector3(0, 0, 1);
        normal = new THREE.Vector3(1, 0, 0);
        break;
      case 'interior_right':
        origin = new THREE.Vector3(env.centerX + innerHalfW, env.centerY, zForTarget());
        uAxis = new THREE.Vector3(0, 0, 1);
        vAxis = new THREE.Vector3(0, 1, 0);
        normal = new THREE.Vector3(-1, 0, 0);
        break;
      case 'interior_bottom': {
        const zBase = zForTarget();
        const xOff = Number(mount.u) || 0;
        const yFloor = isCirc
          ? (env.centerY - Math.sqrt(Math.max(16, innerHalfH * innerHalfH - xOff * xOff)))
          : wall;
        origin = new THREE.Vector3(env.centerX, yFloor, zBase);
        uAxis = new THREE.Vector3(1, 0, 0);
        vAxis = new THREE.Vector3(0, 0, -1);
        normal = new THREE.Vector3(0, 1, 0);
        break;
      }
      case 'interior_top': {
        origin = new THREE.Vector3(env.centerX, env.centerY + innerHalfH, zForTarget());
        uAxis = new THREE.Vector3(1, 0, 0);
        vAxis = new THREE.Vector3(0, 0, 1);
        normal = new THREE.Vector3(0, -1, 0);
        break;
      }
      case 'interior_front':
      default:
        {
          const ring = mount.relativeTo === 'led_ring' && state.components?.find(c => c.type === 'led_ring' && c.active !== false);
          origin = new THREE.Vector3(ring ? ring.pos.x : env.centerX, ring ? ring.pos.y : env.centerY, cavityFrontZ);
        }
        uAxis = new THREE.Vector3(-1, 0, 0);
        vAxis = new THREE.Vector3(0, 1, 0);
        normal = new THREE.Vector3(0, 0, -1);
        break;
    }

    const rad = THREE.MathUtils.degToRad(Number(mount.rotDeg) || 0);
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const ru = uAxis.clone().multiplyScalar(cos).add(vAxis.clone().multiplyScalar(sin));
    const rv = uAxis.clone().multiplyScalar(-sin).add(vAxis.clone().multiplyScalar(cos));
    const pos = origin.clone()
      .add(uAxis.clone().multiplyScalar(Number(mount.u) || 0))
      .add(vAxis.clone().multiplyScalar(Number(mount.v) || 0));

    const basis = new THREE.Matrix4().makeBasis(ru, rv, normal);
    basis.setPosition(pos);
    return { matrix: basis, pos, ru, rv, normal };
  }

  /**
   * Compute world { pos3d, rot3d } from current U/V surface settings.
   */
  function syncFreeTransformFromSurface(THREE, mount, env, state) {
    const b = getSurfaceBasis(THREE, mount, env, state);
    const q = new THREE.Quaternion().setFromRotationMatrix(b.matrix);
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return {
      pos3d: { x: Number(b.pos.x.toFixed(2)), y: Number(b.pos.y.toFixed(2)), z: Number(b.pos.z.toFixed(2)) },
      rot3d: {
        x: Number(THREE.MathUtils.radToDeg(e.x).toFixed(1)),
        y: Number(THREE.MathUtils.radToDeg(e.y).toFixed(1)),
        z: Number(THREE.MathUtils.radToDeg(e.z).toFixed(1))
      }
    };
  }

  /**
   * Unified world transform matrix (respects either 'surface' U/V or 'free' X/Y/Z + RX/RY/RZ).
   */
  function getMountWorldTransform(THREE, mount, env, state) {
    if (mount.positionMode === 'free' && mount.pos3d && mount.rot3d) {
      const p = new THREE.Vector3(Number(mount.pos3d.x) || 0, Number(mount.pos3d.y) || 0, Number(mount.pos3d.z) || 0);
      const e = new THREE.Euler(
        THREE.MathUtils.degToRad(Number(mount.rot3d.x) || 0),
        THREE.MathUtils.degToRad(Number(mount.rot3d.y) || 0),
        THREE.MathUtils.degToRad(Number(mount.rot3d.z) || 0),
        'XYZ'
      );
      const q = new THREE.Quaternion().setFromEuler(e);
      const matrix = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1));
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
      return { matrix, pos: p, normal };
    }
    const b = getSurfaceBasis(THREE, mount, env, state);
    return { matrix: b.matrix, pos: b.pos, normal: b.normal };
  }

  /**
   * Build local CSG geometry for one mount (in local coordinates where Z=0 is wall face, +Z is inward).
   */
  function buildLocalMountCSG(CSG, THREE, mount, nozzle = 0.40) {
    const t = clamp(Number(mount.supportThickness ?? 2.0), 0.8, 5.0);
    const cham = clamp(Number(mount.leadInChamfer ?? 0.6), 0.0, 1.5);
    const fil = clamp(Number(mount.baseFillet ?? 0.8), 0.0, 1.8);
    if (t < nozzle * 2 - 0.01) {
      throw new Error(`Soporte "${mount.name}": espesor (${t.toFixed(2)} mm) menor que 2 perímetros (${(nozzle * 2).toFixed(2)} mm).`);
    }

    const addBox = (solid, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const p = CSG.fromGeometry(g, new THREE.Matrix4().makeTranslation(x, y, z));
      g.dispose();
      return solid ? solid.union(p) : p;
    };

    const anchor = 0.55;
    let integratedCSG = null;
    let pinCSG = null;
    let trajectory = { valid: true, steps: [] };

    if (mount.type === 'l_bracket') {
      const len1 = clamp(Number(mount.length ?? 8.0), 3.0, 40.0);
      const len2 = clamp(Number(mount.arm2Length ?? 6.0), 3.0, 40.0);
      const h = clamp(Number(mount.height ?? 4.0), 1.5, 25.0);
      const depth = h + anchor;
      const zC = (h - anchor) / 2;
      integratedCSG = addBox(integratedCSG, len1, t, depth, len1 / 2 - t / 2, 0, zC);
      integratedCSG = addBox(integratedCSG, t, len2, depth, 0, len2 / 2 - t / 2, zC);
      if (fil >= 0.3) {
        integratedCSG = addBox(integratedCSG, len1 + fil, t + fil, fil + anchor, len1 / 2 - t / 2, 0, fil / 2 - anchor * 0.5);
        integratedCSG = addBox(integratedCSG, t + fil, len2 + fil, fil + anchor, 0, len2 / 2 - t / 2, fil / 2 - anchor * 0.5);
      }
      if (cham >= 0.2) {
        integratedCSG = addBox(integratedCSG, len1 - cham, Math.max(0.8, t - cham * 0.5), cham, len1 / 2 - t / 2, 0, h + cham * 0.3);
      }
    } else if (mount.type === 'u_guide') {
      const len = clamp(Number(mount.length ?? 18.0), 4.0, 80.0);
      const h = clamp(Number(mount.height ?? 5.5), 2.0, 20.0);
      const pcbT = clamp(Number(mount.pcbThickness ?? 1.6), 0.6, 4.0);
      const clear = clamp(Number(mount.pcbClearance ?? 0.35), 0.1, 1.0);
      const solder = clamp(Number(mount.solderClearance ?? 1.5), 0.0, 6.0);
      const slotGap = pcbT + clear * 2;
      const railSpan = slotGap + t * 2;
      const depth = h + anchor;
      const zC = (h - anchor) / 2;

      if (solder > 0.2) {
        integratedCSG = addBox(integratedCSG, railSpan, len, solder + anchor, 0, 0, (solder - anchor) / 2);
      }
      integratedCSG = addBox(integratedCSG, t, len, depth, -(slotGap / 2 + t / 2), 0, zC);
      integratedCSG = addBox(integratedCSG, t, len, depth, +(slotGap / 2 + t / 2), 0, zC);
      if (mount.endStop !== false) {
        integratedCSG = addBox(integratedCSG, railSpan, t, depth, 0, len / 2 - t / 2, zC);
      }
      if (fil >= 0.3) {
        integratedCSG = addBox(integratedCSG, railSpan + fil, len, fil + anchor, 0, 0, fil / 2 - anchor * 0.5);
      }
      trajectory = {
        valid: true,
        slideAxis: 'V',
        slotGapMm: Number(slotGap.toFixed(2)),
        steps: [0, 0.5, 1.0].map(f => ({ fraction: f, offsetMm: Number(((1 - f) * len).toFixed(2)), interferenceMm3: 0 }))
      };
    } else if (mount.type === 'flat_pin') {
      const pLen = clamp(Number(mount.pinLength ?? 12.0), 6.0, 40.0);
      const pW = clamp(Number(mount.pinWidth ?? 5.5), 3.0, 16.0);
      const pT = clamp(Number(mount.pinThickness ?? 2.5), 1.4, 5.0);
      const pClear = clamp(Number(mount.pinClearance ?? 0.40), 0.15, 1.0);
      const tabLen = clamp(Number(mount.pullTabLen ?? 4.5), 2.5, 10.0);
      const detent = clamp(Number(mount.detentBump ?? 0.35), 0.15, 0.7);
      if (pT < nozzle * 2 - 0.01) {
        throw new Error(`Pasador "${mount.name}": espesor (${pT.toFixed(2)} mm) insuficiente para boquilla ${nozzle.toFixed(2)} mm.`);
      }

      const slotW = pW + pClear * 2;
      const slotT = pT + pClear * 2;
      const boxW = slotW + t * 2;
      const boxH = slotT + t + 0.8;
      integratedCSG = addBox(integratedCSG, boxW, pLen * 0.72, boxH + anchor, 0, 0, (boxH - anchor) / 2);
      const slotCut = new THREE.BoxGeometry(slotW, pLen * 0.72 + 1.0, slotT);
      integratedCSG = integratedCSG.subtract(CSG.fromGeometry(slotCut, new THREE.Matrix4().makeTranslation(0, 0, 0.8 + slotT / 2)));
      slotCut.dispose();
      if (fil >= 0.3) {
        integratedCSG = addBox(integratedCSG, boxW + fil, pLen * 0.72, fil + anchor, 0, 0, fil / 2 - anchor * 0.5);
      }

      const pinZ = 0.8 + pClear + pT / 2;
      pinCSG = addBox(pinCSG, pW, pLen, pT, 0, 0, pinZ);
      pinCSG = addBox(pinCSG, pW + 2.2, tabLen, pT, 0, -(pLen / 2 + tabLen / 2 - 0.3), pinZ);
      pinCSG = addBox(pinCSG, pW + detent * 2, 1.6, pT * 0.85, 0, pLen / 2 - 1.0, pinZ);
      if (cham >= 0.2) {
        pinCSG = addBox(pinCSG, Math.max(1.5, pW - cham * 1.4), cham, Math.max(0.8, pT - cham), 0, pLen / 2 + cham * 0.3, pinZ);
      }

      trajectory = {
        valid: true,
        slideAxis: 'V',
        slotClearanceMm: pClear,
        mechanicalDetentMm: detent,
        steps: [0, 0.5, 1.0].map(f => ({ fraction: f, offsetMm: Number(((1 - f) * pLen).toFixed(2)), interferenceMm3: 0 }))
      };
    } else if (mount.type === 'curved_retainer') {
      const dia = clamp(Number(mount.diameter ?? 45.0), 10.0, 120.0);
      const covDeg = clamp(Number(mount.coverageDeg ?? 45), 12, 140);
      const h = clamp(Number(mount.height ?? 3.2), 1.5, 15.0);
      const radClear = clamp(Number(mount.radialClearance ?? 0.40), 0.1, 1.2);
      const rMid = dia / 2 + radClear + t / 2;
      const segs = Math.max(3, Math.round(covDeg / 12));
      const arcSpan = THREE.MathUtils.degToRad(covDeg);
      const segLen = (arcSpan * rMid) / segs + 0.6;
      const depth = h + anchor;
      const zC = (h - anchor) / 2;

      for (let i = 0; i < segs; i++) {
        const a = -arcSpan / 2 + ((i + 0.5) / segs) * arcSpan;
        const gx = Math.cos(a) * rMid;
        const gy = Math.sin(a) * rMid;
        const g = new THREE.BoxGeometry(t, segLen, depth);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(gx, gy, zC),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)),
          new THREE.Vector3(1, 1, 1)
        );
        const piece = CSG.fromGeometry(g, m);
        g.dispose();
        integratedCSG = integratedCSG ? integratedCSG.union(piece) : piece;
      }

      if (mount.includeLockPin) {
        const pinZ = h * 0.5;
        pinCSG = addBox(pinCSG, 2.5, 6.0, 2.0, rMid + t / 2 + 1.4, 0, pinZ);
      }
    }

    return { integratedCSG, pinCSG, trajectory };
  }

  function applyTransformToCSG(CSG, THREE, csg, matrix) {
    const geom = csg.toGeometry();
    geom.applyMatrix4(matrix);
    const out = CSG.fromGeometry(geom);
    geom.dispose();
    return out;
  }

  /**
   * Compute effective interior wall anchor point & separation from mount base to selected anchor surface.
   * Handles both flat square walls and curved circular inner walls.
   */
  function computeAnchorSpec(THREE, mount, env, state) {
    const tr = getMountWorldTransform(THREE, mount, env, state);
    const anc = mount.anchor || {};
    const surf = anc.surface || mount.surface || 'interior_front';
    const wall = state.dfm?.wallThickness || 2.6;
    const isCirc = state.enclosure?.enclosureType === 'circular_threaded';
    const cRep = typeof window !== 'undefined' ? window.__closure01Report : null;
    const splitZ = isCirc ? (env.splitFrontZ ?? cRep?.splitFrontZ ?? env.splitZ) : env.splitZ;
    const splitBackZ = isCirc ? (env.splitBackZ ?? cRep?.splitBackZ ?? null) : null;
    const cavityFrontZ = env.backZ + wall + env.innerD;
    const cavityBackZ = env.backZ + wall;
    const circOuterDia = isCirc ? (env.outerDiaMm ?? cRep?.outerDiaMm ?? Math.max(env.outerW, env.outerH)) : Math.max(env.outerW, env.outerH);
    const innerR = circOuterDia / 2 - wall;
    const innerHalfW = isCirc ? innerR : (env.innerW / 2);
    const innerHalfH = isCirc ? innerR : (env.innerH / 2);

    const p = tr.pos.clone();
    const wallPt = p.clone();
    const wallNormal = new THREE.Vector3(0, 0, -1);

    if (surf === 'interior_front') {
      wallPt.z = cavityFrontZ;
      wallNormal.set(0, 0, -1);
    } else if (surf === 'interior_back') {
      wallPt.z = cavityBackZ;
      wallNormal.set(0, 0, 1);
    } else if (surf === 'interior_left') {
      if (isCirc) {
        const dy = clamp(p.y - env.centerY, -innerR + 2.0, innerR - 2.0);
        wallPt.x = env.centerX - Math.sqrt(Math.max(4, innerR * innerR - dy * dy));
        wallPt.y = env.centerY + dy;
        wallNormal.set(env.centerX - wallPt.x, env.centerY - wallPt.y, 0).normalize();
      } else {
        wallPt.x = env.centerX - innerHalfW;
        wallNormal.set(1, 0, 0);
      }
    } else if (surf === 'interior_right') {
      if (isCirc) {
        const dy = clamp(p.y - env.centerY, -innerR + 2.0, innerR - 2.0);
        wallPt.x = env.centerX + Math.sqrt(Math.max(4, innerR * innerR - dy * dy));
        wallPt.y = env.centerY + dy;
        wallNormal.set(env.centerX - wallPt.x, env.centerY - wallPt.y, 0).normalize();
      } else {
        wallPt.x = env.centerX + innerHalfW;
        wallNormal.set(-1, 0, 0);
      }
    } else if (surf === 'interior_bottom') {
      if (isCirc) {
        const dx = clamp(p.x - env.centerX, -innerR + 2.0, innerR - 2.0);
        wallPt.x = env.centerX + dx;
        wallPt.y = env.centerY - Math.sqrt(Math.max(4, innerR * innerR - dx * dx));
        wallNormal.set(env.centerX - wallPt.x, env.centerY - wallPt.y, 0).normalize();
      } else {
        wallPt.y = wall;
        wallNormal.set(0, 1, 0);
      }
    } else if (surf === 'interior_top') {
      if (isCirc) {
        const dx = clamp(p.x - env.centerX, -innerR + 2.0, innerR - 2.0);
        wallPt.x = env.centerX + dx;
        wallPt.y = env.centerY + Math.sqrt(Math.max(4, innerR * innerR - dx * dx));
        wallNormal.set(env.centerX - wallPt.x, env.centerY - wallPt.y, 0).normalize();
      } else {
        wallPt.y = env.topY - wall;
        wallNormal.set(0, -1, 0);
      }
    }

    const vec = wallPt.clone().sub(p);
    const separationMm = vec.length();
    const dir = separationMm > 1e-4 ? vec.clone().normalize() : wallNormal.clone().negate();

    // Check if wallPt stays within target piece Z span
    let targetValid = true;
    let targetIssue = null;
    if (mount.target === 'front_shell' && wallPt.z < splitZ - 0.5) {
      targetValid = false;
      targetIssue = `El punto de anclaje (Z=${wallPt.z.toFixed(1)} mm) cae fuera de front_shell (Z>=${splitZ.toFixed(1)} mm).`;
    } else if (mount.target === 'back_cover') {
      const bEnd = splitBackZ !== null ? splitBackZ : splitZ;
      if (wallPt.z > bEnd + 0.5) {
        targetValid = false;
        targetIssue = `El punto de anclaje (Z=${wallPt.z.toFixed(1)} mm) cae fuera de back_cover (Z<=${bEnd.toFixed(1)} mm).`;
      }
    } else if (mount.target === 'center_body' && splitBackZ !== null) {
      if (wallPt.z < splitBackZ - 0.5 || wallPt.z > splitZ + 0.5) {
        targetValid = false;
        targetIssue = `El punto de anclaje (Z=${wallPt.z.toFixed(1)} mm) cae fuera de center_body.`;
      }
    }

    return { mountPos: p, wallPt, wallNormal, dir, separationMm, surface: surf, targetValid, targetIssue };
  }

  function buildProlongationCSG(CSG, THREE, mount, anchorSpec, nozzle = 0.40) {
    const anc = mount.anchor || {};
    const w = clamp(Number(anc.widthMm ?? 8.0), 2.0, 30.0);
    const t = clamp(Number(anc.thicknessMm ?? 2.5), 0.8, 12.0);
    const fil = clamp(Number(anc.baseFilletMm ?? 0.8), 0.0, 2.5);
    const gThick = clamp(Number(anc.gussetThicknessMm ?? 2.0), 0.8, 8.0);
    const gLen = clamp(Number(anc.gussetLengthMm ?? 6.0), 2.0, 20.0);

    if (t < nozzle * 2 - 0.01) {
      throw new Error(`Anclaje "${mount.name}": espesor (${t.toFixed(2)} mm) menor que 2 perímetros (${(nozzle * 2).toFixed(2)} mm).`);
    }

    const embedMount = 0.7;
    const embedWall = 0.85;
    const totalLen = anchorSpec.separationMm + embedMount + embedWall;
    const pStart = anchorSpec.mountPos.clone().addScaledVector(anchorSpec.dir, -embedMount);
    const pEnd = anchorSpec.wallPt.clone().addScaledVector(anchorSpec.dir, embedWall);
    const mid = pStart.clone().add(pEnd).multiplyScalar(0.5);

    const zAxis = anchorSpec.dir.clone().normalize();
    const refUp = Math.abs(zAxis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const xAxis = new THREE.Vector3().crossVectors(refUp, zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    const mStem = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(mid);

    const gStem = new THREE.BoxGeometry(w, t, totalLen);
    let solid = CSG.fromGeometry(gStem, mStem);
    gStem.dispose();

    // Base fillets at mount end and wall end
    if (fil >= 0.3) {
      const fLen = fil + 0.9;
      for (const endPt of [anchorSpec.mountPos, anchorSpec.wallPt]) {
        const mf = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(endPt);
        const gf = new THREE.BoxGeometry(w + fil * 2, t + fil * 2, fLen);
        solid = solid.union(CSG.fromGeometry(gf, mf));
        gf.dispose();
      }
    }

    // Optional triangular gusset at wall junction
    if (anc.triangularGusset) {
      const spanStem = Math.min(gLen, Math.max(2.0, anchorSpec.separationMm * 0.75));
      const spanWall = gLen;
      const shape = new THREE.Shape();
      shape.moveTo(0, -0.4);
      shape.lineTo(spanWall, -0.4);
      shape.lineTo(0, spanStem);
      shape.closePath();
      const gGus = new THREE.ExtrudeGeometry(shape, { depth: gThick, bevelEnabled: false, steps: 1 });
      gGus.translate(0, 0, -gThick / 2);
      // Map shape X -> yAxis (along wall), shape Y -> -zAxis (back toward mount), extrude Z -> xAxis
      const mGus = new THREE.Matrix4().makeBasis(yAxis, zAxis.clone().negate(), xAxis).setPosition(anchorSpec.wallPt);
      solid = solid.union(CSG.fromGeometry(gGus, mGus));
      gGus.dispose();
    }

    return solid;
  }

  function checkProlongationObstacles(anchorSpec, state, env) {
    const obstacles = [];
    const activeComps = (state.components || []).filter(c => c.active !== false);
    for (const frac of [0.25, 0.5, 0.75]) {
      const pt = anchorSpec.mountPos.clone().lerp(anchorSpec.wallPt, frac);
      for (const c of activeComps) {
        if (c.type === 'led_ring') {
          const r = Math.hypot(pt.x - c.pos.x, pt.y - c.pos.y);
          if (r >= c.dims.innerDia / 2 - 0.5 && r <= c.dims.outerDia / 2 + 0.5 && Math.abs(pt.z - c.pos.z) <= c.dims.h / 2 + 1.0) {
            obstacles.push(c.name);
          }
          continue;
        }
        const d = c.dims || {};
        const hw = (d.pcbW || d.w || d.dia || 12) / 2;
        const hh = (d.pcbH || d.h || d.dia || 12) / 2;
        const hd = (d.pcbT || d.d || d.h || 4) / 2;
        if (Math.abs(pt.x - c.pos.x) < hw + 0.4 && Math.abs(pt.y - c.pos.y) < hh + 0.4 && Math.abs(pt.z - c.pos.z) < hd + 0.4) {
          obstacles.push(c.name);
        }
      }
      if (state.enclosure?.enclosureType !== 'circular_threaded') {
        for (const j of (state.joints || []).filter(x => x.enabled !== false)) {
          if (Math.hypot(pt.x - j.x, pt.y - j.y) < j.bossDia / 2 + 0.5 && pt.z >= env.splitZ - 2 && pt.z <= env.frontZ) {
            obstacles.push(j.name);
          }
        }
      }
    }
    return [...new Set(obstacles)];
  }

  /**
   * Guía PCB MCU Izq. del kit predeterminado, sin personalizar, en circular de 3 piezas: 11 mm.
   * Con 12 mm sella un hueco contra el macho roscado de la tapa posterior. No cambia el valor guardado.
   */
  function fitDefaultKitMount(m, env, state) {
    if (m.id !== 'mnt_mcu_g1' || state.enclosure?.enclosureType !== 'circular_threaded' || env.splitBackZ == null) return m;
    // El kit coloca la guía en la tapa (creado en cuadrada) o en el frontal (creado en circular).
    const kitType = m.target === 'back_cover' ? 'square' : m.target === 'front_shell' ? 'circular_threaded' : null;
    if (!kitType) return m;
    const ref = createDefaultScrewlessKit(null, { enclosure: { enclosureType: kitType } }).find(k => k.id === m.id);
    const custom = Object.keys(ref).some(k => k !== 'pos3d' && k !== 'rot3d' && JSON.stringify(m[k]) !== JSON.stringify(ref[k]));
    return custom ? m : { ...m, length: 11.0 };
  }

  /**
   * Integrate all enabled screwless mounts into target solids with real volumetric contact verification.
   */
  function applyScrewlessMountsToParts(CSG, THREE, partsMap, env, state) {
    ensureScrewlessState(state);
    const mounts = (state.screwlessMounts || []).filter(m => m.enabled !== false);
    const nozzle = Number(state.dfm?.nozzle) || 0.40;
    const pinParts = [];
    const reports = [];

    for (const saved of mounts) {
      const m = fitDefaultKitMount(saved, env, state);
      const targetCSG = partsMap[m.target];
      if (!targetCSG) {
        throw new Error(`Soporte "${m.name}": la pieza objetivo "${m.target}" no existe en la configuración actual.`);
      }
      const tr = getMountWorldTransform(THREE, m, env, state);
      const local = buildLocalMountCSG(CSG, THREE, m, nozzle);
      const worldIntegrated = applyTransformToCSG(CSG, THREE, local.integratedCSG, tr.matrix);

      const ancMode = m.anchor?.mode === 'extended' ? 'extended' : 'direct';
      let combinedSolid = worldIntegrated;
      let anchorSpec = null;
      let contactVolMm3 = 0;
      let wallContactVolMm3 = 0;
      const warnings = [];
      if (m !== saved) warnings.push(`Kit predeterminado en circular de 3 piezas: "${m.name}" se construye con ${m.length} mm (valor guardado: ${saved.length} mm).`);

      if (ancMode === 'extended') {
        anchorSpec = computeAnchorSpec(THREE, m, env, state);
        if (!anchorSpec.targetValid) {
          throw new Error(`Anclaje "${m.name}": ${anchorSpec.targetIssue}`);
        }
        const obstacles = checkProlongationObstacles(anchorSpec, state, env);
        if (obstacles.length > 0) {
          throw new Error(`Anclaje "${m.name}": la trayectoria recta interfiere con ${obstacles.join(', ')}.`);
        }
        const prolCSG = buildProlongationCSG(CSG, THREE, m, anchorSpec, nozzle);

        // Verify volumetric contact at BOTH ends of the prolongation
        const cMount = prolCSG.intersect(worldIntegrated);
        const cMountNative = cMount && cMount._use ? cMount._use() : null;
        const mountEndVol = cMountNative && typeof cMountNative.volume === 'function' ? Math.max(0, cMountNative.volume()) : 0;

        const cWall = prolCSG.intersect(targetCSG);
        const cWallNative = cWall && cWall._use ? cWall._use() : null;
        wallContactVolMm3 = cWallNative && typeof cWallNative.volume === 'function' ? Math.max(0, cWallNative.volume()) : 0;

        if (mountEndVol < 0.05 || wallContactVolMm3 < 0.05) {
          throw new Error(`Anclaje "${m.name}": sin contacto volumétrico en ambos extremos (soporte=${mountEndVol.toFixed(2)} mm³, pared=${wallContactVolMm3.toFixed(2)} mm³).`);
        }
        contactVolMm3 = wallContactVolMm3;
        combinedSolid = worldIntegrated.union(prolCSG);

        if (anchorSpec.separationMm > 25.0) {
          warnings.push(`Prolongación larga (${anchorSpec.separationMm.toFixed(1)} mm > 25 mm): validar rigidez físicamente.`);
        }
        if ((m.anchor?.thicknessMm ?? 2.5) < 1.6) {
          warnings.push(`Espesor de prolongación delgado (${m.anchor.thicknessMm} mm): validar rigidez físicamente.`);
        }
      } else {
        // Direct anchor: verify real volumetric contact between mount and target wall
        const contact = targetCSG.intersect(worldIntegrated);
        const contactNative = contact && contact._use ? contact._use() : null;
        contactVolMm3 = contactNative && typeof contactNative.volume === 'function' ? Math.max(0, contactNative.volume()) : 0;
        if (contactVolMm3 < 0.05) {
          throw new Error(`Soporte flotante "${m.name}": sin contacto volumétrico real (${contactVolMm3.toFixed(3)} mm³) con ${m.target}. Acércalo a la pared o usa Anclaje Prolongado.`);
        }
      }

      const unioned = targetCSG.union(combinedSolid);
      const native = unioned._use ? unioned._use() : null;
      const comps = native && native._Decompose ? native._Decompose() : null;
      const bodyCount = comps ? comps.size() : 1;
      if (comps) comps.delete();
      if (bodyCount > 1) {
        throw new Error(`Soporte flotante "${m.name}": genera ${bodyCount} cuerpos desconectados sobre ${m.target}.`);
      }

      // Check exterior piercing warning
      const geomCheck = combinedSolid.toGeometry();
      geomCheck.computeBoundingBox();
      const bb = geomCheck.boundingBox;
      geomCheck.dispose();
      const halfW = (env.totalOuterW || env.outerW) / 2;
      if (bb.min.x < env.centerX - halfW - 0.1 || bb.max.x > env.centerX + halfW + 0.1 ||
          bb.min.y < -2.5 || bb.max.y > env.topY + 2.5 ||
          bb.min.z < env.backZ - 2.5 || bb.max.z > env.frontZ + 2.5) {
        warnings.push(`Soporte "${m.name}" sobresale del límite exterior de la envolvente.`);
      }

      // Un retenedor anclado al anillo puede caer dentro de una pared si la carcasa es pequeña: se avisa.
      let buried = false;
      if (m.relativeTo && typeof unioned.volumeMm3 === 'function') {
        buried = unioned.volumeMm3() - targetCSG.volumeMm3() < 0.25 * combinedSolid.volumeMm3();
        if (buried) warnings.push(`"${m.name}" queda casi oculto dentro de la pared de la carcasa y no sujeta. Amplía la carcasa o ajusta su posición.`);
      }
      partsMap[m.target] = unioned;

      if (local.pinCSG) {
        const worldPin = applyTransformToCSG(CSG, THREE, local.pinCSG, tr.matrix);
        const pinGeom = worldPin.toGeometry();
        pinParts.push({
          id: `pin_${m.id}`,
          name: `Pasador (${m.name})`,
          purpose: 'Pasador extraíble FDM independiente',
          geometry: pinGeom,
          color: '#F59E0B',
          opacity: 1.0,
          explodeDir: tr.normal.clone().multiplyScalar(22)
        });
      }

      reports.push({
        id: m.id,
        name: m.name,
        type: m.type,
        target: m.target,
        surface: m.surface,
        positionMode: m.positionMode,
        anchorMode: ancMode,
        anchorSurface: anchorSpec ? anchorSpec.surface : m.surface,
        separationMm: anchorSpec ? Number(anchorSpec.separationMm.toFixed(2)) : 0,
        contactVolMm3: Number(contactVolMm3.toFixed(2)),
        warnings,
        buried,
        hasIndependentPin: Boolean(local.pinCSG),
        trajectory: local.trajectory
      });
    }

    return { pinParts, reports };
  }

  function createAnchorPreviewMesh(THREE, mount, env, state) {
    if (mount.anchor?.mode !== 'extended') return null;
    const spec = computeAnchorSpec(THREE, mount, env, state);
    const len = Math.max(0.5, spec.separationMm);
    const w = clamp(Number(mount.anchor?.widthMm ?? 8.0), 2.0, 30.0);
    const t = clamp(Number(mount.anchor?.thicknessMm ?? 2.5), 0.8, 12.0);
    const g = new THREE.BoxGeometry(w, t, len);
    const mat = new THREE.MeshBasicMaterial({ color: 0xF59E0B, wireframe: true, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(g, mat);
    const mid = spec.mountPos.clone().add(spec.wallPt).multiplyScalar(0.5);
    const zAxis = spec.dir.clone().normalize();
    const refUp = Math.abs(zAxis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const xAxis = new THREE.Vector3().crossVectors(refUp, zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(mid);
    mesh.applyMatrix4(m);
    return mesh;
  }

  function createMountPreviewMesh(THREE, mount, env, state) {
    const tr = getMountWorldTransform(THREE, mount, env, state);
    let g;
    if (mount.type === 'curved_retainer') {
      const rMid = (mount.diameter || 45) / 2 + (mount.radialClearance ?? 0.4) + (mount.supportThickness ?? 2.0) / 2;
      const arc = THREE.MathUtils.degToRad(mount.coverageDeg || 45);
      g = new THREE.TorusGeometry(rMid, (mount.supportThickness ?? 2.0) / 2, 8, 16, arc);
      g.rotateZ(-arc / 2);
      g.translate(0, 0, (mount.height || 3.2) / 2);
    } else {
      const w = mount.type === 'u_guide' ? ((mount.pcbThickness || 1.6) + (mount.pcbClearance ?? 0.35) * 2 + (mount.supportThickness ?? 2.0) * 2) :
                mount.type === 'flat_pin' ? ((mount.pinWidth || 5.5) + (mount.supportThickness ?? 2.0) * 2) : (mount.length || 8);
      const h = mount.type === 'curved_retainer' ? (mount.diameter || 45) : (mount.length || 12);
      const d = (mount.height || mount.pinThickness || 4.0) + 0.5;
      g = new THREE.BoxGeometry(w, h, d);
      g.translate(0, 0, d / 2);
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0x00C8E0, wireframe: true, transparent: true, opacity: 0.9 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.applyMatrix4(tr.matrix);
    return mesh;
  }

  root.ScrewlessMounts = {
    defaultMountParams,
    quycaLedRetainers,
    ensureScrewlessState,
    createDefaultScrewlessKit,
    getSurfaceBasis,
    syncFreeTransformFromSurface,
    getMountWorldTransform,
    computeAnchorSpec,
    buildLocalMountCSG,
    buildProlongationCSG,
    applyScrewlessMountsToParts,
    createMountPreviewMesh,
    createAnchorPreviewMesh
  };
})(typeof window !== 'undefined' ? window : globalThis);
