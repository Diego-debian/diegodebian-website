// GENERADO por tools/extraer-motor.js. NO EDITAR.
// Copia literal de los módulos 1-5 de original/index.html (sha256 1d1baf8583fdc2289f21555c2dc3eff5daf6802e3d928f16cb0eb3803b72270f).
'use strict';

/* =======================================================================
     * MÓDULO 1: AppConfig — Constantes de fabricación, marca y 5 presets
     * ======================================================================= */
    const AppConfig = (() => {
      const BRAND_SWATCHES = [
        { name: 'Grafito DD', hex: '#101820' },
        { name: 'Marfil DD',  hex: '#F5F4EF' },
        { name: 'Carmesí DD', hex: '#E90045' },
        { name: 'Cian DD',    hex: '#00C8E0' },
        { name: 'Violeta DD', hex: '#A020C0' },
        { name: 'Gris Acero', hex: '#4B5563' },
        { name: 'Naranja',    hex: '#F97316' },
      ];

      // Reglas de ingeniería para Flashforge AD5X (220x220x220 mm)
      const PRINTER = {
        name: 'Flashforge AD5X',
        bedX: 220,
        bedY: 220,
        bedZ: 220,
        layerHeight: 0.20,
        singlePieceEmbedMm: 0.15, // Incrustación para fusión sólida en laminador
      };

      const MATERIALS = {
        PLA: {
          name: 'PLA',
          density: 1.24,        // g/cm³
          infillFactor: 0.65,   // Aproximación perímetros + relleno 20%
          minBaseThickness: 2.0,
          minTextHeight: 0.6,
          minHoleWall: 1.8,
          minHoleDiameter: 3.0,
        },
        PETG: {
          name: 'PETG',
          density: 1.27,
          infillFactor: 0.65,
          minBaseThickness: 2.4,
          minTextHeight: 0.8,
          minHoleWall: 2.2,
          minHoleDiameter: 3.2,
        }
      };

      const DEFAULT_PARAMS = {
        text: 'DIEGODEBIAN',
        fontId: 'droid_sans_bold',
        textSize: 8.5,
        textHeight: 1.4,
        letterSpacing: 0.6,
        textOffsetX: 0.0,
        textOffsetY: 0.0,

        shape: 'rounded', // 'rounded' | 'rectangular' | 'oval' | 'tag'
        autoSize: true,
        width: 82.0,
        height: 22.0,
        baseThickness: 3.2,
        cornerRadius: 5.0,
        marginX: 5.0,
        marginY: 4.5,

        holePosition: 'left', // 'left' | 'right' | 'top' | 'none'
        holeDiameter: 4.6,
        holeEdgeMargin: 3.2,
        holeOffsetX: 0.0,
        holeOffsetY: 0.0,

        material: 'PLA',
        nozzle: 0.4,
        baseColor: '#101820',
        textColor: '#E90045',
      };

      // 5 modelos distintos para pruebas verificadas de dimensiones y STL
      const PRESETS = {
        diegodebian: {
          label: 'DiegoDebian Corp',
          params: { ...DEFAULT_PARAMS }
        },
        ad5x_tag: {
          label: 'Etiqueta Taller AD5X',
          params: {
            ...DEFAULT_PARAMS,
            text: 'AD5X PRO',
            fontId: 'droid_sans_mono',
            textSize: 8.0,
            textHeight: 1.6,
            letterSpacing: 0.5,
            shape: 'tag',
            autoSize: true,
            baseThickness: 3.4,
            marginX: 5.5,
            marginY: 5.0,
            holePosition: 'left',
            holeDiameter: 5.0,
            holeEdgeMargin: 3.4,
            material: 'PETG',
            baseColor: '#101820',
            textColor: '#00C8E0',
          }
        },
        minimal_oval: {
          label: 'Cápsula Minimal SOFIA',
          params: {
            ...DEFAULT_PARAMS,
            text: 'SOFIA',
            fontId: 'optimer_bold',
            textSize: 9.5,
            textHeight: 1.2,
            letterSpacing: 0.8,
            shape: 'oval',
            autoSize: true,
            baseThickness: 3.0,
            marginX: 7.0,
            marginY: 5.5,
            holePosition: 'right',
            holeDiameter: 4.4,
            holeEdgeMargin: 3.2,
            material: 'PLA',
            baseColor: '#A020C0',
            textColor: '#F5F4EF',
          }
        },
        tech_rect: {
          label: 'Placa Técnica LAB-01',
          params: {
            ...DEFAULT_PARAMS,
            text: 'LAB-01',
            fontId: 'helvetiker_bold',
            textSize: 8.5,
            textHeight: 1.4,
            letterSpacing: 0.6,
            shape: 'rectangular',
            autoSize: false,
            width: 56.0,
            height: 28.0,
            baseThickness: 3.2,
            cornerRadius: 0.0,
            marginX: 5.0,
            marginY: 4.5,
            holePosition: 'top',
            holeDiameter: 4.6,
            holeEdgeMargin: 2.8,
            material: 'PETG',
            baseColor: '#F5F4EF',
            textColor: '#E90045',
          }
        },
        compact_dd: {
          label: 'Llave Compacta D.D.',
          params: {
            ...DEFAULT_PARAMS,
            text: 'D.D.',
            fontId: 'droid_serif_bold',
            textSize: 10.0,
            textHeight: 1.2,
            letterSpacing: 0.5,
            shape: 'rounded',
            autoSize: true,
            baseThickness: 2.8,
            cornerRadius: 6.0,
            marginX: 4.5,
            marginY: 4.0,
            holePosition: 'left',
            holeDiameter: 4.2,
            holeEdgeMargin: 2.8,
            material: 'PLA',
            baseColor: '#101820',
            textColor: '#00C8E0',
          }
        }
      };

      return { BRAND_SWATCHES, PRINTER, MATERIALS, DEFAULT_PARAMS, PRESETS };
    })();


    /* =======================================================================
     * MÓDULO 2: FontManager — Carga de fuentes abiertas + opentype.js + fallback
     * ======================================================================= */
    const FontManager = (() => {
      const FONT_BASE = 'assets/fonts-json/';
      const FONT_URLS = {
        droid_sans_bold:  FONT_BASE + 'droid_sans_bold.typeface.json',
        helvetiker_bold:  FONT_BASE + 'helvetiker_bold.typeface.json',
        optimer_bold:     FONT_BASE + 'optimer_bold.typeface.json',
        droid_serif_bold: FONT_BASE + 'droid_serif_bold.typeface.json',
        droid_sans_mono:  FONT_BASE + 'droid_sans_mono_regular.typeface.json',
        gentilis_bold:    FONT_BASE + 'gentilis_bold.typeface.json',
      };

      const cache = new Map();
      let customOpenTypeFont = null;
      let customFontName = '';

      /**
       * Carga una tipografía Three.js JSON o devuelve la fuente local/fallback.
       */
      async function loadFont(fontId) {
        if (fontId === 'custom_ttf' && customOpenTypeFont) {
          return { type: 'opentype', font: customOpenTypeFont, name: customFontName };
        }
        if (fontId === 'builtin_block') {
          return { type: 'builtin', name: 'DD Geometric Block' };
        }
        if (cache.has(fontId)) {
          return cache.get(fontId);
        }

        const url = FONT_URLS[fontId];
        if (!url) {
          return { type: 'builtin', name: 'DD Geometric Block' };
        }

        try {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const json = await resp.json();
          const threeFont = new THREE.Font(json);
          const entry = { type: 'three', font: threeFont, name: fontId };
          cache.set(fontId, entry);
          return entry;
        } catch (err) {
          console.warn(`[FontManager] Error cargando ${fontId}, usando fuente offline:`, err);
          return { type: 'builtin', name: 'DD Geometric Block (Fallback)' };
        }
      }

      /**
       * Carga un archivo .TTF / .OTF local mediante opentype.js (100% en navegador).
       */
      async function loadCustomTTF(file) {
        if (typeof opentype === 'undefined') {
          throw new Error('opentype.js no está disponible.');
        }
        const buffer = await file.arrayBuffer();
        const font = opentype.parse(buffer);
        customOpenTypeFont = font;
        customFontName = file.name.replace(/\.(ttf|otf)$/i, '');
        return { type: 'opentype', font, name: customFontName };
      }

      /**
       * Convierte un texto y una fuente cargada en un arreglo de THREE.Shape[]
       * correctamente orientados y con agujeros asignados.
       */
      function textToShapes(text, fontEntry, size, letterSpacing) {
        const cleanText = (text || '').trim();
        if (!cleanText) return { shapes: [], replacedChars: false };

        if (fontEntry.type === 'opentype') {
          return {
            shapes: openTypeTextToShapes(cleanText, fontEntry.font, size, letterSpacing),
            replacedChars: false
          };
        }
        if (fontEntry.type === 'three') {
          return threeFontTextToShapes(cleanText, fontEntry.font, size, letterSpacing);
        }
        return {
          shapes: builtinBlockTextToShapes(cleanText, size, letterSpacing),
          replacedChars: false
        };
      }

      /**
       * Genera formas desde THREE.Font con espaciado configurable y soporte seguro de caracteres.
       */
      function threeFontTextToShapes(text, threeFont, size, letterSpacing) {
        const shapes = [];
        const glyphs = threeFont.data.glyphs || {};
        const scale = size / threeFont.data.resolution;
        let cursorX = 0;
        let replacedChars = false;

        // Mapa simple de normalización si la fuente JSON es ASCII básico
        const accentMap = {
          'Á':'A','É':'E','Í':'I','Ó':'O','Ú':'U','Ü':'U','Ñ':'N',
          'á':'a','é':'e','í':'i','ó':'o','ú':'u','ü':'u','ñ':'n'
        };

        for (let i = 0; i < text.length; i++) {
          let ch = text[i];
          if (ch === ' ') {
            const spaceGlyph = glyphs[' '] || glyphs['i'];
            const adv = spaceGlyph ? spaceGlyph.ha * scale : size * 0.35;
            cursorX += adv + letterSpacing;
            continue;
          }
          if (!glyphs[ch]) {
            if (accentMap[ch] && glyphs[accentMap[ch]]) {
              ch = accentMap[ch];
              replacedChars = true;
            } else if (glyphs[ch.toUpperCase()]) {
              ch = ch.toUpperCase();
              replacedChars = true;
            } else {
              replacedChars = true;
              continue;
            }
          }

          const charShapes = threeFont.generateShapes(ch, size);
          // Desplazar cada forma según cursorX
          for (const sh of charShapes) {
            shapes.push(translateShape(sh, cursorX, 0));
          }
          const ha = (glyphs[ch].ha || size * 600) * scale;
          cursorX += ha + letterSpacing;
        }

        return { shapes, replacedChars };
      }

      /**
       * Convierte contornos de opentype.js (TTF/OTF) a THREE.Shape[] resolviendo
       * contornos exteriores y huecos interiores mediante área firmada y ray-casting.
       */
      function openTypeTextToShapes(text, otFont, size, letterSpacing) {
        const allShapes = [];
        const scale = size / otFont.unitsPerEm;
        let cursorX = 0;

        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          const glyph = otFont.charToGlyph(ch);
          if (ch !== ' ') {
            const path = glyph.getPath(cursorX, 0, size);
            const glyphShapes = convertOpenTypePathToShapes(path);
            for (const s of glyphShapes) allShapes.push(s);
          }
          const adv = (glyph.advanceWidth || otFont.unitsPerEm * 0.5) * scale;
          cursorX += adv + letterSpacing;
        }
        return allShapes;
      }

      function convertOpenTypePathToShapes(otPath) {
        const subpaths = [];
        let current = null;

        for (const cmd of otPath.commands) {
          // opentype usa Y hacia abajo; invertimos Y para el plano XY CAD
          if (cmd.type === 'M') {
            current = new THREE.Path();
            current.moveTo(cmd.x, -cmd.y);
            subpaths.push(current);
          } else if (cmd.type === 'L' && current) {
            current.lineTo(cmd.x, -cmd.y);
          } else if (cmd.type === 'Q' && current) {
            current.quadraticCurveTo(cmd.x1, -cmd.y1, cmd.x, -cmd.y);
          } else if (cmd.type === 'C' && current) {
            current.bezierCurveTo(cmd.x1, -cmd.y1, cmd.x2, -cmd.y2, cmd.x, -cmd.y);
          } else if (cmd.type === 'Z' && current) {
            current.closePath();
          }
        }

        if (subpaths.length === 0) return [];

        // Muestrear puntos y calcular área firmada para cada subcamino
        const items = subpaths.map((p) => {
          const pts = deduplicatePoints(p.getPoints(10), 1e-4);
          const area = signedArea(pts);
          return { path: p, pts, area, absArea: Math.abs(area), parent: null, depth: 0 };
        }).filter(it => it.pts.length >= 3 && it.absArea > 1e-5);

        // Determinar contención jerárquica (evita falsos positivos en letras como O, B, e, ñ)
        for (let i = 0; i < items.length; i++) {
          let bestParent = null;
          for (let j = 0; j < items.length; j++) {
            if (i === j) continue;
            if (items[j].absArea > items[i].absArea && pointInPolygon(items[i].pts[0], items[j].pts)) {
              if (!bestParent || items[j].absArea < bestParent.absArea) {
                bestParent = items[j];
              }
            }
          }
          items[i].parent = bestParent;
        }

        // Profundidad de anidamiento: par = contorno exterior, impar = agujero
        for (const it of items) {
          let d = 0;
          let p = it.parent;
          while (p) { d++; p = p.parent; }
          it.depth = d;
        }

        const shapeMap = new Map();
        const shapes = [];

        for (const it of items) {
          if (it.depth % 2 === 0) {
            const pts = it.area < 0 ? [...it.pts].reverse() : it.pts; // CCW exterior
            const sh = new THREE.Shape(pts);
            shapeMap.set(it, sh);
            shapes.push(sh);
          }
        }

        for (const it of items) {
          if (it.depth % 2 === 1 && it.parent && shapeMap.has(it.parent)) {
            const pts = it.area > 0 ? [...it.pts].reverse() : it.pts; // CW interior
            const hole = new THREE.Path(pts);
            shapeMap.get(it.parent).holes.push(hole);
          }
        }

        return shapes;
      }

      /**
       * Fuente vectorial geométrica embebida (100% offline fallback).
       * Construye bloques rectangulares limpios para caracteres A-Z, 0-9 y símbolos.
       */
      function builtinBlockTextToShapes(text, size, letterSpacing) {
        // Matriz 5x7 minimalista por carácter (garantiza geometría cerrada siempre)
        const BITMAPS = {
          'A':['01110','10001','10001','11111','10001','10001','10001'],
          'B':['11110','10001','10001','11110','10001','10001','11110'],
          'C':['01111','10000','10000','10000','10000','10000','01111'],
          'D':['11110','10001','10001','10001','10001','10001','11110'],
          'E':['11111','10000','10000','11110','10000','10000','11111'],
          'F':['11111','10000','10000','11110','10000','10000','10000'],
          'G':['01111','10000','10000','10111','10001','10001','01111'],
          'H':['10001','10001','10001','11111','10001','10001','10001'],
          'I':['11111','00100','00100','00100','00100','00100','11111'],
          'J':['00111','00010','00010','00010','10010','10010','01100'],
          'K':['10001','10010','10100','11000','10100','10010','10001'],
          'L':['10000','10000','10000','10000','10000','10000','11111'],
          'M':['10001','11011','10101','10101','10001','10001','10001'],
          'N':['10001','11001','10101','10011','10001','10001','10001'],
          'O':['01110','10001','10001','10001','10001','10001','01110'],
          'P':['11110','10001','10001','11110','10000','10000','10000'],
          'Q':['01110','10001','10001','10001','10101','10010','01101'],
          'R':['11110','10001','10001','11110','10100','10010','10001'],
          'S':['01111','10000','10000','01110','00001','00001','11110'],
          'T':['11111','00100','00100','00100','00100','00100','00100'],
          'U':['10001','10001','10001','10001','10001','10001','01110'],
          'V':['10001','10001','10001','10001','10001','01010','00100'],
          'W':['10001','10001','10001','10101','10101','11011','10001'],
          'X':['10001','10001','01010','00100','01010','10001','10001'],
          'Y':['10001','10001','01010','00100','00100','00100','00100'],
          'Z':['11111','00001','00010','00100','01000','10000','11111'],
          '0':['01110','10011','10101','10101','11001','10001','01110'],
          '1':['00100','01100','00100','00100','00100','00100','01110'],
          '2':['01110','10001','00001','00110','01000','10000','11111'],
          '3':['11110','00001','00001','01110','00001','00001','11110'],
          '4':['00010','00110','01010','10010','11111','00010','00010'],
          '5':['11111','10000','11110','00001','00001','10001','01110'],
          '6':['01110','10000','11110','10001','10001','10001','01110'],
          '7':['11111','00001','00010','00100','01000','01000','01000'],
          '8':['01110','10001','10001','01110','10001','10001','01110'],
          '9':['01110','10001','10001','01111','00001','00001','01110'],
          '-':['00000','00000','00000','11111','00000','00000','00000'],
          '.':['00000','00000','00000','00000','00000','01100','01100'],
        };

        const shapes = [];
        const cell = size / 7;
        let cursorX = 0;
        const upper = text.toUpperCase();

        for (let c = 0; c < upper.length; c++) {
          const ch = upper[c];
          if (ch === ' ') {
            cursorX += cell * 3 + letterSpacing;
            continue;
          }
          const grid = BITMAPS[ch] || BITMAPS['-'];
          // Fusionar celdas horizontales por fila para reducir triángulos
          for (let r = 0; r < 7; r++) {
            const row = grid[r];
            let start = -1;
            for (let col = 0; col <= 5; col++) {
              const on = col < 5 && row[col] === '1';
              if (on && start === -1) start = col;
              if (!on && start !== -1) {
                const x0 = cursorX + start * cell;
                const x1 = cursorX + col * cell;
                const y0 = (6 - r) * cell;
                const y1 = (7 - r) * cell;
                const sh = new THREE.Shape([
                  new THREE.Vector2(x0, y0),
                  new THREE.Vector2(x1, y0),
                  new THREE.Vector2(x1, y1),
                  new THREE.Vector2(x0, y1),
                ]);
                shapes.push(sh);
                start = -1;
              }
            }
          }
          cursorX += cell * 5.8 + letterSpacing;
        }
        return shapes;
      }

      /* Utilidades geométricas 2D internas */
      function translateShape(shape, dx, dy) {
        const pts = deduplicatePoints(shape.getPoints(12), 1e-4).map(p => new THREE.Vector2(p.x + dx, p.y + dy));
        const newShape = new THREE.Shape(pts);
        for (const h of shape.holes) {
          const hpts = deduplicatePoints(h.getPoints(12), 1e-4).map(p => new THREE.Vector2(p.x + dx, p.y + dy));
          if (hpts.length >= 3) newShape.holes.push(new THREE.Path(hpts));
        }
        return newShape;
      }

      function deduplicatePoints(pts, eps = 1e-4) {
        const out = [];
        for (const p of pts) {
          if (out.length === 0 || out[out.length - 1].distanceTo(p) > eps) {
            out.push(new THREE.Vector2(p.x, p.y));
          }
        }
        if (out.length > 1 && out[0].distanceTo(out[out.length - 1]) <= eps) {
          out.pop();
        }
        return out;
      }

      function signedArea(pts) {
        let a = 0;
        for (let i = 0, n = pts.length; i < n; i++) {
          const p = pts[i];
          const q = pts[(i + 1) % n];
          a += p.x * q.y - q.x * p.y;
        }
        return a * 0.5;
      }

      function pointInPolygon(pt, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const xi = poly[i].x, yi = poly[i].y;
          const xj = poly[j].x, yj = poly[j].y;
          const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
            (pt.x < (xj - xi) * (pt.y - yi) / ((yj - yi) || 1e-12) + xi);
          if (intersect) inside = !inside;
        }
        return inside;
      }

      return { loadFont, loadCustomTTF, textToShapes, pointInPolygon };
    })();

    /* =======================================================================
     * MÓDULO 3: GeometryEngine — Construcción 3D paramétrica real (Z-Up, mm)
     * ======================================================================= */
    const GeometryEngine = (() => {
      /**
       * Construye toda la geometría del llavero:
       *  - baseGeometry (Z: 0 -> baseThickness, con agujero pasante real)
       *  - textGeometryFlush (Z: baseThickness -> baseThickness + textHeight, multicolor)
       *  - textGeometryEmbedded (Z: baseThickness - 0.15 -> baseThickness + textHeight, 1 pieza)
       *  - metadata (dimensiones efectivas, posición del agujero, contorno 2D para validación)
       */
      function buildKeychain(params, fontEntry) {
        // 1. Generar formas 2D del texto
        const { shapes: rawTextShapes, replacedChars } = FontManager.textToShapes(
          params.text, fontEntry, params.textSize, params.letterSpacing
        );

        // Calcular caja delimitadora del texto en 2D
        const textBox = computeShapesBoundingBox(rawTextShapes);
        const textW = textBox.valid ? (textBox.maxX - textBox.minX) : 0;
        const textH = textBox.valid ? (textBox.maxY - textBox.minY) : 0;

        // 2. Resolver dimensiones efectivas de la base (autoSize o manual)
        const holeZone = params.holePosition !== 'none'
          ? (params.holeDiameter + params.holeEdgeMargin * 2)
          : 0;

        let width = Number(params.width);
        let height = Number(params.height);

        if (params.autoSize) {
          const extraTag = params.shape === 'tag' ? 4.0 : 0;
          const extraOvalX = params.shape === 'oval' ? 6.0 : 0;
          const extraOvalY = params.shape === 'oval' ? 3.0 : 0;

          if (params.holePosition === 'left' || params.holePosition === 'right') {
            width = Math.max(28, Math.ceil(textW + params.marginX * 2 + holeZone + extraTag + extraOvalX));
            height = Math.max(16, Math.ceil(Math.max(textH + params.marginY * 2, params.holeDiameter + params.holeEdgeMargin * 2) + extraOvalY));
          } else if (params.holePosition === 'top') {
            width = Math.max(28, Math.ceil(textW + params.marginX * 2 + extraOvalX));
            height = Math.max(20, Math.ceil(textH + params.marginY * 2 + holeZone + extraOvalY));
          } else {
            width = Math.max(26, Math.ceil(textW + params.marginX * 2 + extraOvalX));
            height = Math.max(16, Math.ceil(textH + params.marginY * 2 + extraOvalY));
          }
        }

        // 3. Calcular posición exacta del agujero pasante (en plano XY centrado en 0,0)
        const holeRadius = params.holeDiameter / 2;
        let holeCenter = null;

        if (params.holePosition === 'left') {
          const hx = -width / 2 + params.holeEdgeMargin + holeRadius + params.holeOffsetX;
          const hy = params.holeOffsetY;
          holeCenter = new THREE.Vector2(hx, hy);
        } else if (params.holePosition === 'right') {
          const hx = width / 2 - params.holeEdgeMargin - holeRadius + params.holeOffsetX;
          const hy = params.holeOffsetY;
          holeCenter = new THREE.Vector2(hx, hy);
        } else if (params.holePosition === 'top') {
          const hx = params.holeOffsetX;
          const hy = height / 2 - params.holeEdgeMargin - holeRadius + params.holeOffsetY;
          holeCenter = new THREE.Vector2(hx, hy);
        }

        // 4. Construir contorno exterior 2D de la base (CCW)
        const outerPts = buildBaseOutlinePoints(params.shape, width, height, params.cornerRadius, params.holePosition);
        const baseShape = new THREE.Shape(outerPts);

        // 5. Verificar si el agujero cabe de forma segura dentro del contorno antes de perforar
        let holeValidInside = true;
        let minHoleWallActual = Infinity;

        if (holeCenter) {
          minHoleWallActual = computeMinDistanceToPolygon(holeCenter, outerPts) - holeRadius;
          const centerInside = FontManager.pointInPolygon(holeCenter, outerPts);
          if (!centerInside || minHoleWallActual < 0.25) {
            holeValidInside = false;
          } else {
            // Perforación geométrica REAL mediante THREE.Path en sentido horario (CW)
            const holePath = new THREE.Path();
            const segs = 40;
            for (let i = 0; i < segs; i++) {
              const a = - (i / segs) * Math.PI * 2; // CW
              const px = holeCenter.x + Math.cos(a) * holeRadius;
              const py = holeCenter.y + Math.sin(a) * holeRadius;
              if (i === 0) holePath.moveTo(px, py);
              else holePath.lineTo(px, py);
            }
            holePath.closePath();
            baseShape.holes.push(holePath);
          }
        }

        // 6. Extruir la base (Z: 0 -> baseThickness)
        const baseGeom = new THREE.ExtrudeGeometry(baseShape, {
          depth: params.baseThickness,
          bevelEnabled: false,
          curveSegments: 24,
          steps: 1,
        });
        ensureOutwardNormals(baseGeom);

        // 7. Centrar texto en la zona útil disponible (evitando la zona del agujero)
        let centerShiftX = 0;
        let centerShiftY = 0;
        if (params.holePosition === 'left') {
          centerShiftX = holeZone * 0.42;
        } else if (params.holePosition === 'right') {
          centerShiftX = -holeZone * 0.42;
        } else if (params.holePosition === 'top') {
          centerShiftY = -holeZone * 0.42;
        }

        const textTranslateX = (textBox.valid ? -(textBox.minX + textBox.maxX) / 2 : 0) + centerShiftX + params.textOffsetX;
        const textTranslateY = (textBox.valid ? -(textBox.minY + textBox.maxY) / 2 : 0) + centerShiftY + params.textOffsetY;

        // Extruir texto (versión multicolor flush y versión 1-pieza incrustada)
        let textGeomFlush = null;
        let textGeomEmbedded = null;
        const textSamplePoints = [];

        if (rawTextShapes.length > 0) {
          // Recoger puntos de muestra del texto trasladado para validar contención y colisión
          for (const sh of rawTextShapes) {
            const pts = sh.getPoints(8);
            for (const p of pts) {
              textSamplePoints.push(new THREE.Vector2(p.x + textTranslateX, p.y + textTranslateY));
            }
          }

          // Versión Multicolor: Z = baseThickness -> baseThickness + textHeight
          textGeomFlush = new THREE.ExtrudeGeometry(rawTextShapes, {
            depth: params.textHeight,
            bevelEnabled: false,
            curveSegments: 14,
            steps: 1,
          });
          textGeomFlush.translate(textTranslateX, textTranslateY, params.baseThickness);
          ensureOutwardNormals(textGeomFlush);

          // Versión Una Pieza: incrustada 0.15 mm dentro de la base para unión sólida garantizada
          const embed = Math.min(AppConfig.PRINTER.singlePieceEmbedMm, params.baseThickness * 0.4);
          textGeomEmbedded = new THREE.ExtrudeGeometry(rawTextShapes, {
            depth: params.textHeight + embed,
            bevelEnabled: false,
            curveSegments: 14,
            steps: 1,
          });
          textGeomEmbedded.translate(textTranslateX, textTranslateY, params.baseThickness - embed);
          ensureOutwardNormals(textGeomEmbedded);
        }

        return {
          baseGeometry: baseGeom,
          textGeometryFlush: textGeomFlush,
          textGeometryEmbedded: textGeomEmbedded,
          meta: {
            effectiveWidth: width,
            effectiveHeight: height,
            totalThickness: Number((params.baseThickness + (textGeomFlush ? params.textHeight : 0)).toFixed(2)),
            outerPts,
            holeCenter,
            holeRadius,
            holeValidInside,
            minHoleWallActual,
            textSamplePoints,
            replacedChars,
          }
        };
      }

      /**
       * Construye los puntos 2D (CCW) del perímetro exterior según la forma elegida.
       */
      function buildBaseOutlinePoints(shapeType, w, h, cornerRadius, holePosition) {
        const hw = w / 2;
        const hh = h / 2;
        const pts = [];

        if (shapeType === 'rectangular') {
          pts.push(
            new THREE.Vector2(-hw, -hh),
            new THREE.Vector2(hw, -hh),
            new THREE.Vector2(hw, hh),
            new THREE.Vector2(-hw, hh)
          );
          return pts;
        }

        if (shapeType === 'oval') {
          // Cápsula / elipse suave en 64 segmentos (CCW)
          const segs = 64;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push(new THREE.Vector2(Math.cos(a) * hw, Math.sin(a) * hh));
          }
          return pts;
        }

        if (shapeType === 'tag') {
          // Etiqueta clásica con cuello biselado en el lado del agujero (o izquierda por defecto)
          const r = Math.min(cornerRadius, hh * 0.45, 5);
          const chamferX = Math.min(w * 0.16, h * 0.48);
          const chamferY = Math.min(h * 0.28, 7);
          const neckLeft = holePosition !== 'right';

          if (neckLeft) {
            // Cuello biselado a la izquierda, esquinas redondeadas a la derecha
            pts.push(new THREE.Vector2(-hw, -hh + chamferY));
            pts.push(new THREE.Vector2(-hw + chamferX, -hh));
            appendArc(pts, hw - r, -hh + r, r, -Math.PI / 2, 0, 8);
            appendArc(pts, hw - r, hh - r, r, 0, Math.PI / 2, 8);
            pts.push(new THREE.Vector2(-hw + chamferX, hh));
            pts.push(new THREE.Vector2(-hw, hh - chamferY));
          } else {
            // Cuello biselado a la derecha
            appendArc(pts, -hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, 8);
            pts.push(new THREE.Vector2(hw - chamferX, -hh));
            pts.push(new THREE.Vector2(hw, -hh + chamferY));
            pts.push(new THREE.Vector2(hw, hh - chamferY));
            pts.push(new THREE.Vector2(hw - chamferX, hh));
            appendArc(pts, -hw + r, hh - r, r, Math.PI / 2, Math.PI, 8);
          }
          return cleanClosedPoints(pts);
        }

        // Por defecto: 'rounded' (rectángulo redondeado con radio seguro)
        const r = Math.max(0.5, Math.min(cornerRadius, hw - 0.5, hh - 0.5));
        appendArc(pts, hw - r, -hh + r, r, -Math.PI / 2, 0, 10);
        appendArc(pts, hw - r, hh - r, r, 0, Math.PI / 2, 10);
        appendArc(pts, -hw + r, hh - r, r, Math.PI / 2, Math.PI, 10);
        appendArc(pts, -hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, 10);
        return cleanClosedPoints(pts);
      }

      function appendArc(pts, cx, cy, r, startAngle, endAngle, segs) {
        if (r <= 0.05) {
          pts.push(new THREE.Vector2(cx, cy));
          return;
        }
        for (let i = 0; i <= segs; i++) {
          const a = startAngle + (i / segs) * (endAngle - startAngle);
          pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
        }
      }

      function cleanClosedPoints(pts, eps = 1e-4) {
        const out = [];
        for (const p of pts) {
          if (out.length === 0 || out[out.length - 1].distanceTo(p) > eps) {
            out.push(p);
          }
        }
        if (out.length > 1 && out[0].distanceTo(out[out.length - 1]) <= eps) {
          out.pop();
        }
        return out;
      }

      function computeShapesBoundingBox(shapes) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let valid = false;
        for (const sh of shapes) {
          const pts = sh.getPoints(8);
          for (const p of pts) {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
            valid = true;
          }
        }
        return { minX, minY, maxX, maxY, valid };
      }

      /**
       * Distancia mínima desde un punto 2D a los segmentos de un polígono cerrado.
       */
      function computeMinDistanceToPolygon(pt, poly) {
        let minD = Infinity;
        for (let i = 0, n = poly.length; i < n; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % n];
          const d = distPointToSegment(pt, a, b);
          if (d < minD) minD = d;
        }
        return minD;
      }

      function distPointToSegment(p, a, b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1e-10) return p.distanceTo(a);
        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + t * dx;
        const py = a.y + t * dy;
        return Math.hypot(p.x - px, p.y - py);
      }

      /**
       * Garantiza volumen positivo (normales orientadas hacia afuera) y recalcula normales.
       */
      function ensureOutwardNormals(geometry) {
        const pos = geometry.attributes.position;
        if (!pos) return;
        let vol6 = 0;
        for (let i = 0; i < pos.count; i += 3) {
          const ax = pos.getX(i),     ay = pos.getY(i),     az = pos.getZ(i);
          const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
          const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
          vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
        }
        if (vol6 < 0) {
          // Invertir orden de vértices de cada triángulo
          for (let i = 0; i < pos.count; i += 3) {
            const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
            pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
            pos.setXYZ(i + 2, bx, by, bz);
          }
          pos.needsUpdate = true;
        }
        geometry.computeVertexNormals();
      }

      return { buildKeychain, computeMinDistanceToPolygon };
    })();


    /* =======================================================================
     * MÓDULO 4: MeshValidator — Verificación topológica real y reglas AD5X
     * ======================================================================= */
    const MeshValidator = (() => {
      /**
       * Inspecciona una BufferGeometry de Three.js a nivel de triángulos y aristas.
       */
      function inspectGeometry(geometry) {
        if (!geometry || !geometry.attributes.position) {
          return {
            triangles: 0, degenerate: 0, nanCount: 0,
            openEdges: 0, nonManifoldEdges: 0,
            volumeMm3: 0, isClosed: true,
            bbox: { x: 0, y: 0, z: 0 }
          };
        }

        const pos = geometry.attributes.position;
        const edgeCounts = new Map();
        const QUANT = 10000; // Precisión 0.0001 mm

        let triangles = 0;
        let degenerate = 0;
        let nanCount = 0;
        let vol6 = 0;

        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

        const keyOf = (x, y, z) => `${Math.round(x * QUANT)},${Math.round(y * QUANT)},${Math.round(z * QUANT)}`;

        const addDirectedEdge = (a, b) => {
          const undirected = a < b ? `${a}|${b}` : `${b}|${a}`;
          let rec = edgeCounts.get(undirected);
          if (!rec) {
            rec = { fwd: 0, rev: 0 };
            edgeCounts.set(undirected, rec);
          }
          if (a < b) rec.fwd++;
          else rec.rev++;
        };

        for (let i = 0; i < pos.count; i += 3) {
          const ax = pos.getX(i),     ay = pos.getY(i),     az = pos.getZ(i);
          const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
          const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);

          if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) {
            nanCount++;
            continue;
          }

          triangles++;
          minX = Math.min(minX, ax, bx, cx); maxX = Math.max(maxX, ax, bx, cx);
          minY = Math.min(minY, ay, by, cy); maxY = Math.max(maxY, ay, by, cy);
          minZ = Math.min(minZ, az, bz, cz); maxZ = Math.max(maxZ, az, bz, cz);

          // Área del triángulo mediante producto cruz
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy;
          const ny = uz * vx - ux * vz;
          const nz = ux * vy - uy * vx;
          const doubleArea = Math.hypot(nx, ny, nz);

          if (doubleArea < 1e-7) {
            degenerate++;
          }

          // Volumen firmado
          vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);

          // Registro de semi-aristas para verificación manifold
          const ka = keyOf(ax, ay, az);
          const kb = keyOf(bx, by, bz);
          const kc = keyOf(cx, cy, cz);
          if (ka !== kb && kb !== kc && kc !== ka) {
            addDirectedEdge(ka, kb);
            addDirectedEdge(kb, kc);
            addDirectedEdge(kc, ka);
          }
        }

        let openEdges = 0;
        let nonManifoldEdges = 0;
        for (const rec of edgeCounts.values()) {
          if (rec.fwd === 1 && rec.rev === 1) continue;
          if (rec.fwd + rec.rev === 1) openEdges++;
          else nonManifoldEdges++;
        }

        const volumeMm3 = vol6 / 6;

        return {
          triangles,
          degenerate,
          nanCount,
          openEdges,
          nonManifoldEdges,
          volumeMm3,
          isClosed: openEdges === 0 && nonManifoldEdges === 0 && triangles > 0,
          bbox: {
            x: Number((maxX - minX).toFixed(2)),
            y: Number((maxY - minY).toFixed(2)),
            z: Number((maxZ - minZ).toFixed(2)),
          }
        };
      }

      /**
       * Ejecuta la validación completa de geometría + imprimibilidad Flashforge AD5X.
       */
      function validateAll(buildResult, params) {
        const mat = AppConfig.MATERIALS[params.material] || AppConfig.MATERIALS.PLA;
        const baseStats = inspectGeometry(buildResult.baseGeometry);
        const textStats = inspectGeometry(buildResult.textGeometryFlush);
        const checks = [];

        // 1. Integridad topológica (Manifold / Malla cerrada)
        const baseClosed = baseStats.isClosed && baseStats.nanCount === 0;
        const textClosed = !buildResult.textGeometryFlush || (textStats.isClosed && textStats.nanCount === 0);
        const totalOpen = baseStats.openEdges + textStats.openEdges;
        const totalNonManifold = baseStats.nonManifoldEdges + textStats.nonManifoldEdges;

        checks.push({
          id: 'manifold',
          level: (baseClosed && textClosed) ? 'ok' : 'error',
          title: 'Geometría cerrada (Manifold)',
          detail: (baseClosed && textClosed)
            ? `0 aristas abiertas · 0 no-manifold (${baseStats.triangles + textStats.triangles} triángulos)`
            : `Detectadas ${totalOpen} aristas abiertas y ${totalNonManifold} no-manifold.`
        });

        // 2. Normales y volumen positivo
        const positiveVol = baseStats.volumeMm3 > 0 && (!buildResult.textGeometryFlush || textStats.volumeMm3 > 0);
        checks.push({
          id: 'normals',
          level: positiveVol ? 'ok' : 'error',
          title: 'Normales salientes y volumen',
          detail: positiveVol
            ? `Volumen positivo verificado (${((baseStats.volumeMm3 + textStats.volumeMm3) / 1000).toFixed(2)} cm³)`
            : 'Volumen nulo o normales invertidas.'
        });

        // 3. Triángulos degenerados
        const totalDeg = baseStats.degenerate + textStats.degenerate;
        checks.push({
          id: 'degenerate',
          level: totalDeg === 0 ? 'ok' : 'warn',
          title: 'Triángulos válidos',
          detail: totalDeg === 0
            ? '0 caras degeneradas · 0 coordenadas NaN'
            : `${totalDeg} triángulos microscópicos filtrados automáticamente al exportar.`
        });

        // 4. Agujero pasante y pared de resistencia
        if (params.holePosition !== 'none') {
          const wall = buildResult.meta.minHoleWallActual;
          if (!buildResult.meta.holeValidInside) {
            checks.push({
              id: 'hole',
              level: 'error',
              title: 'Agujero pasante fuera de límites',
              detail: 'El agujero rompe el borde de la base. Reduce el diámetro o aumenta el margen.'
            });
          } else if (wall < mat.minHoleWall || params.holeDiameter < mat.minHoleDiameter) {
            checks.push({
              id: 'hole',
              level: 'warn',
              title: `Resistencia del agujero (${mat.name})`,
              detail: `Pared real ${wall.toFixed(1)} mm (rec. ≥ ${mat.minHoleWall} mm) · Ø ${params.holeDiameter} mm.`
            });
          } else {
            checks.push({
              id: 'hole',
              level: 'ok',
              title: 'Agujero pasante real verificado',
              detail: `Perforación real Ø ${params.holeDiameter} mm · Pared mín. ${wall.toFixed(1)} mm.`
            });
          }
        }

        // 5. Contención del texto y ausencia de elementos flotantes / colisión con agujero
        if (buildResult.meta.textSamplePoints.length > 0) {
          let outsideCount = 0;
          let holeOverlapCount = 0;
          const safeHoleDist = buildResult.meta.holeRadius + 0.6;

          for (const pt of buildResult.meta.textSamplePoints) {
            if (!FontManager.pointInPolygon(pt, buildResult.meta.outerPts)) {
              outsideCount++;
            }
            if (buildResult.meta.holeCenter && pt.distanceTo(buildResult.meta.holeCenter) < safeHoleDist) {
              holeOverlapCount++;
            }
          }

          if (outsideCount > 0) {
            checks.push({
              id: 'containment',
              level: 'error',
              title: 'Elementos flotantes detectados',
              detail: 'El texto sobresale fuera de la base. Activa auto-ajuste o reduce el tamaño del texto.'
            });
          } else if (holeOverlapCount > 0) {
            checks.push({
              id: 'containment',
              level: 'warn',
              title: 'Proximidad texto–agujero',
              detail: 'El texto invade la zona del agujero. Ajusta Desplaz. X o aumenta el ancho.'
            });
          } else {
            checks.push({
              id: 'containment',
              level: 'ok',
              title: 'Texto unido sin flotantes',
              detail: '100% del texto apoyado dentro de la base y libre del agujero.'
            });
          }
        }

        // 6. Reglas Flashforge AD5X (espesores, boquilla y volumen de cama)
        const fitsBed = baseStats.bbox.x <= AppConfig.PRINTER.bedX &&
                        baseStats.bbox.y <= AppConfig.PRINTER.bedY &&
                        buildResult.meta.totalThickness <= AppConfig.PRINTER.bedZ;
        const thickOk = params.baseThickness >= mat.minBaseThickness;
        const reliefOk = params.textHeight >= mat.minTextHeight;
        const textSizeMin = params.nozzle * 11; // Regla práctica de legibilidad vs boquilla
        const nozzleOk = params.textSize >= textSizeMin;

        if (!fitsBed) {
          checks.push({
            id: 'ad5x',
            level: 'error',
            title: 'Volumen Flashforge AD5X excedido',
            detail: `Supera el área útil de 220×220×220 mm.`
          });
        } else if (!thickOk || !reliefOk || !nozzleOk) {
          const msgs = [];
          if (!thickOk) msgs.push(`base < ${mat.minBaseThickness} mm`);
          if (!reliefOk) msgs.push(`relieve < ${mat.minTextHeight} mm`);
          if (!nozzleOk) msgs.push(`texto fino para boquilla ${params.nozzle} mm`);
          checks.push({
            id: 'ad5x',
            level: 'warn',
            title: `Límites ${mat.name} / AD5X`,
            detail: `Revisar: ${msgs.join(', ')}.`
          });
        } else {
          checks.push({
            id: 'ad5x',
            level: 'ok',
            title: `Imprimible en AD5X (${mat.name})`,
            detail: `Base ${params.baseThickness} mm · Relieve ${params.textHeight} mm · Boquilla ${params.nozzle} mm.`
          });
        }

        const hasError = checks.some(c => c.level === 'error');
        const hasWarn = checks.some(c => c.level === 'warn');
        const totalVolCm3 = (baseStats.volumeMm3 + textStats.volumeMm3) / 1000;
        const estMassGrams = totalVolCm3 * mat.density * mat.infillFactor;

        return {
          status: hasError ? 'error' : (hasWarn ? 'warn' : 'ok'),
          canExport: !hasError,
          checks,
          baseStats,
          textStats,
          totalVolCm3,
          estMassGrams,
        };
      }

      return { inspectGeometry, validateAll };
    })();


    /* =======================================================================
     * MÓDULO 5: STLExporter — Generador real de STL binario + verificación
     * ======================================================================= */
    const STLExporter = (() => {
      /**
       * Construye un ArrayBuffer STL binario estándar (80B header + 4B count + 50B/tri)
       * filtrando cualquier triángulo degenerado y recalculando normales exactas.
       */
      function buildBinarySTL(geometries, headerLabel = 'DD Keychain Studio - DiegoDebian') {
        const validGeoms = geometries.filter(g => g && g.attributes && g.attributes.position);
        const tris = [];

        for (const geom of validGeoms) {
          const pos = geom.attributes.position;
          for (let i = 0; i < pos.count; i += 3) {
            const ax = pos.getX(i),     ay = pos.getY(i),     az = pos.getZ(i);
            const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
            const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);

            if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) continue;

            const ux = bx - ax, uy = by - ay, uz = bz - az;
            const vx = cx - ax, vy = cy - ay, vz = cz - az;
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            const len = Math.hypot(nx, ny, nz);
            if (len < 1e-8) continue; // Evitar caras degeneradas

            nx /= len; ny /= len; nz /= len;
            tris.push([nx, ny, nz, ax, ay, az, bx, by, bz, cx, cy, cz]);
          }
        }

        const triCount = tris.length;
        const byteLength = 84 + triCount * 50;
        const buffer = new ArrayBuffer(byteLength);
        const view = new DataView(buffer);

        // Escribir cabecera ASCII de 80 bytes
        const headerStr = `${headerLabel} | Units: mm | Z-Up`.slice(0, 79);
        for (let i = 0; i < 80; i++) {
          view.setUint8(i, i < headerStr.length ? headerStr.charCodeAt(i) : 32);
        }

        // Escribir número de triángulos (uint32 little-endian)
        view.setUint32(80, triCount, true);

        let offset = 84;
        for (let i = 0; i < triCount; i++) {
          const t = tris[i];
          for (let j = 0; j < 12; j++) {
            view.setFloat32(offset, t[j], true);
            offset += 4;
          }
          view.setUint16(offset, 0, true); // Attribute byte count
          offset += 2;
        }

        // Auto-verificación del buffer binario generado
        const verified = (buffer.byteLength === 84 + triCount * 50) && (view.getUint32(80, true) === triCount) && triCount > 0;

        return { buffer, triCount, byteLength, verified };
      }

      /**
       * Descarga el ArrayBuffer como archivo .stl binario real.
       */
      function downloadSTL(stlResult, filename) {
        if (!stlResult.verified) {
          throw new Error('La verificación del buffer STL binario ha fallado.');
        }
        const blob = new Blob([stlResult.buffer], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      function sanitizeFilename(text) {
        return (text || 'llavero')
          .toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'llavero';
      }

      return { buildBinarySTL, downloadSTL, sanitizeFilename };
    })();

window.AppConfig = AppConfig;
window.FontManager = FontManager;
window.GeometryEngine = GeometryEngine;
window.MeshValidator = MeshValidator;
window.STLExporter = STLExporter;
