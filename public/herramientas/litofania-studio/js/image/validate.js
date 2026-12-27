// Comprobación de la imagen ANTES de decodificarla: tipo y dimensiones salen del contenido. No usa el DOM.
export const IMAGE_LIMITS = { bytes: 25 * 1024 * 1024, pixels: 64e6, side: 12000 };

const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

export function inspectImage(b) {
  if (!b || b.length < 16) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && ascii(b, 12, 4) === 'IHDR') {
    return { type: 'image/png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    // Recorre los segmentos hasta el que declara el tamaño (SOFn)
    for (let at = 2; at + 9 < b.length;) {
      if (b[at] !== 0xff) return null;
      const marker = b[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: 'image/jpeg', width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
      }
      at += marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8) ? 2 : 2 + view.getUint16(at + 2);
    }
    return null;
  }
  if (b.length >= 30 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const kind = ascii(b, 12, 4), u24 = at => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
    if (kind === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return { type: 'image/webp', width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (kind === 'VP8L' && b[20] === 0x2f) { const v = view.getUint32(21, true); return { type: 'image/webp', width: (v & 0x3fff) + 1, height: ((v >>> 14) & 0x3fff) + 1 }; }
    if (kind === 'VP8X') return { type: 'image/webp', width: u24(24) + 1, height: u24(27) + 1 };
  }
  return null;
}

// head: bytes del archivo; size: tamaño total en bytes.
export function checkImage(head, size) {
  if (size > IMAGE_LIMITS.bytes) return { ok: false, error: `La imagen pesa más de ${IMAGE_LIMITS.bytes / 1024 / 1024} MB. Usa una versión más ligera.` };
  const info = inspectImage(head);
  if (!info) return { ok: false, error: 'Ese archivo no es una imagen JPG, PNG o WebP válida. Elige otra.' };
  const { width, height } = info;
  if (!width || !height) return { ok: false, error: 'No se pudo leer el tamaño de la imagen. Prueba con otro archivo.' };
  if (width > IMAGE_LIMITS.side || height > IMAGE_LIMITS.side || width * height > IMAGE_LIMITS.pixels) return { ok: false, error: `La imagen es demasiado grande (${width} × ${height} px). Redúcela antes de cargarla.` };
  return { ok: true, ...info };
}
