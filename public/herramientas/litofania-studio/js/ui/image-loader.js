// Lectura de un archivo local hacia el motor de imagen. La foto no sale del equipo.
import { checkImage, IMAGE_LIMITS } from '../image/validate.js';

const FAILED = 'No se pudo leer la imagen. Prueba con otro archivo.';

export async function loadImageFile(engine, file, onDone, onError) {
  let url = null;
  try {
    // El tamaño se comprueba antes de leer el contenido
    const head = file.size > IMAGE_LIMITS.bytes ? new Uint8Array(0) : new Uint8Array(await file.arrayBuffer());
    const check = checkImage(head, file.size);
    if (!check.ok) return onError?.(check.error);
    url = URL.createObjectURL(new Blob([head], { type: check.type }));
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    engine.rawCanvas.width = Math.max(64, Math.round(img.width * scale));
    engine.rawCanvas.height = Math.max(64, Math.round(img.height * scale));
    const rCtx = engine.rawCanvas.getContext('2d');
    rCtx.imageSmoothingEnabled = true;
    rCtx.imageSmoothingQuality = 'high';
    rCtx.drawImage(img, 0, 0, engine.rawCanvas.width, engine.rawCanvas.height);
    engine.process();
    onDone?.();
  } catch {
    onError?.(FAILED);
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
