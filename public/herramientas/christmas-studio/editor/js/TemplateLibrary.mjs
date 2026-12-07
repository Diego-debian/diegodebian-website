import * as THREE from '../vendor/three/build/three.module.js';

const TemplateLibrary = (() => {

    // Helpers de primitivas vectoriales 2D
    function createCircleShape(cx, cy, r, segs = 32) {
      const s = new THREE.Shape();
      s.absarc(cx, cy, r, 0, Math.PI * 2, false);
      return s;
    }

    function createEllipseShape(cx, cy, rx, ry, rot = 0) {
      const s = new THREE.Shape();
      s.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, rot);
      return s;
    }

    function createRoundedRectShape(cx, cy, w, h, r) {
      const x = cx - w / 2;
      const y = cy - h / 2;
      const rr = Math.min(r, w / 2, h / 2);
      const s = new THREE.Shape();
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

    // Rectángulo redondeado rotado (útil para franjas de bastón, hojas, etc.)
    function createRotatedRectShape(cx, cy, w, h, angleRad) {
      const hw = w / 2;
      const hh = h / 2;
      const cos = Math.cos(angleRad);
      const sin = Math.sin(angleRad);
      const corners = [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh]
      ].map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
      return createPolygonShape(corners);
    }

    function createStarShape(cx, cy, outerR, innerR, points = 5, rotOffset = Math.PI / 2) {
      const s = new THREE.Shape();
      const total = points * 2;
      for (let i = 0; i < total; i++) {
        const angle = rotOffset + (i * Math.PI) / points;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      return s;
    }

    function createPolygonShape(pts) {
      const s = new THREE.Shape();
      pts.forEach((p, idx) => {
        if (idx === 0) s.moveTo(p[0], p[1]);
        else s.lineTo(p[0], p[1]);
      });
      s.closePath();
      return s;
    }

    // Polígono con esquinas suavizadas (fillet cuadrático) para piezas comerciales sin puntas frágiles
    function createSmoothPolygonShape(pts, cornerFactor = 0.18) {
      const s = new THREE.Shape();
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n];
        const curr = pts[i];
        const next = pts[(i + 1) % n];
        const v1x = prev[0] - curr[0];
        const v1y = prev[1] - curr[1];
        const v2x = next[0] - curr[0];
        const v2y = next[1] - curr[1];
        const p1x = curr[0] + v1x * cornerFactor;
        const p1y = curr[1] + v1y * cornerFactor;
        const p2x = curr[0] + v2x * cornerFactor;
        const p2y = curr[1] + v2y * cornerFactor;
        if (i === 0) s.moveTo(p1x, p1y);
        else s.lineTo(p1x, p1y);
        s.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
      }
      s.closePath();
      return s;
    }

    function createRingShape(cx, cy, outerR, innerR) {
      const s = createCircleShape(cx, cy, outerR, 44);
      const hole = new THREE.Path();
      hole.absarc(cx, cy, innerR, 0, Math.PI * 2, true);
      s.holes.push(hole);
      return s;
    }

    // Genera un marco en relieve paralelo a cualquier silueta convexa/estrellada centrada
    function createScaledFrameShape(sourceShape, outerScale, innerScale, divisions = 64) {
      const pts = sourceShape.getPoints(divisions);
      if (!pts || pts.length < 3) return createCircleShape(0, 0, 5);
      // Asegurar orientación CCW para el exterior y CW para el hueco
      const ordered = THREE.ShapeUtils.isClockWise(pts) ? pts.slice().reverse() : pts.slice();
      const outer = new THREE.Shape();
      ordered.forEach((p, i) => {
        const x = p.x * outerScale;
        const y = p.y * outerScale;
        if (i === 0) outer.moveTo(x, y);
        else outer.lineTo(x, y);
      });
      outer.closePath();

      const hole = new THREE.Path();
      const reversed = ordered.slice().reverse();
      reversed.forEach((p, i) => {
        const x = p.x * innerScale;
        const y = p.y * innerScale;
        if (i === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      });
      hole.closePath();
      outer.holes.push(hole);
      return outer;
    }

    function createHeartShape(cx, cy, w, h) {
      const s = new THREE.Shape();
      const hw = w * 0.5;
      const hh = h * 0.5;
      // Trazado CCW suave y simétrico
      s.moveTo(cx, cy - hh * 0.94);
      s.bezierCurveTo(cx + hw * 0.96, cy - hh * 0.36, cx + hw * 1.06, cy + hh * 0.54, cx + hw * 0.48, cy + hh * 0.88);
      s.bezierCurveTo(cx + hw * 0.22, cy + hh * 1.02, cx + hw * 0.05, cy + hh * 0.76, cx, cy + hh * 0.56);
      s.bezierCurveTo(cx - hw * 0.05, cy + hh * 0.76, cx - hw * 0.22, cy + hh * 1.02, cx - hw * 0.48, cy + hh * 0.88);
      s.bezierCurveTo(cx - hw * 1.06, cy + hh * 0.54, cx - hw * 0.96, cy - hh * 0.36, cx, cy - hh * 0.94);
      return s;
    }

    // Asegura que un Shape sea CCW para extrusión limpia sin normales invertidas
    function ensureCCW(shape) {
      const pts = shape.getPoints(32);
      if (pts.length >= 3 && THREE.ShapeUtils.isClockWise(pts)) {
        const rev = pts.slice().reverse();
        const ns = new THREE.Shape();
        rev.forEach((p, i) => {
          if (i === 0) ns.moveTo(p.x, p.y);
          else ns.lineTo(p.x, p.y);
        });
        ns.closePath();
        return ns;
      }
      return shape;
    }

    function createPine(cx, baseY, width, height) {
      const points = [
        [cx, baseY + height], [cx + width * .13, baseY + height * .64],
        [cx + width * .31, baseY + height * .64], [cx + width * .17, baseY + height * .43],
        [cx + width * .38, baseY + height * .43], [cx + width * .21, baseY + height * .21],
        [cx + width * .48, baseY + height * .21], [cx + width * .31, baseY + height * .07],
        [cx + width * .12, baseY], [cx - width * .12, baseY],
        [cx - width * .31, baseY + height * .07], [cx - width * .48, baseY + height * .21],
        [cx - width * .21, baseY + height * .21], [cx - width * .38, baseY + height * .43],
        [cx - width * .17, baseY + height * .43], [cx - width * .31, baseY + height * .64],
        [cx - width * .13, baseY + height * .64]
      ];
      return ensureCCW(createSmoothPolygonShape(points, .055));
    }

    function createArtFrame(w, h) {
      const s = w / 80, cy = -2 * s;
      const frame = createRingShape(0, cy, 37.8 * s, 30.6 * s);
      const hanger = createCircleShape(0, 40.7 * s, 7.1 * s);
      const neck = createRoundedRectShape(0, 36.2 * s, 7.4 * s, 9.2 * s, 2 * s);
      return { s, frame, hanger, neck, cy };
    }

    function createForestBand(w, h, params = {}) {
      const { s, frame, hanger, neck } = createArtFrame(w, h);
      const supportBand = createRoundedRectShape(0, 0, 67 * s, 22 * s, 3 * s);
      const colorBand = createRoundedRectShape(0, 0, 64 * s, 20 * s, 2.4 * s);
      const upperTrees = [
        createPine(0, 8.7 * s, 20 * s, 21 * s),
        createPine(-20 * s, 8.7 * s, 15 * s, 15 * s),
        createPine(20 * s, 8.7 * s, 15 * s, 15 * s)
      ];
      const lowerTrees = [
        createPine(-12 * s, -31 * s, 12 * s, 20 * s),
        createPine(12 * s, -31 * s, 12 * s, 20 * s)
      ];
      const coloredTrees = [
        createPine(0, 9.4 * s, 18 * s, 19 * s),
        createPine(-20 * s, 9.4 * s, 13 * s, 13 * s),
        createPine(20 * s, 9.4 * s, 13 * s, 13 * s),
        createPine(-12 * s, -30.5 * s, 10 * s, 18.2 * s),
        createPine(12 * s, -30.5 * s, 10 * s, 18.2 * s)
      ];
      const accent = [-1,1].map(side=>createCircleShape(side*35*s,0,1.2*s));
      const crownStar = [createStarShape(0,32.5*s,2.2*s,1.05*s,5)];
      const forest = [...upperTrees, ...lowerTrees];
      const baseRail = [...(params.holePosition==='top'?[hanger,neck]:[]), supportBand, ...forest];
      return {
        base: frame, baseRail, deco1: [colorBand, ...coloredTrees], deco2: [...accent,...crownStar],
        centralBand: colorBand, customComposition: true,
        defaultTextOffset: { x: 0, y: 0 },
        defaultHoleNorm: { x: 0, y: 40.7 * s / h },
        safeHolePositions: {
          top: [0, 40.7 * s], upperLeft: [-22.5 * s, 24.5 * s], upperRight: [22.5 * s, 24.5 * s]
        }
      };
    }

    function createWinterCrown(w, h, params = {}) {
      const { s, frame, hanger, neck } = createArtFrame(w, h);
      const supportBand = createRoundedRectShape(0, 0, 67 * s, 22 * s, 3 * s);
      const colorBand = createRoundedRectShape(0, 0, 64 * s, 20 * s, 2.4 * s);
      const top = [[-31,11],[-27,17],[-20,23],[-11,28],[0,30],[11,28],[20,23],[27,17],[31,11]];
      const bottom = [[-31,-11],[-27,-17],[-20,-23],[-11,-28],[0,-30],[11,-28],[20,-23],[27,-17],[31,-11]];
      const foliage = [], structuralFoliage = [];
      for (const branch of [top, bottom]) {
        for (let i=0;i<branch.length-1;i++) {
          const [x1,y1]=branch[i], [x2,y2]=branch[i+1];
          const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)*s,angle=Math.atan2(dy,dx);
          const cx=(x1+x2)*s/2,cy=(y1+y2)*s/2;
          structuralFoliage.push(createRotatedRectShape(cx,cy,len+1.5*s,3*s,angle));
          foliage.push(createRotatedRectShape(cx,cy,len+.45*s,1.5*s,angle));
        }
        for (let i=1;i<branch.length-1;i++) {
          const [x,y]=branch[i], before=branch[i-1], after=branch[i+1];
          const angle=Math.atan2(after[1]-before[1],after[0]-before[0]);
          const side=i%2?1:-1, offset=2.05*s;
          const lx=x*s-Math.sin(angle)*side*offset, ly=y*s+Math.cos(angle)*side*offset;
          structuralFoliage.push(createEllipseShape(lx,ly,3.8*s,1.95*s,angle+side*.38));
          foliage.push(createEllipseShape(lx,ly,2.9*s,1.15*s,angle+side*.38));
        }
      }
      const accent = [-1,1].map(side=>createCircleShape(side*35*s,0,1.2*s));
      const baseRail=[...(params.holePosition==='top'?[hanger,neck]:[]),supportBand,...structuralFoliage];
      return {
        base: frame, baseRail, deco1: [colorBand,...foliage], deco2: accent,
        centralBand: colorBand, customComposition: true,
        defaultTextOffset: { x: 0, y: 0 },
        defaultHoleNorm: { x: 0, y: 40.7 * s / h },
        safeHolePositions: {
          top: [0, 40.7 * s], upperLeft: [-34.5 * s, 0], upperRight: [34.5 * s, 0]
        }
      };
    }

    // Biblioteca de 16 plantillas originales comercialmente refinadas
    const TEMPLATES = [
      // --- NAVIDAD CLÁSICA (10) ---
      {
        id: 'tree',
        name: 'Árbol de Navidad',
        category: 'clasica',
        defaultAspect: 0.82,
        defaultTextOffset: { x: 0, y: -0.14 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // Base: árbol elegante con ramas suaves, estrella/copa superior sólida y tronco
          const base = ensureCCW(createSmoothPolygonShape([
            [0, h * 0.50],
            [w * 0.14, h * 0.35],
            [w * 0.26, h * 0.17],
            [w * 0.14, h * 0.17],
            [w * 0.39, -h * 0.08],
            [w * 0.24, -h * 0.08],
            [w * 0.50, -h * 0.34],
            [w * 0.15, -h * 0.34],
            [w * 0.15, -h * 0.50],
            [-w * 0.15, -h * 0.50],
            [-w * 0.15, -h * 0.34],
            [-w * 0.50, -h * 0.34],
            [-w * 0.24, -h * 0.08],
            [-w * 0.39, -h * 0.08],
            [-w * 0.14, h * 0.17],
            [-w * 0.26, h * 0.17],
            [-w * 0.14, h * 0.35]
          ], 0.14));

          // Deco 1: esferas navideñas distribuidas simétricamente y base del tronco
          const rBall = Math.min(w, h) * 0.044;
          const deco1 = [
            createCircleShape(-w * 0.15, h * 0.08, rBall),
            createCircleShape(w * 0.15, h * 0.08, rBall),
            createCircleShape(-w * 0.28, -h * 0.25, rBall * 1.1),
            createCircleShape(w * 0.28, -h * 0.25, rBall * 1.1),
            createRoundedRectShape(0, -h * 0.42, w * 0.22, h * 0.10, 2)
          ];
          // Deco 2: estrella bajo el ojal y guirnalda superior
          const deco2 = [
            createStarShape(0, h * 0.26, Math.min(w, h) * 0.085, Math.min(w, h) * 0.038, 5),
            createCircleShape(-w * 0.22, -h * 0.02, rBall * 0.72),
            createCircleShape(w * 0.22, -h * 0.02, rBall * 0.72)
          ];
          return { base, deco1, deco2 };
        }
      },
      {
        id: 'santa',
        name: 'Papá Noel',
        category: 'clasica',
        defaultAspect: 0.84,
        defaultTextOffset: { x: 0, y: -0.22 },
        defaultHoleNorm: { x: 0, y: 0.41 },
        buildShapes(w, h) {
          // Base: silueta comercial de Papá Noel con gorro curvado, pompón lateral y barba festoneada
          const base = new THREE.Shape();
          base.moveTo(0, h * 0.50);
          base.bezierCurveTo(w * 0.24, h * 0.49, w * 0.40, h * 0.34, w * 0.44, h * 0.18);
          base.quadraticCurveTo(w * 0.48, h * 0.12, w * 0.43, h * 0.05);
          base.bezierCurveTo(w * 0.49, -h * 0.08, w * 0.46, -h * 0.28, w * 0.32, -h * 0.40);
          base.quadraticCurveTo(w * 0.18, -h * 0.50, 0, -h * 0.50);
          base.quadraticCurveTo(-w * 0.18, -h * 0.50, -w * 0.32, -h * 0.40);
          base.bezierCurveTo(-w * 0.46, -h * 0.28, -w * 0.49, -h * 0.08, -w * 0.43, h * 0.05);
          base.quadraticCurveTo(-w * 0.48, h * 0.12, -w * 0.44, h * 0.18);
          base.bezierCurveTo(-w * 0.40, h * 0.34, -w * 0.24, h * 0.49, 0, h * 0.50);

          // Deco 1: gorro triangular suave y nariz redonda
          const hat = createSmoothPolygonShape([
            [0, h * 0.40],
            [w * 0.34, h * 0.16],
            [-w * 0.34, h * 0.16]
          ], 0.15);
          const deco1 = [
            hat,
            createCircleShape(0, h * 0.01, Math.min(w, h) * 0.048)
          ];
          // Deco 2: borde de piel del gorro, ojitos y bigote elegante
          const deco2 = [
            createRoundedRectShape(0, h * 0.14, w * 0.76, h * 0.09, h * 0.045),
            createEllipseShape(-w * 0.14, -h * 0.05, w * 0.14, h * 0.042, 0.18),
            createEllipseShape(w * 0.14, -h * 0.05, w * 0.14, h * 0.042, -0.18),
            createCircleShape(-w * 0.12, h * 0.06, Math.min(w, h) * 0.024),
            createCircleShape(w * 0.12, h * 0.06, Math.min(w, h) * 0.024)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'reindeer',
        name: 'Reno',
        category: 'clasica',
        defaultAspect: 0.90,
        defaultTextOffset: { x: 0, y: -0.20 },
        defaultHoleNorm: { x: 0, y: 0.32 },
        buildShapes(w, h) {
          // Base: reno simpático con astas redondeadas resistentes y orejas definidas
          const base = ensureCCW(createSmoothPolygonShape([
            [0, h * 0.40],
            [w * 0.12, h * 0.38],
            [w * 0.22, h * 0.50],
            [w * 0.33, h * 0.47],
            [w * 0.27, h * 0.32],
            [w * 0.44, h * 0.36],
            [w * 0.48, h * 0.24],
            [w * 0.31, h * 0.17],
            [w * 0.46, h * 0.10],
            [w * 0.45, -h * 0.02],
            [w * 0.34, -h * 0.06],
            [w * 0.40, -h * 0.28],
            [w * 0.26, -h * 0.48],
            [0, -h * 0.50],
            [-w * 0.26, -h * 0.48],
            [-w * 0.40, -h * 0.28],
            [-w * 0.34, -h * 0.06],
            [-w * 0.45, -h * 0.02],
            [-w * 0.46, h * 0.10],
            [-w * 0.31, h * 0.17],
            [-w * 0.48, h * 0.24],
            [-w * 0.44, h * 0.36],
            [-w * 0.27, h * 0.32],
            [-w * 0.33, h * 0.47],
            [-w * 0.22, h * 0.50],
            [-w * 0.12, h * 0.38]
          ], 0.22));

          // Deco 1: nariz brillante prominente y bufanda navideña
          const deco1 = [
            createEllipseShape(0, h * 0.01, Math.min(w, h) * 0.08, Math.min(w, h) * 0.065),
            createRoundedRectShape(0, -h * 0.40, w * 0.46, h * 0.075, h * 0.035)
          ];
          // Deco 2: ojitos y detalles de orejas
          const deco2 = [
            createCircleShape(-w * 0.14, h * 0.14, Math.min(w, h) * 0.032),
            createCircleShape(w * 0.14, h * 0.14, Math.min(w, h) * 0.032),
            createEllipseShape(-w * 0.34, h * 0.04, w * 0.06, h * 0.026, 0.25),
            createEllipseShape(w * 0.34, h * 0.04, w * 0.06, h * 0.026, -0.25)
          ];
          return { base, deco1, deco2 };
        }
      },
      {
        id: 'snowman',
        name: 'Muñeco de nieve',
        category: 'clasica',
        defaultAspect: 0.78,
        defaultTextOffset: { x: 0, y: -0.21 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // Base: sombrero de copa + cabeza redonda + cuerpo amplio en "8"
          const base = new THREE.Shape();
          base.moveTo(-w * 0.22, h * 0.50);
          base.lineTo(w * 0.22, h * 0.50);
          base.lineTo(w * 0.24, h * 0.32);
          base.lineTo(w * 0.36, h * 0.32);
          base.quadraticCurveTo(w * 0.38, h * 0.28, w * 0.36, h * 0.24);
          base.lineTo(w * 0.24, h * 0.24);
          base.bezierCurveTo(w * 0.35, h * 0.16, w * 0.34, h * 0.05, w * 0.24, 0);
          base.bezierCurveTo(w * 0.52, -h * 0.08, w * 0.52, -h * 0.36, w * 0.30, -h * 0.46);
          base.quadraticCurveTo(w * 0.16, -h * 0.50, 0, -h * 0.50);
          base.quadraticCurveTo(-w * 0.16, -h * 0.50, -w * 0.30, -h * 0.46);
          base.bezierCurveTo(-w * 0.52, -h * 0.36, -w * 0.52, -h * 0.08, -w * 0.24, 0);
          base.bezierCurveTo(-w * 0.34, h * 0.05, -w * 0.35, h * 0.16, -w * 0.24, h * 0.24);
          base.lineTo(-w * 0.36, h * 0.24);
          base.quadraticCurveTo(-w * 0.38, h * 0.28, -w * 0.36, h * 0.32);
          base.lineTo(-w * 0.24, h * 0.32);
          base.closePath();

          // Deco 1: bufanda con caída lateral y cinta del sombrero
          const deco1 = [
            createRoundedRectShape(0, h * 0.01, w * 0.54, h * 0.08, h * 0.035),
            createRoundedRectShape(w * 0.18, -h * 0.06, w * 0.13, h * 0.12, h * 0.03),
            createRoundedRectShape(0, h * 0.30, w * 0.44, h * 0.055, 2)
          ];
          // Deco 2: nariz zanahoria, ojitos y botones inferiores
          const nose = createSmoothPolygonShape([
            [0, h * 0.15],
            [w * 0.17, h * 0.12],
            [0, h * 0.09]
          ], 0.18);
          const deco2 = [
            nose,
            createCircleShape(-w * 0.10, h * 0.19, Math.min(w, h) * 0.026),
            createCircleShape(w * 0.10, h * 0.19, Math.min(w, h) * 0.026),
            createCircleShape(0, -h * 0.39, Math.min(w, h) * 0.032)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'bell',
        name: 'Campana',
        category: 'clasica',
        defaultAspect: 0.88,
        defaultTextOffset: { x: 0, y: -0.06 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // Base: campana clásica acampanada con corona superior y badajo redondeado
          const base = new THREE.Shape();
          base.moveTo(0, h * 0.50);
          base.bezierCurveTo(w * 0.16, h * 0.50, w * 0.18, h * 0.40, w * 0.16, h * 0.34);
          base.bezierCurveTo(w * 0.38, h * 0.28, w * 0.38, -h * 0.10, w * 0.50, -h * 0.28);
          base.quadraticCurveTo(w * 0.50, -h * 0.36, w * 0.38, -h * 0.36);
          base.lineTo(w * 0.16, -h * 0.36);
          base.bezierCurveTo(w * 0.15, -h * 0.50, -w * 0.15, -h * 0.50, -w * 0.16, -h * 0.36);
          base.lineTo(-w * 0.38, -h * 0.36);
          base.quadraticCurveTo(-w * 0.50, -h * 0.36, -w * 0.50, -h * 0.28);
          base.bezierCurveTo(-w * 0.38, -h * 0.10, -w * 0.38, h * 0.28, -w * 0.16, h * 0.34);
          base.bezierCurveTo(-w * 0.18, h * 0.40, -w * 0.16, h * 0.50, 0, h * 0.50);

          // Deco 1: lazo navideño y banda acampanada inferior
          const deco1 = [
            createEllipseShape(-w * 0.15, h * 0.25, w * 0.13, h * 0.06, -0.22),
            createEllipseShape(w * 0.15, h * 0.25, w * 0.13, h * 0.06, 0.22),
            createRoundedRectShape(0, -h * 0.29, w * 0.78, h * 0.065, h * 0.03)
          ];
          // Deco 2: nudo del lazo, hojas y badajo en relieve
          const deco2 = [
            createCircleShape(0, h * 0.25, Math.min(w, h) * 0.052),
            createCircleShape(0, -h * 0.41, Math.min(w, h) * 0.058)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'star',
        name: 'Estrella',
        category: 'clasica',
        defaultAspect: 1.0,
        defaultTextOffset: { x: 0, y: 0.005 },
        defaultHoleNorm: { x: 0, y: 0.36 },
        buildShapes(w, h) {
          const rOuter = Math.min(w, h) * 0.50;
          const rInner = rOuter * 0.52;
          // Estrella con puntas suavizadas para tacto comercial agradable
          const starPts = [];
          for (let i = 0; i < 10; i++) {
            const ang = Math.PI / 2 + (i * Math.PI) / 5;
            const rr = i % 2 === 0 ? rOuter : rInner;
            starPts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
          }
          const base = ensureCCW(createSmoothPolygonShape(starPts, 0.18));

          // Deco 1: marco estrellado paralelo en relieve (sigue exactamente la silueta)
          const deco1 = [
            createScaledFrameShape(base, 0.88, 0.80, 60)
          ];
          // Deco 2: destellos sutiles en las 4 puntas inferiores/laterales
          const deco2 = [];
          for (let i = 1; i < 5; i++) {
            const ang = Math.PI / 2 + (i * 2 * Math.PI) / 5;
            deco2.push(createCircleShape(Math.cos(ang) * rOuter * 0.62, Math.sin(ang) * rOuter * 0.62, rOuter * 0.042));
          }
          return { base, deco1, deco2 };
        }
      },
      {
        id: 'candycane',
        name: 'Bastón de caramelo',
        category: 'clasica',
        defaultAspect: 0.80,
        defaultTextOffset: { x: -0.06, y: -0.15 },
        defaultHoleNorm: { x: 0.0, y: 0.39 },
        buildShapes(w, h) {
          // Silueta real en forma de "J" de bastón de caramelo + cartela horizontal integrada para el nombre
          const rOut = w * 0.44;
          const rIn = w * 0.16;
          const hookCy = h * 0.17;
          const hookTipY = h * 0.06;
          const plateTop = -h * 0.02;
          const plateBot = -h * 0.29;
          const stemBot = -h * 0.43;
          const stemCx = (rIn + rOut) / 2;
          const stemR = (rOut - rIn) / 2;
          const hookTipCx = -(rIn + rOut) / 2;

          // Trazado CCW continuo sin auto-intersecciones
          const base = new THREE.Shape();
          // Inicio: base derecha del vástago
          base.moveTo(rOut, stemBot);
          // Subir por lado derecho del bastón hasta el arco superior
          base.lineTo(rOut, hookCy);
          // Arco exterior del bastón (0 -> PI, CCW)
          base.absarc(0, hookCy, rOut, 0, Math.PI, false);
          // Bajar por el lado exterior del gancho izquierdo
          base.lineTo(-rOut, hookTipY);
          // Punta semicircular redondeada del gancho (PI -> 2*PI, CCW)
          base.absarc(hookTipCx, hookTipY, stemR, Math.PI, Math.PI * 2, false);
          // Subir al arco interior del gancho
          base.lineTo(-rIn, hookCy);
          // Arco interior del bastón (PI -> 0, CW)
          base.absarc(0, hookCy, rIn, Math.PI, 0, true);
          // Bajar hasta la cartela/banderola horizontal para el nombre
          base.lineTo(rIn, plateTop);
          base.lineTo(-w * 0.42, plateTop);
          base.quadraticCurveTo(-w * 0.48, plateTop, -w * 0.48, plateTop - h * 0.04);
          base.lineTo(-w * 0.48, plateBot + h * 0.04);
          base.quadraticCurveTo(-w * 0.48, plateBot, -w * 0.42, plateBot);
          base.lineTo(rIn, plateBot);
          // Bajar por el vástago interior hasta la punta inferior
          base.lineTo(rIn, stemBot);
          // Semicírculo inferior del vástago (PI -> 2*PI, CCW)
          base.absarc(stemCx, stemBot, stemR, Math.PI, Math.PI * 2, false);
          base.closePath();

          // Deco 1: franjas diagonales clásicas sobre el bastón y marco superior/inferior en la cartela
          const stripeW = (rOut - rIn) * 0.78;
          const stripeH = h * 0.048;
          const deco1 = [
            createRotatedRectShape(-w * 0.30, hookCy + rOut * 0.10, stripeW, stripeH, -0.55),
            createRotatedRectShape(-w * 0.16, hookCy + rOut * 0.56, stripeW, stripeH, -0.95),
            createRotatedRectShape(w * 0.18, hookCy + rOut * 0.52, stripeW, stripeH, 0.85),
            createRotatedRectShape(stemCx, h * 0.12, stripeW, stripeH, 0.48),
            createRotatedRectShape(stemCx, -h * 0.36, stripeW, stripeH, 0.48),
            createRoundedRectShape(-w * 0.08, plateTop - h * 0.025, w * 0.74, h * 0.028, 1.2),
            createRoundedRectShape(-w * 0.08, plateBot + h * 0.025, w * 0.74, h * 0.028, 1.2)
          ];

          // Deco 2: lazo navideño en la esquina superior derecha de la cartela
          const deco2 = [
            createEllipseShape(stemCx - w * 0.08, plateTop + h * 0.02, w * 0.09, h * 0.04, -0.3),
            createEllipseShape(stemCx + w * 0.08, plateTop + h * 0.02, w * 0.09, h * 0.04, 0.3),
            createCircleShape(stemCx, plateTop + h * 0.02, Math.min(w, h) * 0.036)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'gingerbread',
        name: 'Galleta de jengibre',
        category: 'clasica',
        defaultAspect: 0.86,
        defaultTextOffset: { x: 0, y: -0.05 },
        defaultHoleNorm: { x: 0, y: 0.40 },
        buildShapes(w, h) {
          // Base: silueta orgánica y amigable de galleta de jengibre horneada
          const base = new THREE.Shape();
          base.moveTo(0, h * 0.50);
          base.bezierCurveTo(w * 0.25, h * 0.50, w * 0.26, h * 0.22, w * 0.16, h * 0.16);
          base.lineTo(w * 0.42, h * 0.15);
          base.bezierCurveTo(w * 0.52, h * 0.14, w * 0.52, -h * 0.03, w * 0.41, -h * 0.04);
          base.lineTo(w * 0.24, -h * 0.06);
          base.lineTo(w * 0.36, -h * 0.38);
          base.bezierCurveTo(w * 0.38, -h * 0.50, w * 0.18, -h * 0.52, w * 0.12, -h * 0.42);
          base.lineTo(0, -h * 0.25);
          base.lineTo(-w * 0.12, -h * 0.42);
          base.bezierCurveTo(-w * 0.18, -h * 0.52, -w * 0.38, -h * 0.50, -w * 0.36, -h * 0.38);
          base.lineTo(-w * 0.24, -h * 0.06);
          base.lineTo(-w * 0.41, -h * 0.04);
          base.bezierCurveTo(-w * 0.52, -h * 0.03, -w * 0.52, h * 0.14, -w * 0.42, h * 0.15);
          base.lineTo(-w * 0.16, h * 0.16);
          base.bezierCurveTo(-w * 0.26, h * 0.22, -w * 0.25, h * 0.50, 0, h * 0.50);

          // Deco 1: corbatín y botón inferior
          const deco1 = [
            createEllipseShape(-w * 0.08, h * 0.14, w * 0.072, h * 0.038, -0.2),
            createEllipseShape(w * 0.08, h * 0.14, w * 0.072, h * 0.038, 0.2),
            createCircleShape(0, h * 0.14, Math.min(w, h) * 0.028),
            createCircleShape(0, -h * 0.18, Math.min(w, h) * 0.038)
          ];
          // Deco 2: ojitos, mejillas y bandas de glaseado en muñecas y tobillos
          const deco2 = [
            createCircleShape(-w * 0.075, h * 0.30, Math.min(w, h) * 0.024),
            createCircleShape(w * 0.075, h * 0.30, Math.min(w, h) * 0.024),
            createRoundedRectShape(-w * 0.38, h * 0.055, w * 0.048, h * 0.13, 2),
            createRoundedRectShape(w * 0.38, h * 0.055, w * 0.048, h * 0.13, 2),
            createRotatedRectShape(-w * 0.24, -h * 0.38, w * 0.14, h * 0.042, 0.38),
            createRotatedRectShape(w * 0.24, -h * 0.38, w * 0.14, h * 0.042, -0.38)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'snowflake',
        name: 'Copo de nieve',
        category: 'clasica',
        defaultAspect: 1.0,
        defaultTextOffset: { x: 0, y: 0.0 },
        defaultHoleNorm: { x: 0, y: 0.34 },
        buildShapes(w, h) {
          // Base: copo de nieve de 6 brazos cristalinos simétricos unidos a un medallón central limpio
          const r = Math.min(w, h) * 0.50;
          const pts = [];
          const arms = 6;
          const rCore = r * 0.62;
          const rTip = r * 1.0;

          for (let i = 0; i < arms; i++) {
            const a = Math.PI / 2 + (i * Math.PI * 2) / arms;
            const addPolar = (angOffset, rad) => {
              pts.push([Math.cos(a + angOffset) * rad, Math.sin(a + angOffset) * rad]);
            };
            // Perfil de cada brazo cristalino con ramificaciones laterales en V
            addPolar(-0.34, rCore);
            addPolar(-0.18, rCore * 1.03);
            addPolar(-0.14, r * 0.74);
            addPolar(-0.27, r * 0.80);
            addPolar(-0.22, r * 0.88);
            addPolar(-0.10, r * 0.82);
            addPolar(-0.09, r * 0.94);
            addPolar(0.0, rTip);
            addPolar(0.09, r * 0.94);
            addPolar(0.10, r * 0.82);
            addPolar(0.22, r * 0.88);
            addPolar(0.27, r * 0.80);
            addPolar(0.14, r * 0.74);
            addPolar(0.18, rCore * 1.03);
            addPolar(0.34, rCore);
          }
          const base = ensureCCW(createSmoothPolygonShape(pts, 0.14));

          // Deco 1: anillo fino concéntrico en el medallón central (hueco real para el texto)
          const deco1 = [
            createRingShape(0, 0, r * 0.56, r * 0.50)
          ];
          // Deco 2: nervaduras/cristales en las 5 puntas libres y 1 pequeña abajo del agujero
          const deco2 = [];
          for (let i = 1; i < 6; i++) {
            const a = Math.PI / 2 + (i * Math.PI * 2) / 6;
            deco2.push(createRotatedRectShape(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76, r * 0.18, r * 0.05, a));
          }
          return { base, deco1, deco2 };
        }
      },
      {
        id: 'bauble',
        name: 'Esfera navideña plana',
        category: 'clasica',
        defaultAspect: 0.86,
        defaultTextOffset: { x: 0, y: -0.06 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // CORRECCIÓN CRÍTICA: esfera 100% cerrada (arco de ~318° CCW unido al casquillo superior)
          const r = Math.min(w * 0.50, h * 0.42);
          const cy = -h * 0.08;
          const capW = r * 0.36;
          const capTop = cy + r + h * 0.16;
          const aRight = Math.acos(capW / r);       // ~69°
          const aLeft = Math.PI - aRight;           // ~111°

          const base = new THREE.Shape();
          // Empezar en la esquina superior derecha del casquillo, curvar hacia la izquierda (CCW)
          base.moveTo(capW, capTop - h * 0.03);
          base.quadraticCurveTo(capW, capTop, capW * 0.65, capTop);
          base.lineTo(-capW * 0.65, capTop);
          base.quadraticCurveTo(-capW, capTop, -capW, capTop - h * 0.03);
          // Bajar a la intersección izquierda del círculo y recorrer el arco principal CCW (111° -> 429°)
          base.lineTo(-capW, cy + r * Math.sin(aLeft));
          base.absarc(0, cy, r, aLeft, Math.PI * 2 + aRight, false);
          // Subir cerrando el lado derecho del casquillo
          base.closePath();

          // Deco 1: anillo fino concéntrico de marco y cuello del casquillo
          const deco1 = [
            createRingShape(0, cy, r * 0.90, r * 0.83),
            createRoundedRectShape(0, cy + r * 0.99, capW * 1.95, h * 0.065, 2)
          ];
          // Deco 2: estrella superior e inferior + pequeños puntos festivos
          const deco2 = [
            createStarShape(0, cy + r * 0.57, r * 0.13, r * 0.055, 5),
            createStarShape(0, cy - r * 0.58, r * 0.11, r * 0.048, 5),
            createCircleShape(-r * 0.30, cy - r * 0.55, r * 0.04),
            createCircleShape(r * 0.30, cy - r * 0.55, r * 0.04)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },

      // --- NAVIDAD FAMILIAR (4) ---
      {
        id: 'family_crest',
        name: 'Adorno apellido familiar',
        category: 'familiar',
        defaultAspect: 1.02,
        defaultTextOffset: { x: 0, y: 0.02 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // Base: escudo heráldico navideño elegante con silueta simétrica limpia
          const base = new THREE.Shape();
          base.moveTo(0, h * 0.50);
          base.bezierCurveTo(w * 0.16, h * 0.50, w * 0.32, h * 0.42, w * 0.48, h * 0.32);
          base.bezierCurveTo(w * 0.52, h * 0.02, w * 0.44, -h * 0.28, w * 0.26, -h * 0.40);
          base.quadraticCurveTo(w * 0.12, -h * 0.48, 0, -h * 0.50);
          base.quadraticCurveTo(-w * 0.12, -h * 0.48, -w * 0.26, -h * 0.40);
          base.bezierCurveTo(-w * 0.44, -h * 0.28, -w * 0.52, h * 0.02, -w * 0.48, h * 0.32);
          base.bezierCurveTo(-w * 0.32, h * 0.42, -w * 0.16, h * 0.50, 0, h * 0.50);
          const cleanBase = ensureCCW(base);

          // Deco 1: marco heráldico paralelo en relieve + bayas de acebo
          const deco1 = [
            createScaledFrameShape(cleanBase, 0.89, 0.83, 64),
            createCircleShape(0, -h * 0.32, Math.min(w, h) * 0.036),
            createCircleShape(-w * 0.045, -h * 0.35, Math.min(w, h) * 0.03),
            createCircleShape(w * 0.045, -h * 0.35, Math.min(w, h) * 0.03)
          ];
          // Deco 2: hojas de acebo inclinadas
          const deco2 = [
            createEllipseShape(-w * 0.12, -h * 0.33, w * 0.085, h * 0.034, -0.25),
            createEllipseShape(w * 0.12, -h * 0.33, w * 0.085, h * 0.034, 0.25)
          ];
          return { base: cleanBase, deco1, deco2 };
        }
      },
      {
        id: 'first_christmas',
        name: 'Adorno Mi primera Navidad',
        category: 'familiar',
        defaultAspect: 0.96,
        defaultTextOffset: { x: 0, y: 0.0 },
        defaultHoleNorm: { x: 0, y: 0.42 },
        buildShapes(w, h) {
          // Base: medallón festoneado suave (estilo galleta/nube clásica)
          const r = Math.min(w, h) * 0.46;
          const base = new THREE.Shape();
          const lobes = 12;
          const steps = 96;
          for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            const rr = r * (1 + 0.07 * Math.cos(lobes * ang));
            const x = Math.cos(ang) * rr;
            const y = Math.sin(ang) * rr;
            if (i === 0) base.moveTo(x, y);
            else base.lineTo(x, y);
          }
          base.closePath();

          // Deco 1: aro fino interior
          const deco1 = [
            createRingShape(0, 0, r * 0.84, r * 0.78)
          ];
          // Deco 2: estrella superior, corazón inferior y destellos
          const deco2 = [
            createStarShape(0, r * 0.54, r * 0.14, r * 0.06, 5),
            createCircleShape(-r * 0.25, r * 0.50, r * 0.038),
            createCircleShape(r * 0.25, r * 0.50, r * 0.038),
            createHeartShape(0, -r * 0.56, r * 0.22, r * 0.20)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'heart',
        name: 'Corazón navideño',
        category: 'familiar',
        defaultAspect: 1.04,
        defaultTextOffset: { x: 0, y: 0.04 },
        defaultHoleNorm: { x: 0, y: 0.24 },
        buildShapes(w, h) {
          const base = ensureCCW(createHeartShape(0, 0, w, h));

          // Deco 1: marco interior de corazón paralelo + bayas navideñas
          const deco1 = [
            createScaledFrameShape(base, 0.88, 0.82, 64),
            createCircleShape(0, -h * 0.28, Math.min(w, h) * 0.038),
            createCircleShape(-w * 0.045, -h * 0.31, Math.min(w, h) * 0.03),
            createCircleShape(w * 0.045, -h * 0.31, Math.min(w, h) * 0.03)
          ];
          // Deco 2: estrellas laterales sutiles en los lóbulos superiores
          const deco2 = [
            createStarShape(-w * 0.24, h * 0.24, Math.min(w, h) * 0.062, Math.min(w, h) * 0.028, 5),
            createStarShape(w * 0.24, h * 0.24, Math.min(w, h) * 0.062, Math.min(w, h) * 0.028, 5)
          ];
          return { base, deco1, deco2 };
        }
      },
      {
        id: 'house',
        name: 'Casa navideña',
        category: 'familiar',
        defaultAspect: 0.96,
        defaultTextOffset: { x: 0, y: -0.07 },
        defaultHoleNorm: { x: 0, y: 0.38 },
        buildShapes(w, h) {
          // Base: cabaña invernal con tejado a dos aguas suavizado y chimenea
          const base = ensureCCW(createSmoothPolygonShape([
            [0, h * 0.50],
            [w * 0.19, h * 0.34],
            [w * 0.19, h * 0.45],
            [w * 0.34, h * 0.45],
            [w * 0.34, h * 0.21],
            [w * 0.50, h * 0.08],
            [w * 0.41, h * 0.05],
            [w * 0.41, -h * 0.50],
            [-w * 0.41, -h * 0.50],
            [-w * 0.41, h * 0.05],
            [-w * 0.50, h * 0.08]
          ], 0.10));

          // Deco 1: aleros nevados del tejado y zócalo inferior
          const roof = createSmoothPolygonShape([
            [0, h * 0.43],
            [w * 0.45, h * 0.09],
            [w * 0.38, h * 0.04],
            [0, h * 0.33],
            [-w * 0.38, h * 0.04],
            [-w * 0.45, h * 0.09]
          ], 0.12);
          const deco1 = [
            roof,
            createRoundedRectShape(0, -h * 0.43, w * 0.74, h * 0.065, 2)
          ];
          // Deco 2: corona navideña en el ático y ventanas laterales
          const deco2 = [
            createRingShape(0, h * 0.17, Math.min(w, h) * 0.078, Math.min(w, h) * 0.044),
            createRoundedRectShape(-w * 0.26, -h * 0.29, w * 0.11, h * 0.11, 2),
            createRoundedRectShape(w * 0.26, -h * 0.29, w * 0.11, h * 0.11, 2)
          ];
          return { base, deco1, deco2 };
        }
      },

      // --- MASCOTAS (2) ---
      {
        id: 'dog_paw',
        name: 'Huella de perro con nombre',
        category: 'mascotas',
        defaultAspect: 1.0,
        defaultTextOffset: { x: 0, y: -0.14 },
        defaultHoleNorm: { x: 0, y: 0.40 },
        buildShapes(w, h) {
          // Base: contorno orgánico real de huella con los 4 dedos lobulados unidos sólidamente a la almohadilla
          const base = new THREE.Shape();
          // Inicio: base central de la almohadilla
          base.moveTo(0, -h * 0.47);
          // Lado derecho de la almohadilla central
          base.bezierCurveTo(w * 0.16, -h * 0.50, w * 0.40, -h * 0.44, w * 0.40, -h * 0.22);
          base.quadraticCurveTo(w * 0.40, -h * 0.10, w * 0.34, -h * 0.04);
          // Dedo exterior derecho
          base.bezierCurveTo(w * 0.52, -h * 0.02, w * 0.54, h * 0.24, w * 0.34, h * 0.28);
          base.quadraticCurveTo(w * 0.26, h * 0.28, w * 0.23, h * 0.24);
          // Dedo interior derecho
          base.bezierCurveTo(w * 0.26, h * 0.44, w * 0.12, h * 0.52, w * 0.03, h * 0.46);
          // Puente superior central (soporta el agujero pasante con seguridad)
          base.quadraticCurveTo(0, h * 0.44, -w * 0.03, h * 0.46);
          // Dedo interior izquierdo
          base.bezierCurveTo(-w * 0.12, h * 0.52, -w * 0.26, h * 0.44, -w * 0.23, h * 0.24);
          base.quadraticCurveTo(-w * 0.26, h * 0.28, -w * 0.34, h * 0.28);
          // Dedo exterior izquierdo
          base.bezierCurveTo(-w * 0.54, h * 0.24, -w * 0.52, -h * 0.02, -w * 0.34, -h * 0.04);
          // Lado izquierdo de la almohadilla central
          base.quadraticCurveTo(-w * 0.40, -h * 0.10, -w * 0.40, -h * 0.22);
          base.bezierCurveTo(-w * 0.40, -h * 0.44, -w * 0.16, -h * 0.50, 0, -h * 0.47);

          // Deco 1: 4 almohadillas ovaladas inclinadas de los dedos en relieve
          const deco1 = [
            createEllipseShape(-w * 0.33, h * 0.11, w * 0.082, h * 0.105, 0.30),
            createEllipseShape(-w * 0.12, h * 0.31, w * 0.075, h * 0.105, 0.12),
            createEllipseShape(w * 0.12, h * 0.31, w * 0.075, h * 0.105, -0.12),
            createEllipseShape(w * 0.33, h * 0.11, w * 0.082, h * 0.105, -0.30)
          ];
          // Deco 2: pequeño corazón inferior
          const deco2 = [
            createHeartShape(0, -h * 0.35, Math.min(w, h) * 0.15, Math.min(w, h) * 0.13)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'cat_silhouette',
        name: 'Silueta de gato con nombre',
        category: 'mascotas',
        defaultAspect: 0.90,
        defaultTextOffset: { x: 0, y: -0.18 },
        defaultHoleNorm: { x: 0, y: 0.34 },
        buildShapes(w, h) {
          // Base: gato sentado estilizado con cabeza redonda, orejas suaves y cola integrada en la base
          const base = new THREE.Shape();
          base.moveTo(-w * 0.26, h * 0.50);
          base.lineTo(-w * 0.10, h * 0.36);
          base.quadraticCurveTo(0, h * 0.38, w * 0.10, h * 0.36);
          base.lineTo(w * 0.26, h * 0.50);
          base.quadraticCurveTo(w * 0.31, h * 0.34, w * 0.28, h * 0.22);
          base.bezierCurveTo(w * 0.35, h * 0.12, w * 0.32, h * 0.02, w * 0.22, -h * 0.03);
          base.bezierCurveTo(w * 0.44, -h * 0.10, w * 0.50, -h * 0.32, w * 0.36, -h * 0.45);
          base.quadraticCurveTo(w * 0.22, -h * 0.50, 0, -h * 0.50);
          base.quadraticCurveTo(-w * 0.28, -h * 0.50, -w * 0.38, -h * 0.36);
          base.bezierCurveTo(-w * 0.44, -h * 0.20, -w * 0.36, -h * 0.06, -w * 0.22, -h * 0.03);
          base.bezierCurveTo(-w * 0.32, h * 0.02, -w * 0.35, h * 0.12, -w * 0.28, h * 0.22);
          base.quadraticCurveTo(-w * 0.31, h * 0.34, -w * 0.26, h * 0.50);

          // Deco 1: collar festivo con cascabel
          const deco1 = [
            createRoundedRectShape(0, -h * 0.01, w * 0.44, h * 0.062, h * 0.03),
            createCircleShape(0, -h * 0.068, Math.min(w, h) * 0.044)
          ];
          // Deco 2: interiores de orejas, ojitos y naricita
          const deco2 = [
            createSmoothPolygonShape([
              [-w * 0.22, h * 0.41],
              [-w * 0.14, h * 0.31],
              [-w * 0.24, h * 0.28]
            ], 0.15),
            createSmoothPolygonShape([
              [w * 0.22, h * 0.41],
              [w * 0.14, h * 0.31],
              [w * 0.24, h * 0.28]
            ], 0.15),
            createCircleShape(-w * 0.10, h * 0.16, Math.min(w, h) * 0.026),
            createCircleShape(w * 0.10, h * 0.16, Math.min(w, h) * 0.026),
            createHeartShape(0, h * 0.09, Math.min(w, h) * 0.06, Math.min(w, h) * 0.05)
          ];
          return { base: ensureCCW(base), deco1, deco2 };
        }
      },
      {
        id: 'forest_band',
        name: 'Bosque con banda',
        category: 'coleccion',
        defaultAspect: 0.87,
        defaultTextOffset: { x: 0, y: 0 },
        defaultHoleNorm: { x: 0, y: 0.442 },
        buildShapes: createForestBand
      },
      {
        id: 'winter_crown',
        name: 'Corona de invierno',
        category: 'coleccion',
        defaultAspect: 0.87,
        defaultTextOffset: { x: 0, y: 0 },
        defaultHoleNorm: { x: 0, y: 0.442 },
        buildShapes: createWinterCrown
      }
    ];

    function getAll() {
      return TEMPLATES;
    }

    function getById(id) {
      return TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
    }

    // Convierte un THREE.Shape (incluyendo huecos reales) en path SVG para miniaturas exactas
    function shapeToSvgPath(shape, flipY = true) {
      const sy = flipY ? -1 : 1;
      const contourToD = pts => {
        if (!pts || pts.length === 0) return '';
        let d = `M ${pts[0].x.toFixed(2)} ${(pts[0].y * sy).toFixed(2)}`;
        for (let i = 1; i < pts.length; i++) {
          d += ` L ${pts[i].x.toFixed(2)} ${(pts[i].y * sy).toFixed(2)}`;
        }
        return d + ' Z';
      };

      let d = contourToD(shape.getPoints(32));
      if (shape.holes && shape.holes.length > 0) {
        shape.holes.forEach(h => {
          d += ' ' + contourToD(h.getPoints(24));
        });
      }
      return d;
    }

    function generatePreviewSvg(templateId, colors) {
      const tpl = getById(templateId);
      const w = 64 * tpl.defaultAspect;
      const h = 64;
      const { base, baseRail, deco1, deco2, centralBand } = tpl.buildShapes(w, h);
      const basePath = shapeToSvgPath(base);
      const railPaths = (baseRail || []).map(s => `<path d="${shapeToSvgPath(s)}" fill="${colors.base}" fill-rule="evenodd" />`).join('');
      const deco1Paths = deco1.map(s => `<path d="${shapeToSvgPath(s)}" fill="${colors.deco1}" fill-rule="evenodd" />`).join('');
      const deco2Paths = deco2.map(s => `<path d="${shapeToSvgPath(s)}" fill="${colors.deco2}" fill-rule="evenodd" />`).join('');
      const band = centralBand ? `<text x="0" y="2.3" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="7.3" font-weight="bold" fill="${colors.text}">FAMILIA</text>` : '';
      const viewBox = centralBand ? '-34 -36 68 72' : '-40 -40 80 80';
      return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="w-full h-16 drop-shadow-sm">
          <path d="${basePath}" fill="${colors.base}" fill-rule="evenodd" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" />
          ${railPaths}
          ${deco1Paths}
          ${deco2Paths}
          ${band}
        </svg>
      `;
    }

    return {
      getAll,
      getById,
      generatePreviewSvg,
      createCircleShape,
      createRoundedRectShape
    };
  })();

export { TemplateLibrary };
export default TemplateLibrary;
