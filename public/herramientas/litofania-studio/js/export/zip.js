// ZIP mínimo (sin ZIP64): métodos 0 (sin comprimir) y 8 (Deflate), como exige OPC/3MF.
// Usa CompressionStream, disponible en navegadores actuales y Node 18+. No usa el DOM.

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

export function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function pipe(data, stream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

const concat = chunks => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
};

// Fecha fija (1980-01-01): la misma pieza produce el mismo archivo.
const DOS_DATE = 0x21;

// Solo rutas relativas ASCII, sin "..", barras invertidas, unidades ni segmentos vacíos.
export function assertSafeName(name) {
  const ok = typeof name === 'string' && name.length <= 120 && /^[\w.\[\] -]+(\/[\w.\[\] -]+)*$/.test(name) && !name.split('/').some(s => s === '.' || s === '..');
  if (!ok) throw new Error('Nombre de archivo no permitido dentro del ZIP');
}

// files: [{ name (ASCII), data: Uint8Array, store?: boolean }]
export async function createZip(files) {
  const local = [], central = [];
  let offset = 0;
  for (const f of files) {
    assertSafeName(f.name);
    const name = new TextEncoder().encode(f.name);
    const body = f.store ? f.data : await pipe(f.data, new CompressionStream('deflate-raw'));
    const method = f.store ? 0 : 8, crc = crc32(f.data);
    const head = (size, signature, at) => {
      const h = new Uint8Array(size + name.length), d = new DataView(h.buffer);
      d.setUint32(0, signature, true);
      d.setUint16(at, 20, true);               // versión necesaria
      d.setUint16(at + 4, method, true);
      d.setUint16(at + 8, DOS_DATE, true);
      d.setUint32(at + 10, crc, true);
      d.setUint32(at + 14, body.length, true);
      d.setUint32(at + 18, f.data.length, true);
      d.setUint16(at + 22, name.length, true);
      h.set(name, size);
      return { h, d };
    };
    const lh = head(30, 0x04034b50, 4);
    const ch = head(46, 0x02014b50, 6);
    ch.d.setUint16(4, 20, true);
    ch.d.setUint32(42, offset, true);
    local.push(lh.h, body);
    central.push(ch.h);
    offset += lh.h.length + body.length;
  }
  const dir = concat(central);
  const end = new Uint8Array(22), d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(8, files.length, true);
  d.setUint16(10, files.length, true);
  d.setUint32(12, dir.length, true);
  d.setUint32(16, offset, true);
  return concat([...local, dir, end]);
}

// Lectura de ZIP generados por createZip; verifica CRC y tamaños. Usado por las pruebas.
export async function readZip(zip) {
  const d = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  if (d.getUint32(end, true) !== 0x06054b50) throw new Error('ZIP sin directorio final');
  const entries = [];
  let at = d.getUint32(end + 16, true);
  for (let i = 0; i < d.getUint16(end + 10, true); i++) {
    const method = d.getUint16(at + 10, true), crc = d.getUint32(at + 16, true);
    const csize = d.getUint32(at + 20, true), usize = d.getUint32(at + 24, true);
    const nlen = d.getUint16(at + 28, true), lo = d.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nlen));
    const start = lo + 30 + d.getUint16(lo + 26, true) + d.getUint16(lo + 28, true);
    const body = zip.slice(start, start + csize);
    const data = method === 8 ? await pipe(body, new DecompressionStream('deflate-raw')) : body;
    if (data.length !== usize || crc32(data) !== crc) throw new Error('ZIP dañado: ' + name);
    entries.push({ name, method, data });
    at += 46 + nlen + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
  }
  return entries;
}
