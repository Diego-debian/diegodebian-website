// Extracted from qr-artistico-una-sola-muestra.html. Keep algorithm changes synchronized with the source.

export function createQrEngine(qrcode, jsQR) {

const ALIGNMENT_PATTERN_CENTERS = [
        [],
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170],
      ];

      const QUIET_ZONE_MODULES = 4; // Zona silenciosa mínima obligatoria: 4 módulos blancos
      const MIN_EXPORT_PX = 1600;

function validateUrl(rawValue) {
        const trimmed = rawValue.trim();
        if (!trimmed) {
          return { valid: false, message: 'Escribe una URL antes de generar el código QR.' };
        }
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return {
              valid: false,
              message: 'La URL debe comenzar con http:// o https:// para ser válida.',
            };
          }
          if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
            return {
              valid: false,
              message: 'Ingresa un dominio válido (por ejemplo: https://tusitio.com).',
            };
          }
          return { valid: true, url: trimmed };
        } catch (err) {
          return {
            valid: false,
            message: 'La URL ingresada no es válida. Verifica que incluya https:// y un dominio correcto.',
          };
        }
      }

      // =========================================================================

function computePortraitSquareCrop(width, height) {
        const sSize = Math.min(width, height);
        const sx = width > height ? Math.floor((width - sSize) / 2) : 0;
        const sy = height > width ? Math.floor((height - sSize) * 0.25) : 0;
        return { sx, sy, sSize };
      }

