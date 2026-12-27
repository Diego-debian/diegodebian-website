// Codificador PNG RGB de 8 bits. No usa el DOM ni canvas.
import { crc32, pipe } from './zip.js';

export async function encodePNG(width, height, rgb) {
  const raw = new Uint8Array((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  const idat = await pipe(raw, new CompressionStream('deflate')); // formato zlib
  const header = new Uint8Array(13), h = new DataView(header.buffer);
  h.setUint32(0, width); h.setUint32(4, height);
  header[8] = 8; header[9] = 2;
  const chunk = (type, data) => {
    const c = new Uint8Array(data.length + 12), d = new DataView(c.buffer);
    d.setUint32(0, data.length);
    c.set(new TextEncoder().encode(type), 4);
    c.set(data, 8);
    d.setUint32(data.length + 8, crc32(c.subarray(4, data.length + 8)));
    return c;
  };
  return new Uint8Array(await new Blob([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))
  ]).arrayBuffer());
}
