const THREE = await import(typeof window === 'undefined'
  ? '../vendor/three/build/three.module.js'
  : '../vendor/three/build/three.module.js');

function polygon(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return shape;
}

function circlePath(x, y, radius, clockwise = false) {
  const path = new THREE.Path();
  path.absarc(x, y, radius, 0, Math.PI * 2, clockwise);
  return path;
}

function circleShape(x, y, radius) {
  const shape = new THREE.Shape();
  shape.absarc(x, y, radius, 0, Math.PI * 2, false);
  return shape;
}

function roundedRect(cx, cy, width, height, radius = 1) {
  const shape = new THREE.Shape();
  const x = cx - width / 2, y = cy - height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  shape.moveTo(x + r, y); shape.lineTo(x + width - r, y); shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r); shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y); shape.closePath();
  return shape;
}

function tree(cx, bottom, height, width) {
  const levels = [
    [0, height], [-width * .23, height * .69], [-width * .09, height * .69], [-width * .36, height * .43], [-width * .21, height * .43],
    [-width * .49, height * .15], [-width * .25, height * .15], [-width * .25, 0], [width * .25, 0], [width * .25, height * .15],
    [width * .49, height * .15], [width * .21, height * .43], [width * .36, height * .43], [width * .09, height * .69], [width * .23, height * .69],
  ];
  return polygon(levels.map(([x, y]) => [cx + x, bottom + y]));
}

function house() {
  const shape = polygon([
    [-13.3, 10.4], [13.3, 10.4], [13.3, 19.6], [9.2, 19.6], [0, 28.7], [-13.3, 19.6],
  ]);
  shape.holes.push(roundedRect(-5.2, 17.0, 4.2, 4.2, .45).getPoints(8).reduce((path, p, i, points) => {
    if (i === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y);
    if (i === points.length - 1) path.closePath(); return path;
  }, new THREE.Path()));
  shape.holes.push(roundedRect(5.2, 17.0, 4.2, 4.2, .45).getPoints(8).reduce((path, p, i, points) => {
    if (i === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y);
    if (i === points.length - 1) path.closePath(); return path;
  }, new THREE.Path()));
  shape.holes.push(roundedRect(0, 13.1, 4.6, 5.3, .45).getPoints(8).reduce((path, p, i, points) => {
    if (i === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y);
    if (i === points.length - 1) path.closePath(); return path;
  }, new THREE.Path()));
  return shape;
}

function roof() {
  const shape = polygon([[-15.3, 18.2], [0, 30.1], [15.3, 18.2], [13.7, 16.2], [0, 26.7], [-13.7, 16.2]]);
  return shape;
}

function landscape() {
  const shape = new THREE.Shape();
  shape.moveTo(-23.1, -30.2); shape.quadraticCurveTo(-18.1, -28.5, -12, -29.7);
  shape.quadraticCurveTo(-5.8, -31.0, 0, -29.8); shape.quadraticCurveTo(7.7, -28.2, 14, -29.6);
  shape.quadraticCurveTo(19.5, -30.8, 23.1, -30.1); shape.lineTo(22.4, -32.6);
  shape.quadraticCurveTo(0, -35.0, -22.4, -32.6); shape.closePath();
  return shape;
}

export function makeTextShapes(name, size, fontData, offsetY = 0) {
  const font = new THREE.FontLoader().parse(fontData), contours = [];
  let cursor = 0;
  const scale = size / font.data.resolution;
  for (const char of [...name]) {
    const glyph = font.data.glyphs[char];
    if (!glyph) throw new RangeError(`La fuente no contiene ${char}.`);
    for (const shape of font.generateShapes(char, size)) {
      const extracted = shape.extractPoints(32);
      for (const loop of [extracted.shape, ...extracted.holes]) contours.push(loop.map(p => [p.x + cursor, p.y]));
    }
    cursor += glyph.ha * scale + .15;
  }
  const points = contours.flat();
  const bounds = points.reduce((b, p) => ({ minX: Math.min(b.minX, p[0]), minY: Math.min(b.minY, p[1]), maxX: Math.max(b.maxX, p[0]), maxY: Math.max(b.maxY, p[1]) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
  const cx = (bounds.minX + bounds.maxX) / 2, cy = (bounds.minY + bounds.maxY) / 2;
  return contours.map(loop => polygon(loop.map(([x, y]) => [x - cx, y - cy + offsetY])));
}

function shapePath(shape) {
  const extracted = shape.extractPoints(64), loops = [extracted.shape, ...extracted.holes];
  return loops.map(loop => {
    if (!loop.length) return '';
    return `M${loop.map(p => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join('L')}Z`;
  }).join('');
}

export function createVilla(width, height, name, fontData, textSize = 8.5) {
  const base = circleShape(0, -4, 39.2);
  base.holes.push(circlePath(0, -4, 34.2, true));

  const handle = circleShape(0, 40, 7.25);
  handle.holes.push(circlePath(0, 40, 3.25, true));
  const neck = roundedRect(0, 32.5, 6.8, 7.3, 1.1);
  const band = roundedRect(0, 0, 57, 16, 2.0);
  const houseShape = house();
  const roofShape = roof();
  const treeLeft = tree(-21, 10.2, 14.2, 9.4), treeRight = tree(21, 10.2, 14.2, 9.4);
  const lowerLeft = tree(-12, -30.8, 12.8, 8.2), lowerRight = tree(12, -30.8, 12.8, 8.2);
  const snowLine = landscape();
  const support = [
    handle, neck, band,
    roundedRect(-31.1, 0, 9.2, 1.7, .7), roundedRect(31.1, 0, 9.2, 1.7, .7),
    roundedRect(0, 9.8, 62.5, 1.9, .75),
    houseShape, roofShape, roundedRect(8.1, 25.4, 3.1, 6.1, .55),
    treeLeft, treeRight, snowLine, lowerLeft, lowerRight,
  ];
  const colorBand = roundedRect(0, 0, 53.5, 16, 1.5);
  const roofAccent = polygon([[-9.5, 20.5], [0, 26.2], [9.5, 20.5]]);
  const deco1 = [colorBand];
  const deco2 = [roofAccent, tree(-21, 12.1, 11.2, 7.0), tree(21, 12.1, 11.2, 7.0), tree(-12, -28.8, 9.2, 6.0), tree(12, -28.8, 9.2, 6.0)];
  const textOffsetY = 0;
  const textShapes = fontData ? makeTextShapes(name, textSize, fontData, textOffsetY) : [];
  const raw = {
    base, baseRail: support, deco1, deco2, centralBand: colorBand,
    defaultTextOffset: { x: 0, y: textOffsetY / height },
    defaultHoleNorm: { x: 0, y: 40 / height },
    customComposition: true,
  };
  const svg = { base: [base, ...support], deco1, deco2, text: textShapes };
  return { raw, svg, textShapes, meta: { width, height, textSize, profileNames: ['marco circular', 'anillo integrado', 'franja central', 'casa', 'cuatro árboles', 'paisaje abierto'] }, path: shapePath };
}

export { shapePath };