function extractNormalizedGrayscale(imageData) {
        const { data, width, height } = imageData;
        const count = width * height;
        const raw = new Float32Array(count);
        const hist = new Uint32Array(256);

        for (let i = 0; i < count; i++) {
          const p = i * 4;
          const lum = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
          raw[i] = lum;
          hist[Math.min(255, Math.max(0, Math.round(lum)))]++;
        }

        // Estiramiento de contraste por percentiles (3% a 97%) para retratos nítidos
        const lowTarget = count * 0.03;
        const highTarget = count * 0.97;
        let acc = 0;
        let pLow = 0;
        let pHigh = 255;

        for (let i = 0; i < 256; i++) {
          acc += hist[i];
          if (acc >= lowTarget) {
            pLow = i;
            break;
          }
        }
        acc = 0;
        for (let i = 0; i < 256; i++) {
          acc += hist[i];
          if (acc >= highTarget) {
            pHigh = i;
            break;
          }
        }

        const span = Math.max(1, pHigh - pLow);
        const out = new Uint8ClampedArray(count);

        for (let i = 0; i < count; i++) {
          let norm = (raw[i] - pLow) / span;
          norm = Math.min(1, Math.max(0, norm));
          // Curva S suave para reforzar rasgos faciales (ojos, cejas, boca, contorno)
          const contrasted = norm < 0.5
            ? 0.5 * Math.pow(2 * norm, 1.25)
            : 1 - 0.5 * Math.pow(2 * (1 - norm), 1.25);
          out[i] = Math.round(contrasted * 255);
        }

        return out;
      }

      /**
       * Calcula el umbral óptimo de Otsu para binarización automática del retrato.
       */
      function computeOtsuThreshold(grayArray) {
        const hist = new Uint32Array(256);
        const total = grayArray.length;
        for (let i = 0; i < total; i++) {
          hist[grayArray[i]]++;
        }

        let sumAll = 0;
        for (let t = 0; t < 256; t++) sumAll += t * hist[t];

        let sumBack = 0;
        let weightBack = 0;
        let maxVariance = -1;
        let threshold = 128;

        for (let t = 0; t < 256; t++) {
          weightBack += hist[t];
          if (weightBack === 0) continue;
          const weightFore = total - weightBack;
          if (weightFore === 0) break;

          sumBack += t * hist[t];
          const meanBack = sumBack / weightBack;
          const meanFore = (sumAll - sumBack) / weightFore;
          const diff = meanBack - meanFore;
          const variance = weightBack * weightFore * diff * diff;

          if (variance > maxVariance) {
            maxVariance = variance;
            threshold = t;
          }
        }
        return threshold;
      }

      /**
       * Aplica tramado por difusión de error (Atkinson) para obtener una trama densa
       * de alto contraste muy legible en rostros.
       */
      function applyAtkinsonDithering(grayArray, width, height) {
        const buf = new Float32Array(grayArray.length);
        for (let i = 0; i < grayArray.length; i++) buf[i] = grayArray[i];

        const binaryDark = new Uint8Array(grayArray.length); // 1 = negro, 0 = blanco

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            const oldVal = buf[idx];
            const newVal = oldVal < 128 ? 0 : 255;
            binaryDark[idx] = newVal === 0 ? 1 : 0;
            const err = (oldVal - newVal) / 8;

            if (x + 1 < width) buf[idx + 1] += err;
            if (x + 2 < width) buf[idx + 2] += err;
            if (y + 1 < height) {
              if (x - 1 >= 0) buf[idx + width - 1] += err;
              buf[idx + width] += err;
              if (x + 1 < width) buf[idx + width + 1] += err;
            }
            if (y + 2 < height) {
              buf[idx + 2 * width] += err;
            }
          }
        }
        return binaryDark;
      }

      /**
       * Muestrea la fotografía recortada a una resolución exacta (targetSize x targetSize)
       * y devuelve su mapa de luminancia normalizado.
       */
      function samplePortraitGrayscale(img, targetSize) {
        const offscreen = document.createElement('canvas');
        offscreen.width = targetSize;
        offscreen.height = targetSize;
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        const crop = computePortraitSquareCrop(img.naturalWidth, img.naturalHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, targetSize, targetSize);
        const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
        return extractNormalizedGrayscale(imgData);
      }

      /**
       * Muestrea la fotografía recortada en RGB con realce ligero de contraste y saturación
       * para mantener rasgos faciales nítidos en modo a color.
       */
      function samplePortraitRgb(img, targetSize) {
        const offscreen = document.createElement('canvas');
        offscreen.width = targetSize;
        offscreen.height = targetSize;
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        const crop = computePortraitSquareCrop(img.naturalWidth, img.naturalHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, crop.sx, crop.sy, crop.sSize, crop.sSize, 0, 0, targetSize, targetSize);

        const { data } = ctx.getImageData(0, 0, targetSize, targetSize);
        const count = targetSize * targetSize;
        const rgb = new Uint8ClampedArray(count * 3);

        for (let i = 0; i < count; i++) {
          const p = i * 4;
          let r = data[p];
          let g = data[p + 1];
          let b = data[p + 2];

          // Refuerzo sutil de contraste alrededor del punto medio
          r = (r - 128) * 1.15 + 128;
          g = (g - 128) * 1.15 + 128;
          b = (b - 128) * 1.15 + 128;

          // Refuerzo sutil de saturación para evitar tonos apagados
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = lum + (r - lum) * 1.18;
          g = lum + (g - lum) * 1.18;
          b = lum + (b - lum) * 1.18;

          const o = i * 3;
          rgb[o] = Math.min(255, Math.max(0, Math.round(r)));
          rgb[o + 1] = Math.min(255, Math.max(0, Math.round(g)));
          rgb[o + 2] = Math.min(255, Math.max(0, Math.round(b)));
        }

        return rgb;
      }

      /**
       * Posteriza los canales RGB para el estilo "Retrato binario" a color,
       * generando un efecto gráfico de alto contraste tipo serigrafía.
       */
      function applyColorPosterize(rgbArray, levels) {
        const out = new Uint8ClampedArray(rgbArray.length);
        const step = 255 / (levels - 1);
        for (let i = 0; i < rgbArray.length; i++) {
          const q = Math.round(rgbArray[i] / step) * step;
          out[i] = Math.min(255, Math.max(0, Math.round(q)));
        }
        return out;
      }

      /**
       * Aplica difusión de error Atkinson por canal RGB para el estilo "Trama densa" a color.
       */
      function applyColorAtkinsonDithering(rgbArray, width, height, levels) {
        const buf = new Float32Array(rgbArray.length);
        for (let i = 0; i < rgbArray.length; i++) buf[i] = rgbArray[i];

        const out = new Uint8ClampedArray(rgbArray.length);
        const step = 255 / (levels - 1);

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const base = (y * width + x) * 3;
            for (let ch = 0; ch < 3; ch++) {
              const idx = base + ch;
              const oldVal = Math.min(255, Math.max(0, buf[idx]));
              const newVal = Math.round(oldVal / step) * step;
              out[idx] = Math.min(255, Math.max(0, Math.round(newVal)));
              const err = (oldVal - newVal) / 8;

              if (x + 1 < width) buf[idx + 3] += err;
              if (x + 2 < width) buf[idx + 6] += err;
              if (y + 1 < height) {
                if (x - 1 >= 0) buf[idx + (width - 1) * 3] += err;
                buf[idx + width * 3] += err;
                if (x + 1 < width) buf[idx + (width + 1) * 3] += err;
              }
              if (y + 2 < height) {
                buf[idx + 2 * width * 3] += err;
              }
            }
          }
        }
        return out;
      }

      /**
       * Calcula un color de núcleo central que armoniza con el retrato
       * pero garantiza luminancia estricta para que el lector QR decodifique el bit.
       */
      function getScannableAnchorColor(r, g, b, qrBit) {
        if (qrBit === 1) {
          // Bit oscuro: tinte muy profundo del color local (luminancia máxima ~40)
          const dr = Math.round(r * 0.16);
          const dg = Math.round(g * 0.16);
          const db = Math.round(b * 0.16);
          return `rgb(${dr},${dg},${db})`;
        }
        // Bit claro: tinte muy luminoso hacia blanco (luminancia mínima ~232)
        const lr = Math.round(255 - (255 - r) * 0.12);
        const lg = Math.round(255 - (255 - g) * 0.12);
        const lb = Math.round(255 - (255 - b) * 0.12);
        return `rgb(${lr},${lg},${lb})`;
      }

      // =========================================================================
      // GENERACIÓN DE MATRIZ QR ESTÁNDAR (ISO/IEC 18004) Y MÁSCARA DE PROTECCIÓN
      // =========================================================================
      function buildStandardQrMatrix(url) {
        const minVersion = 6;
        let qrInstance = null;
        let usedVersion = minVersion;

        for (let v = minVersion; v <= 40; v++) {
          try {
            const qr = qrcode(v, 'H');
            qr.addData(url, 'Byte');
            qr.make();
            qrInstance = qr;
            usedVersion = v;
            break;
          } catch (e) {
            // La URL excede la capacidad de esta versión; probar la siguiente
          }
        }

        if (!qrInstance) {
          throw new Error('La URL es demasiado larga para generar un código QR con corrección alta.');
        }

        const moduleCount = qrInstance.getModuleCount();
        const matrix = [];
        for (let r = 0; r < moduleCount; r++) {
          const row = new Uint8Array(moduleCount);
          for (let c = 0; c < moduleCount; c++) {
            row[c] = qrInstance.isDark(r, c) ? 1 : 0;
          }
          matrix.push(row);
        }

        return {
          version: usedVersion,
          moduleCount,
          matrix,
          protectedMask: buildProtectedFunctionMask(usedVersion, moduleCount),
        };
      }

      /**
       * Construye una máscara booleana con TODOS los módulos estructurales del QR
       * que NO deben modificarse bajo ninguna circunstancia:
       * - 3 patrones de localización (7x7) + separadores (8x8)
       * - Información de formato + módulo oscuro fijo
       * - Patrones de sincronización (fila 6 y columna 6)
       * - Información de versión (versiones >= 7)
       * - Patrones de alineación (5x5 en todas las coordenadas válidas)
       */
      function buildProtectedFunctionMask(version, size) {
        const mask = Array.from({ length: size }, () => new Uint8Array(size));

        const mark = (r, c) => {
          if (r >= 0 && r < size && c >= 0 && c < size) {
            mask[r][c] = 1;
          }
        };

        // 1. Patrones de localización + separadores + información de formato
        for (let r = 0; r <= 8; r++) {
          for (let c = 0; c <= 8; c++) {
            mark(r, c); // Esquina superior izquierda + formato
          }
        }
        for (let r = 0; r <= 8; r++) {
          for (let c = size - 8; c < size; c++) {
            mark(r, c); // Esquina superior derecha + formato
          }
        }
        for (let r = size - 8; r < size; r++) {
          for (let c = 0; c <= 8; c++) {
            mark(r, c); // Esquina inferior izquierda + formato + módulo oscuro fijo
          }
        }

        // 2. Patrones de sincronización (Timing patterns)
        for (let i = 0; i < size; i++) {
          mark(6, i);
          mark(i, 6);
        }

        // 3. Información de versión (para versiones >= 7)
        if (version >= 7) {
          for (let r = 0; r < 6; r++) {
            for (let c = size - 11; c < size - 8; c++) {
              mark(r, c);
              mark(c, r);
            }
          }
        }

        // 4. Patrones de alineación (5x5 alrededor de cada centro)
        const centers = ALIGNMENT_PATTERN_CENTERS[version] || [];
        for (let i = 0; i < centers.length; i++) {
          for (let j = 0; j < centers.length; j++) {
            const ar = centers[i];
            const ac = centers[j];

            // Omitir centros que se superponen con los 3 patrones de localización
            const overlapsTopLeft = ar <= 8 && ac <= 8;
            const overlapsTopRight = ar <= 8 && ac >= size - 9;
            const overlapsBottomLeft = ar >= size - 9 && ac <= 8;
            if (overlapsTopLeft || overlapsTopRight || overlapsBottomLeft) {
              continue;
            }

            for (let dr = -2; dr <= 2; dr++) {
              for (let dc = -2; dc <= 2; dc++) {
                mark(ar + dr, ac + dc);
              }
            }
          }
        }

        return mask;
      }

      // =========================================================================
      // RENDERIZADO DE QR ESTÁNDAR Y QR ARTÍSTICO (ALTA RESOLUCIÓN)
      // =========================================================================
      /**
       * Determina si una subcelda (sr, sc) dentro de una cuadrícula S x S pertenece
       * al núcleo central que preserva exactamente el bit real del QR.
       */
      function isCenterAnchorCell(sr, sc, subGrid, fidelity) {
        const mid = Math.floor(subGrid / 2);
        const dr = Math.abs(sr - mid);
        const dc = Math.abs(sc - mid);

        if (subGrid === 3) {
          if (fidelity === 'low') {
            // Cruz central (5 de 9 subceldas): lectura sumamente robusta
            return dr + dc <= 1;
          }
          // Medio y Alto: núcleo exacto central 1x1 (33% del ancho del módulo)
          return dr === 0 && dc === 0;
        }

        // subGrid === 5
        if (fidelity === 'low') {
          // Bloque central 3x3 (9 de 25 subceldas): lectura muy segura
          return dr <= 1 && dc <= 1;
        }
        if (fidelity === 'medium') {
          // Cruz central (5 de 25 subceldas): gran equilibrio visual y de lectura
          return dr + dc <= 1;
        }
        // Alto: núcleo central 1x1 exacto (máximo protagonismo del retrato)
        return dr === 0 && dc === 0;
      }

      /**
       * Renderiza el QR estándar puro (negro #000000 sobre blanco #FFFFFF)
       * con zona silenciosa estricta de 4 módulos.
       */
      function renderStandardQrCanvas(qrData, targetTotalPx) {
        const { moduleCount, matrix } = qrData;
        const totalModules = moduleCount + QUIET_ZONE_MODULES * 2;
        const modulePx = Math.max(1, Math.round(targetTotalPx / totalModules));
        const canvasSize = totalModules * modulePx;

        const canvas = document.createElement('canvas');
        canvas.width = canvasSize;
        canvas.height = canvasSize;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;

        // Fondo blanco puro (incluye zona silenciosa)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasSize, canvasSize);

        // Dibujar módulos negros
        ctx.fillStyle = '#000000';
        for (let r = 0; r < moduleCount; r++) {
          for (let c = 0; c < moduleCount; c++) {
            if (matrix[r][c] === 1) {
              const x = (c + QUIET_ZONE_MODULES) * modulePx;
              const y = (r + QUIET_ZONE_MODULES) * modulePx;
              ctx.fillRect(x, y, modulePx, modulePx);
            }
          }
        }

        return canvas;
      }

      /**
       * Renderiza el QR artístico modificando únicamente los módulos de datos
       * según el estilo elegido, la fidelidad del retrato y el modo de color.
       */
      function renderArtisticQrCanvas(qrData, img, style, fidelity, colorMode) {
        const { moduleCount, matrix, protectedMask } = qrData;
        const totalModules = moduleCount + QUIET_ZONE_MODULES * 2;

        // Usamos sub-cuadrículas impares (3x3 o 5x5) para garantizar un centro geométrico exacto
        const subGrid = style === 'large' ? 3 : 5;
        const totalSubCells = totalModules * subGrid;
        const subCellPx = Math.max(2, Math.ceil(MIN_EXPORT_PX / totalSubCells));
        const canvasSize = totalSubCells * subCellPx;
        const modulePx = subGrid * subCellPx;

        const isColor = colorMode === 'color';
        let portraitDarkMap = null; // Modo B/N: 1 = negro, 0 = blanco
        let portraitRgbMap = null;  // Modo color: Uint8ClampedArray RGB
        let mapSize;

        if (isColor) {
          if (style === 'large') {
            mapSize = moduleCount;
            portraitRgbMap = samplePortraitRgb(img, mapSize);
          } else if (style === 'binary') {
            mapSize = moduleCount * subGrid;
            const rawRgb = samplePortraitRgb(img, mapSize);
            portraitRgbMap = applyColorPosterize(rawRgb, 4);
          } else {
            mapSize = moduleCount * subGrid;
            const rawRgb = samplePortraitRgb(img, mapSize);
            portraitRgbMap = applyColorAtkinsonDithering(rawRgb, mapSize, mapSize, 4);
          }
        } else if (style === 'large') {
          // Módulos grandes: muestreo a resolución de módulo para bloques geométricos claros
          mapSize = moduleCount;
          const gray = samplePortraitGrayscale(img, mapSize);
          const otsu = computeOtsuThreshold(gray);
          // En fidelidad alta acentuamos ligeramente las sombras del rostro
          const bias = fidelity === 'high' ? 8 : 0;
          portraitDarkMap = new Uint8Array(gray.length);
          for (let i = 0; i < gray.length; i++) {
            portraitDarkMap[i] = gray[i] < Math.min(240, otsu + bias) ? 1 : 0;
          }
        } else if (style === 'binary') {
          // Retrato binario: umbral adaptativo de Otsu en alta resolución (moduleCount * 5)
          mapSize = moduleCount * subGrid;
          const gray = samplePortraitGrayscale(img, mapSize);
          const otsu = computeOtsuThreshold(gray);
          portraitDarkMap = new Uint8Array(gray.length);
          for (let i = 0; i < gray.length; i++) {
            portraitDarkMap[i] = gray[i] < otsu ? 1 : 0;
          }
        } else {
          // Trama densa: difusión de error Atkinson en alta resolución (moduleCount * 5)
          mapSize = moduleCount * subGrid;
          const gray = samplePortraitGrayscale(img, mapSize);
          portraitDarkMap = applyAtkinsonDithering(gray, mapSize, mapSize);
        }

        // Crear lienzo de alta resolución sin suavizado (bordes 100% nítidos)
        const canvas = document.createElement('canvas');
        canvas.width = canvasSize;
        canvas.height = canvasSize;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = false;

        // Fondo blanco puro (preserva la zona silenciosa de 4 módulos sin adornos)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasSize, canvasSize);

        for (let r = 0; r < moduleCount; r++) {
          for (let c = 0; c < moduleCount; c++) {
            const baseX = (c + QUIET_ZONE_MODULES) * modulePx;
            const baseY = (r + QUIET_ZONE_MODULES) * modulePx;
            const qrBit = matrix[r][c];

            // 1. Si es un módulo estructural protegido, se dibuja íntegro en negro puro sobre blanco
            if (protectedMask[r][c] === 1) {
              if (qrBit === 1) {
                ctx.fillStyle = '#000000';
                ctx.fillRect(baseX, baseY, modulePx, modulePx);
              }
              continue;
            }

            // 2. Módulo de datos: núcleo central preserva qrBit, perímetro sigue al retrato
            for (let sr = 0; sr < subGrid; sr++) {
              for (let sc = 0; sc < subGrid; sc++) {
                const isAnchor = isCenterAnchorCell(sr, sc, subGrid, fidelity);

                if (isColor) {
                  const sampleIdx =
                    style === 'large'
                      ? (r * moduleCount + c) * 3
                      : ((r * subGrid + sr) * mapSize + (c * subGrid + sc)) * 3;
                  const pr = portraitRgbMap[sampleIdx];
                  const pg = portraitRgbMap[sampleIdx + 1];
                  const pb = portraitRgbMap[sampleIdx + 2];

                  ctx.fillStyle = isAnchor
                    ? getScannableAnchorColor(pr, pg, pb, qrBit)
                    : `rgb(${pr},${pg},${pb})`;

                  ctx.fillRect(
                    baseX + sc * subCellPx,
                    baseY + sr * subCellPx,
                    subCellPx,
                    subCellPx
                  );
                } else {
                  let isDark;
                  if (isAnchor) {
                    isDark = qrBit === 1;
                  } else if (style === 'large') {
                    isDark = portraitDarkMap[r * moduleCount + c] === 1;
                  } else {
                    const pr = r * subGrid + sr;
                    const pc = c * subGrid + sc;
                    isDark = portraitDarkMap[pr * mapSize + pc] === 1;
                  }

                  if (isDark) {
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(
                      baseX + sc * subCellPx,
                      baseY + sr * subCellPx,
                      subCellPx,
                      subCellPx
                    );
                  }
                }
              }
            }
          }
        }

        return canvas;
      }

      /**
       * Copia el lienzo de exportación al lienzo visible en la interfaz.
       */

