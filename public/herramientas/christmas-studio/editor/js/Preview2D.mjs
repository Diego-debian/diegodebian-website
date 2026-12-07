// Vista frontal SVG a partir de los polígonos exactos de cada grupo de material (mm, Y hacia arriba).
const NS = 'http://www.w3.org/2000/svg';
const ORDER = ['base', 'deco1', 'deco2', 'text'];
const FILL = 1.48; // mismo encuadre que la cámara frontal del visor 3D

export function createPreview2D(stage) {
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'preview-2d';
  svg.setAttribute('aria-label', 'Vista frontal del adorno');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const paths = {};
  for (const id of ORDER) {
    const path = document.createElementNS(NS, 'path');
    path.dataset.group = id;
    paths[id] = path;
    svg.append(path);
  }
  stage.append(svg);
  return Object.freeze({
    draw({ groups, bounds }) {
      for (const id of ORDER) {
        paths[id].setAttribute('d', (groups[id] || []).map(loop => 'M' + loop.map(p => p[0].toFixed(3) + ' ' + (-p[1]).toFixed(3)).join('L') + 'Z').join(''));
      }
      const w = bounds.max[0] - bounds.min[0], h = bounds.max[1] - bounds.min[1];
      const size = Math.max(w, h) * FILL;
      svg.setAttribute('viewBox', [(bounds.min[0] + bounds.max[0]) / 2 - size / 2, -(bounds.min[1] + bounds.max[1]) / 2 - size / 2, size, size].join(' '));
    },
    setColors(colors) { for (const id of ORDER) paths[id].setAttribute('fill', colors[id]); },
    setVisible(visible) { svg.style.display = visible ? 'block' : 'none'; },
    setOutdated(outdated) { svg.style.opacity = outdated ? '.4' : '1'; },
    clear() { for (const id of ORDER) paths[id].setAttribute('d', ''); },
  });
}
