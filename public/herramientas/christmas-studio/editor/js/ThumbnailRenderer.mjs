import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  sRGBEncoding,
  Vector3,
  WebGLRenderer,
} from '../vendor/three/build/three.module.js';

const THUMBNAIL_SIZE = 512;

/** Render the exact exported component positions to a transparent package preview. */
export async function renderModelThumbnail(parts, boundsMm) {
  const started = performance.now();
  if (typeof OffscreenCanvas !== 'function') throw new Error('Este navegador no permite generar la miniatura transparente del 3MF.');
  if (!Array.isArray(parts) || !parts.length || !boundsMm?.min || !boundsMm?.max) throw new TypeError('No hay geometría válida para la miniatura 3MF.');

  const canvas = new OffscreenCanvas(THUMBNAIL_SIZE, THUMBNAIL_SIZE);
  const scene = new Scene();
  const center = new Vector3(...boundsMm.min.map((v, index) => (v + boundsMm.max[index]) / 2));
  const dimensions = boundsMm.max.map((value, index) => value - boundsMm.min[index]);
  const radius = Math.max(1, Math.hypot(...dimensions) / 2);
  const camera = new PerspectiveCamera(32, 1, Math.max(0.1, radius / 1000), radius * 8);
  camera.up.set(0, 1, 0);
  const direction = new Vector3(0.2, -0.38, 0.9).normalize();
  const distance = radius / Math.sin((camera.fov * Math.PI / 180) / 2) * 1.08;
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.lookAt(center);
  camera.updateProjectionMatrix();

  scene.add(new AmbientLight(0xffffff, 0.2));
  scene.add(new HemisphereLight(0xfff8ec, 0x424242, 0.25));
  const key = new DirectionalLight(0xffffff, 0.8);
  key.position.copy(center).add(new Vector3(-radius * 0.65, radius * 0.8, radius * 1.3));
  scene.add(key);
  const fill = new DirectionalLight(0xffffff, 0.15);
  fill.position.copy(center).add(new Vector3(radius, -radius * 0.6, radius * 0.75));
  scene.add(fill);

  const geometries = [];
  const materials = [];
  let renderer;
  try {
    for (const part of parts) {
      if (!(part.positions instanceof Float32Array) || part.positions.length < 9 || part.positions.length % 9 !== 0) {
        throw new TypeError(`La geometría de ${part.name || 'un componente'} no es válida para la miniatura.`);
      }
      if (!/^#[0-9a-f]{6}$/i.test(part.color)) throw new TypeError(`El color de ${part.name || 'un componente'} no es válido.`);
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(part.positions, 3));
      geometry.computeVertexNormals();
      const material = new MeshStandardMaterial({ color: part.color, roughness: 0.68, metalness: 0.02 });
      // This bundled Three.js predates ColorManagement defaults; convert the UI's
      // digital sRGB swatch before outputEncoding performs the inverse conversion.
      material.color.convertSRGBToLinear();
      geometries.push(geometry);
      materials.push(material);
      scene.add(new Mesh(geometry, material));
    }

    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, false);
    renderer.outputEncoding = sRGBEncoding;
    renderer.toneMapping = NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    if (blob.type !== 'image/png') throw new Error('El navegador no pudo codificar la miniatura como PNG.');
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    if (pngBytes.length < 100) throw new Error('La miniatura PNG generada está vacía.');
    return { pngBytes, renderTimeMs: performance.now() - started };
  } finally {
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    canvas.width = 1;
    canvas.height = 1;
  }
}
