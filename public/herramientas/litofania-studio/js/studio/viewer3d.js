// Visor de varias piezas. Muestra las mallas que se exportan. Z arriba; el frente mira a -Y.
const COLOURS = {
  body: 0xd9d6cc, cover: 0x9fb2c4, lid: 0xc7c2b4, tray: 0x00a5ba, diffuser: 0xf5f4ef,
  keyPlaced: 0xa020c0, switch: 0xb0455a, strips: 0xffd27a, usb: 0x2f7d4f, plate: 0xf1e6d2
};
export const VIEWS = {
  home: [0.6, 0.35], front: [0, 0], back: [Math.PI, 0], left: [-Math.PI / 2, 0], right: [Math.PI / 2, 0], inside: [0.35, 0.95],
  faceBack: [Math.PI + 0.3, 0.25], faceLeft: [-Math.PI / 2 - 0.3, 0.25], faceRight: [Math.PI / 2 + 0.3, 0.25], faceBottom: [0.3, -1.15], faceTop: [0.3, 1.15],
  open: [0.6, 0.5], half: [0.45, 0.3]
};

export function createViewer({ THREE, canvas, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 6000);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a2430, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.55);
  camera.add(sun);
  sun.position.set(-0.4, 0.6, 1);
  sun.target.position.set(0, 0, -1);
  camera.add(sun.target);
  scene.add(camera);

  const glow = new THREE.ShaderMaterial({
    uniforms: { uMu: { value: 0.92 }, uThin: { value: 0.8 }, uThick: { value: 2.5 }, uLit: { value: 1 } },
    vertexShader: `attribute float aThickness; varying float vT; varying vec3 vN;
      void main(){ vT = aThickness; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uMu, uThin, uThick, uLit; varying float vT; varying vec3 vN;
      void main(){
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        if (vT < 0.05) { gl_FragColor = vec4(vec3(0.62, 0.6, 0.56) * (0.4 + 0.6 * abs(n.z)), 1.0); return; }
        if (uLit > 0.5) {
          float a = exp(-uMu * uThin), b = exp(-uMu * uThick);
          float k = sqrt(clamp((exp(-uMu * vT) - b) / (a - b), 0.0, 1.0));
          gl_FragColor = vec4((vec3(18.0, 14.0, 10.0) + vec3(237.0, 232.0, 214.0) * k) / 255.0 * mix(0.6, 1.0, abs(n.z)), 1.0);
        } else {
          float l = max(dot(n, normalize(vec3(-0.55, 0.65, 0.52))), 0.0);
          gl_FragColor = vec4(vec3(0.96, 0.95, 0.93) * (0.18 + 0.8 * l), 1.0);
        }
      }`,
    side: THREE.DoubleSide
  });

  const group = new THREE.Group();
  scene.add(group);
  const view = { theta: VIEWS.home[0], phi: VIEWS.home[1], zoom: 1 };
  let centre = new THREE.Vector3(), radius = 100, items = [], selected = null, frameKey = '';

  function render() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = radius * 1.08 / half / Math.min(1, camera.aspect) / view.zoom;
    camera.position.set(Math.sin(view.theta) * Math.cos(view.phi), -Math.cos(view.theta) * Math.cos(view.phi), Math.sin(view.phi)).multiplyScalar(dist).add(centre);
    camera.lookAt(centre);
    renderer.render(scene, camera);
    canvas.dataset.view = `${view.theta.toFixed(3)} ${view.phi.toFixed(3)} ${view.zoom.toFixed(3)}`;
  }

  function change({ theta = 0, phi = 0, zoom = 1 }) {
    view.theta += theta;
    view.phi = Math.max(-1.45, Math.min(1.45, view.phi + phi));
    view.zoom = Math.max(0.5, Math.min(5, view.zoom * zoom));
    render();
  }

  function toGeometry({ vertices, triangles }) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(triangles.length * 3);
    triangles.forEach((v, i) => pos.set(vertices.slice(3 * v, 3 * v + 3), 3 * i));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals(); // sin índice: caras planas
    return g;
  }

  const dark = colour => { const c = new THREE.Color(colour); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b < 0.35; };
  const edgeColour = colour => (dark(colour) ? 0x8b98a6 : 0x101820);

  // entries: [{ name, colour?, mesh | geometry, offset?: [x,y,z], thickness?: fn(x,y,z), glow?: bool }]
  function show(entries, { key, look } = {}) {
    for (const item of items) {
      group.remove(item.object);
      item.object.traverse(o => {
        if (o.geometry && o.userData.own) o.geometry.dispose();
        if (o.material && o.material !== glow) o.material.dispose();
      });
    }
    items = entries.map(entry => {
      const own = !entry.geometry;
      const geometry = entry.geometry || toGeometry(entry.mesh);
      if (entry.thickness) {
        const p = geometry.attributes.position.array;
        const t = new Float32Array(p.length / 3);
        for (let i = 0; i < t.length; i++) t[i] = entry.thickness(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
        geometry.setAttribute('aThickness', new THREE.BufferAttribute(t, 1));
      }
      const material = entry.glow ? glow : new THREE.MeshLambertMaterial({ color: entry.colour ?? COLOURS[entry.name] ?? 0xcccccc, side: THREE.DoubleSide });
      if (entry.opacity) Object.assign(material, { transparent: true, opacity: entry.opacity, depthWrite: false });
      const object = new THREE.Mesh(geometry, material);
      object.userData = { name: entry.name, own };
      if (!entry.glow) {
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), new THREE.LineBasicMaterial({ color: edgeColour(material.color.getHex()), transparent: true, opacity: 0.55 }));
        edges.userData = { own: true };
        object.add(edges);
      }
      if (entry.matrix) object.applyMatrix4(entry.matrix);
      if (entry.offset) object.position.add(new THREE.Vector3(...entry.offset));
      group.add(object);
      return { name: entry.name, object, rest: object.position.clone().sub(new THREE.Vector3(...(entry.offset || [0, 0, 0]))) };
    });
    if (key !== frameKey) { // reencuadra solo cuando cambia lo que se mira
      frameKey = key;
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      box.getCenter(centre);
      radius = box.getSize(new THREE.Vector3()).length() / 2 || 100;
      view.zoom = 1;
      if (look) [view.theta, view.phi] = VIEWS[look];
    }
    highlight(selected);
    paint({});
  }

  function highlight(name) {
    selected = name;
    for (const item of items) item.object.material.emissive?.setHex(item.name === name ? 0x5a0a2a : 0x000000);
  }

  // Cambia el color de piezas ya creadas, sin reconstruir mallas
  function paint(colours) {
    for (const item of items) {
      const colour = colours[item.name];
      if (!colour) continue;
      item.object.material.color.set(colour);
      item.object.children.forEach(edges => edges.material.color.setHex(edgeColour(colour)));
    }
    canvas.dataset.colours = items.filter(i => i.object.material.color).map(i => `${i.name}:#${i.object.material.color.getHexString()}`).join(' ');
    render();
  }

  // Recoloca piezas ya creadas (para animar la tapa y la lámina sin reconstruir mallas)
  function move(offsets) {
    for (const item of items) if (offsets[item.name]) item.object.position.copy(item.rest).add(new THREE.Vector3(...offsets[item.name]));
    render();
  }

  // Quita todas las piezas y libera sus mallas
  function clear() {
    selected = null;
    show([]);
    frameKey = '';
  }

  const pointers = new Map();
  let travelled = 0;
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); travelled = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    travelled += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
    if (pointers.size === 1) {
      change({ theta: -(e.clientX - p.x) * 0.008, phi: (e.clientY - p.y) * 0.008 });
      p.x = e.clientX; p.y = e.clientY;
    } else {
      const before = spread();
      p.x = e.clientX; p.y = e.clientY;
      if (before > 0) change({ zoom: spread() / before });
    }
  });
  canvas.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId);
    if (travelled > 6) return;
    const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const hit = ray.intersectObjects(items.filter(i => i.object.visible).map(i => i.object), false)[0];
    if (hit) onPick?.(hit.object.userData.name, hit.face.normal.clone().transformDirection(hit.object.matrixWorld));
  });
  canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); change({ zoom: Math.exp(-e.deltaY * 0.001) }); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const action = { ArrowLeft: { theta: -0.3 }, ArrowRight: { theta: 0.3 }, ArrowUp: { phi: 0.2 }, ArrowDown: { phi: -0.2 }, '+': { zoom: 1.2 }, '-': { zoom: 1 / 1.2 } }[e.key];
    if (action) { e.preventDefault(); change(action); }
    if (e.key === '0') look('front');
  });
  const look = name => { [view.theta, view.phi] = VIEWS[name]; view.zoom = 1; render(); };
  new ResizeObserver(render).observe(canvas);

  return {
    show, clear, look, highlight, render, move, paint,
    zoom: f => change({ zoom: f }),
    setLight(on) { glow.uniforms.uLit.value = on ? 1 : 0; render(); },
    setOptics({ mu, tMin, tMax }) { Object.assign(glow.uniforms.uMu, { value: mu }); glow.uniforms.uThin.value = tMin; glow.uniforms.uThick.value = tMax; }
  };
}
