import { FontLoader } from '../vendor/three/build/three.module.js';
import { AppConfig } from './AppConfig.mjs';

// 8 tramos por curva: desviación máxima 0,0077 mm a 12 mm de letra (antes 32, unos 72.000 triángulos por texto).
const TEXT_CURVE_DIVISIONS = 8;

const FONT_FILES = Object.freeze({
  droid_sans_bold: '../assets/fonts-json/droid_sans_bold.typeface.json',
  droid_serif_bold: '../assets/fonts-json/droid_serif_bold.typeface.json',
});

export async function createFontManager(CrossSection) {
  const loader = new FontLoader();
  const entries = await Promise.all(Object.entries(FONT_FILES).map(async ([id, path]) => {
    const url = new URL(path, import.meta.url);
    let data;
    if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
      const { readFile } = await import('node:fs/promises');
      data = JSON.parse(await readFile(url, 'utf8'));
    } else {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`No se pudo cargar la fuente local ${id}: HTTP ${response.status}.`);
      data = await response.json();
    }
    if (!data || typeof data.glyphs !== 'object' || !Number.isFinite(data.resolution)) throw new TypeError(`Archivo de fuente inválido: ${id}.`);
    return [id, loader.parse(data)];
  }));
  const fonts = Object.fromEntries(entries);

  function lineProfile(text, size, fontId, x, y, letterSpacing = 0) {
    const font = fonts[fontId];
    if (!font) throw new RangeError(`Tipografía no disponible: ${fontId}.`);
    const chars = [...text];
    if (chars.length > AppConfig.limits.messageLength) throw new RangeError('El texto es demasiado largo.');
    for (const char of chars) if (!font.data.glyphs[char]) throw new RangeError(`La fuente no contiene el carácter ${JSON.stringify(char)}.`);
    const contours = [];
    let cursor = 0;
    const scale = size / font.data.resolution;
    for (const char of chars) {
      const shapes = font.generateShapes(char, size);
      for (const shape of shapes) {
        const extracted = shape.extractPoints(TEXT_CURVE_DIVISIONS);
        for (const loop of [extracted.shape, ...extracted.holes]) contours.push(loop.map(point => [point.x + cursor, point.y]));
      }
      cursor += font.data.glyphs[char].ha * scale + letterSpacing;
    }
    if (!contours.length) throw new RangeError('El texto no produjo contornos.');
    const points = contours.flat();
    const bounds = points.reduce((b, p) => ({ minX: Math.min(b.minX,p[0]), minY: Math.min(b.minY,p[1]), maxX: Math.max(b.maxX,p[0]), maxY: Math.max(b.maxY,p[1]) }), { minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity });
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    const centered = contours.map(loop => loop.map(([px,py]) => [px-cx+x,py-cy+y]));
    const profile = new CrossSection(centered, 'EvenOdd');
    return { profile, boundsMm: { width: bounds.maxX-bounds.minX, height: bounds.maxY-bounds.minY } };
  }

  return Object.freeze({
    list: () => Object.keys(fonts),
    measure(text, size, fontId) { const item = lineProfile(text,size,fontId,0,0); const bounds=item.boundsMm; item.profile.delete(); return bounds; },
    lineProfile,
    buildMessage(lines, { width, height, fontId, textSize, offsetY = 0, letterSpacing = 0 }) {
      const active = lines.filter(line => line.text.trim());
      if (!active.length) return { profile: null, lines: [] };
      const sizes = active.map((line, i) => line.kind === 'name' ? textSize : line.kind === 'year' ? textSize * 0.68 : textSize * 0.56);
      const gap = Math.max(1.2, textSize * 0.18);
      const totalHeight = sizes.reduce((a,b)=>a+b,0) + gap * Math.max(0,sizes.length-1);
      if (totalHeight > height * 0.58) throw new RangeError('Nombre, año y mensaje no caben juntos; reduce el tamaño o quita una línea.');
      let y = offsetY + totalHeight / 2;
      let combined = null;
      const measured = [];
      try {
        for (let i=0;i<active.length;i++) {
          const size=sizes[i], centerY=y-size/2;
          const item=lineProfile(active[i].text,size,fontId,0,centerY,letterSpacing);
          if (item.boundsMm.width > width * 0.84) { item.profile.delete(); throw new RangeError(`${active[i].kind} no cabe en el ancho útil.`); }
          measured.push({ kind: active[i].kind, boundsMm: item.boundsMm, y:centerY, sizeMm:size });
          if (!combined) combined = item.profile;
          else { const merged = combined.add(item.profile); combined.delete(); item.profile.delete(); combined = merged; }
          y -= size + gap;
        }
        return { profile: combined, lines: measured };
      } catch (error) { combined?.delete(); throw error; }
    },
  });
}