function verifyQrCanvasLocally(canvas, expectedUrl) {

  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const fullData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const fullResult = jsQR(fullData.data, fullData.width, fullData.height, { inversionAttempts: "dontInvert" });

  const midCanvas = document.createElement("canvas"); midCanvas.width = 640; midCanvas.height = 640;

  const midCtx = midCanvas.getContext("2d", { willReadFrequently: true }); midCtx.imageSmoothingEnabled = true;

  midCtx.drawImage(canvas, 0, 0, 640, 640);

  const midData = midCtx.getImageData(0, 0, 640, 640);

  const midResult = jsQR(midData.data, midData.width, midData.height, { inversionAttempts: "dontInvert" });

  return { verified: Boolean(fullResult && fullResult.data === expectedUrl), robustAtMidRes: Boolean(midResult && midResult.data === expectedUrl), decodedText: fullResult ? fullResult.data : null };

}

function generate(url, img, style, fidelity, colorMode) {

  const qrData = buildStandardQrMatrix(url);

  const artisticCanvas = renderArtisticQrCanvas(qrData, img, style, fidelity, colorMode);

  const standardCanvas = renderStandardQrCanvas(qrData, artisticCanvas.width);

  return { qrData, artisticCanvas, standardCanvas, verification: verifyQrCanvasLocally(artisticCanvas, url) };

}

return { validateUrl, generate };

}