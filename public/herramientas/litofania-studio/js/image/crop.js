// Recorte proporcional: la mayor zona de la foto con la proporción de la pieza (sin estirar).
// zoom reduce la zona; cropX / cropY (-100..100) la desplazan sin salir de la foto.
export function computeCrop({ rawW, rawH, aspect, zoom = 1, cropX = 0, cropY = 0 }) {
  const baseW = Math.min(rawW, rawH * aspect);
  const sw = baseW / zoom;
  const sh = baseW / aspect / zoom;
  const sx = Math.max(0, Math.min(rawW - sw, (rawW - sw) * 0.5 + (cropX / 100) * rawW * 0.4));
  const sy = Math.max(0, Math.min(rawH - sh, (rawH - sh) * 0.5 + (cropY / 100) * rawH * 0.4));
  return { sx, sy, sw, sh };
}
