// Procesado de imagen. No usa el DOM: el canvas se inyecta con createCanvas().
// Lee state.image y state.litho.
import { computeCrop } from './crop.js';

export function createImageEngine({ state, createCanvas }) {
  const ImageEngine = {
    rawCanvas: createCanvas(),
    procCanvas: createCanvas(),
    intensityMap: null,
    resW: 180,
    resH: 148,

    applyUnsharpMask(lumArr, w, h, amount) {
      if (amount <= 0) return lumArr;
      const out = new Float32Array(lumArr.length);
      const k = amount * 1.35;
      for (let y = 0; y < h; y++) {
        const ym = Math.max(0, y - 1) * w;
        const y0 = y * w;
        const yp = Math.min(h - 1, y + 1) * w;
        for (let x = 0; x < w; x++) {
          const xm = Math.max(0, x - 1);
          const xp = Math.min(w - 1, x + 1);
          const center = lumArr[y0 + x];
          const blur = (
            lumArr[ym + xm] + lumArr[ym + x] + lumArr[ym + xp] +
            lumArr[y0 + xm] + center + lumArr[y0 + xp] +
            lumArr[yp + xm] + lumArr[yp + x] + lumArr[yp + xp]
          ) / 9;
          out[y0 + x] = Math.max(0, Math.min(1, center + (center - blur) * k));
        }
      }
      return out;
    },

    processCanvasAt(targetCanvas, targetW, targetH) {
      const cfg = state.image;
      targetCanvas.width = targetW;
      targetCanvas.height = targetH;
      const ctx = targetCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const { sx, sy, sw, sh } = computeCrop({
        rawW: this.rawCanvas.width, rawH: this.rawCanvas.height,
        aspect: state.litho.width / state.litho.height,
        zoom: cfg.cropZoom, cropX: cfg.cropX, cropY: cfg.cropY
      });

      // La transparencia se compone sobre blanco (espesor mínimo), no sobre negro
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(this.rawCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);

      const imgData = ctx.getImageData(0, 0, targetW, targetH);
      const d = imgData.data;
      const len = targetW * targetH;
      let map = new Float32Array(len);
      const contrastFactor = (259 * (cfg.contrast + 255)) / (255 * (259 - cfg.contrast));

      for (let i = 0; i < len; i++) {
        const idx = i * 4;
        const r = d[idx], g = d[idx + 1], b = d[idx + 2];
        let lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lum = contrastFactor * (lum - 128) + 128 + cfg.brightness;
        let norm = Math.max(0, Math.min(1, lum / 255));
        norm = Math.pow(norm, 1 / Math.max(0.2, cfg.gamma));
        if (cfg.invert) norm = 1 - norm;
        map[i] = norm;
      }

      if (cfg.sharpness > 0) {
        map = this.applyUnsharpMask(map, targetW, targetH, cfg.sharpness / 100);
      }

      for (let i = 0; i < len; i++) {
        const idx = i * 4;
        const v = Math.round(map[i] * 255);
        if (cfg.grayscale) {
          d[idx] = d[idx + 1] = d[idx + 2] = v;
        } else {
          d[idx] = Math.max(0, Math.min(255, contrastFactor * (d[idx] - 128) + 128 + cfg.brightness));
          d[idx + 1] = Math.max(0, Math.min(255, contrastFactor * (d[idx + 1] - 128) + 128 + cfg.brightness));
          d[idx + 2] = Math.max(0, Math.min(255, contrastFactor * (d[idx + 2] - 128) + 128 + cfg.brightness));
        }
        d[idx + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      return map;
    },

    process() {
      const cfg = state.image;
      const aspect = Math.max(0.4, Math.min(2.5, state.litho.width / Math.max(10, state.litho.height)));
      this.resW = Math.max(48, Math.min(360, Math.round(cfg.resolution)));
      this.resH = Math.max(36, Math.min(360, Math.round(this.resW / aspect)));

      // Mapa de intensidad que define el espesor de la malla
      this.intensityMap = this.processCanvasAt(this.procCanvas, this.resW, this.resH);
    },

    // Bilinear interpolation prevents stair-stepping on smooth 3D relief meshes
    sampleIntensity(u, v) {
      if (!this.intensityMap) return 0.5;
      const uu = Math.max(0, Math.min(1, state.litho.flipH ? (1 - u) : u));
      const vv = Math.max(0, Math.min(1, state.litho.flipV ? v : (1 - v)));
      const fx = uu * (this.resW - 1);
      const fy = vv * (this.resH - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(this.resW - 1, x0 + 1);
      const y1 = Math.min(this.resH - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;

      const i00 = this.intensityMap[y0 * this.resW + x0];
      const i10 = this.intensityMap[y0 * this.resW + x1];
      const i01 = this.intensityMap[y1 * this.resW + x0];
      const i11 = this.intensityMap[y1 * this.resW + x1];

      const top = i00 + (i10 - i00) * tx;
      const bot = i01 + (i11 - i01) * tx;
      return top + (bot - top) * ty;
    }
  };

  return ImageEngine;
}
