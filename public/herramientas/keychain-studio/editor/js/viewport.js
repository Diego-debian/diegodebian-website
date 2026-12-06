/* Visor: solo dibuja lo que entrega el motor. No modifica geometrías (trabaja sobre clones). */
'use strict';

window.DDViewport = (() => {
  let host, labelHost, scene, camera, renderer, controls;
  let group, bed, dims, meshes = [], labels = [];
  let view = 'perspective', userMoved = false, dirty = true, size = null;
  const flags = { wire: false, bed: true, dims: true };

  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function init(container, labelContainer) {
    host = container;
    labelHost = labelContainer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (err) {
      console.warn('[visor] WebGL no disponible', err);
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.5, 2000);
    camera.position.set(55, 58, 72);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.dampingFactor = 0.08;
    controls.minDistance = 20;
    controls.maxDistance = 900;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.addEventListener('start', () => { userMoved = true; });
    controls.addEventListener('change', () => { dirty = true; });

    scene.add(new THREE.HemisphereLight('#FFFFFF', '#5A6873', 0.72));
    const sun = new THREE.DirectionalLight('#FFFFFF', 0.55);
    sun.position.set(40, 120, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 320 });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    group = new THREE.Group();
    group.rotation.x = -Math.PI / 2; // Z arriba del motor sobre Y arriba de Three.js
    scene.add(group);

    applyTheme();
    new ResizeObserver(resize).observe(host);
    resize();
    (function loop() {
      requestAnimationFrame(loop);
      controls.update();
      if (!dirty) return;
      dirty = false;
      renderer.render(scene, camera);
      placeLabels();
    })();
    return true;
  }

  function buildBed() {
    if (bed) { scene.remove(bed); bed.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    const { bedX, bedY } = AppConfig.PRINTER;
    bed = new THREE.Group();
    const grid = new THREE.GridHelper(bedX, bedX / 10, css('--stage-grid-major'), css('--stage-grid'));
    grid.position.y = -0.04;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(bedX, bedY), new THREE.ShadowMaterial({ opacity: 0.2 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.02;
    shadow.receiveShadow = true;
    bed.add(grid, shadow);
    bed.visible = flags.bed;
    scene.add(bed);
  }

  function applyTheme() {
    if (!renderer) return;
    renderer.setClearColor(css('--stage'));
    buildBed();
    for (const m of meshes) m.userData.edges.material.color.set(css('--stage-edge'));
    drawDims();
    dirty = true;
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!renderer || !w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (!userMoved) frame();
    dirty = true;
  }

  function clearMeshes() {
    for (const m of meshes) {
      group.remove(m);
      m.userData.edges.geometry.dispose();
      m.userData.edges.material.dispose();
      m.geometry.dispose();
      m.material.dispose();
    }
    meshes = [];
  }

  function update(build, params, info) {
    if (!renderer) return;
    clearMeshes();
    const rough = params.material === 'PETG' ? 0.3 : 0.55;
    for (const [geometry, color] of [[build.baseGeometry, params.baseColor], [build.textGeometryFlush, params.textColor]]) {
      if (!geometry) continue;
      const mesh = new THREE.Mesh(geometry.clone(), new THREE.MeshStandardMaterial({
        color, roughness: rough, metalness: 0.05, wireframe: flags.wire,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      /* Aristas: mantienen legible la pieza cuando su color se parece al fondo. */
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30),
        new THREE.LineBasicMaterial({ color: css('--stage-edge'), transparent: true, opacity: 0.55 }));
      mesh.add(edges);
      mesh.userData.edges = edges;
      group.add(mesh);
      meshes.push(mesh);
    }
    const next = { w: info.width, h: info.height, z: info.total };
    const changed = !size || Math.abs(next.w - size.w) > 0.5 || Math.abs(next.h - size.h) > 0.5 || Math.abs(next.z - size.z) > 0.25;
    size = next;
    drawDims();
    if (changed && !userMoved) frame();
    dirty = true;
  }

  /* Cotas: ancho al frente y alto a la derecha, en milímetros. */
  function drawDims() {
    if (dims) { scene.remove(dims); dims.geometry.dispose(); dims.material.dispose(); dims = null; }
    labels.forEach((l) => l.node.remove());
    labels = [];
    if (!size || !flags.dims) { dirty = true; return; }
    const hw = size.w / 2, hh = size.h / 2, off = 5, tick = 1.6;
    const zf = hh + off, xr = hw + off;
    const pts = [];
    const seg = (a, b) => pts.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
    seg([-hw, 0, zf], [hw, 0, zf]);
    for (const x of [-hw, hw]) { seg([x, 0, hh + 1], [x, 0, zf + tick]); seg([x - tick / 2, 0, zf + tick / 2], [x + tick / 2, 0, zf - tick / 2]); }
    seg([xr, 0, -hh], [xr, 0, hh]);
    for (const z of [-hh, hh]) { seg([hw + 1, 0, z], [xr + tick, 0, z]); seg([xr - tick / 2, 0, z + tick / 2], [xr + tick / 2, 0, z - tick / 2]); }
    dims = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: css('--stage-measure') }));
    scene.add(dims);
    for (const [text, at] of [[`${size.w.toFixed(1).replace('.', ',')} mm`, [0, 0, zf]], [`${size.h.toFixed(1).replace('.', ',')} mm`, [xr, 0, 0]]]) {
      const node = document.createElement('span');
      node.className = 'cota';
      node.textContent = text;
      labelHost.appendChild(node);
      labels.push({ node, at: new THREE.Vector3(...at) });
    }
    dirty = true;
  }

  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    for (const { node, at } of labels) {
      const p = at.clone().project(camera);
      node.style.left = `${((p.x + 1) / 2) * w}px`;
      node.style.top = `${((1 - p.y) / 2) * h}px`;
      node.hidden = view === 'front' || p.z > 1;
    }
  }

  const DIRECTIONS = {
    perspective: [0.3, 0.8, 0.68],
    top: [0, 1, 0.0001],
    front: [0, 0.12, 1],
    iso: [0.65, 0.65, 0.65],
  };

  /* Encuadra pieza y cotas según la proporción del visor, dejando libres las barras superior e inferior. */
  function frame() {
    if (!renderer || !size || !meshes.length) return;
    const dir = new THREE.Vector3(...DIRECTIONS[view]).normalize();
    const forward = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward);
    const h = host.clientHeight || 400, w = host.clientWidth || 600;
    const usableY = Math.max(0.48, (h - 112) / h), usableX = Math.max(0.52, (w - 84) / w);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * usableY;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * usableX;

    /* Mide la geometría ya transformada y las cotas; así el encuadre coincide con el canvas real. */
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group);
    if (flags.dims && dims) bounds.union(new THREE.Box3().setFromObject(dims));
    if (bounds.isEmpty()) return;
    const span = bounds.getSize(new THREE.Vector3());
    bounds.expandByScalar(Math.max(2.5, Math.max(span.x, span.y, span.z) * 0.035));
    const target = bounds.getCenter(new THREE.Vector3());
    const corners = [];
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) corners.push(new THREE.Vector3(x, y, z));
    let dist = 0;
    for (const corner of corners) {
      const p = corner.sub(target);
      const toward = p.dot(dir);
      dist = Math.max(dist, Math.abs(p.dot(right)) / tanH + toward, Math.abs(p.dot(up)) / tanV + toward);
    }
    dist = Math.max(40, dist);
    camera.near = Math.max(0.1, dist - span.length() * 2.5);
    camera.far = Math.max(2000, dist + span.length() * 4);
    camera.updateProjectionMatrix();
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    controls.update();
    dirty = true;
  }

  function setView(name) { view = name; userMoved = false; frame(); }
  function reframe() { userMoved = false; frame(); }

  function toggle(flag) {
    flags[flag] = !flags[flag];
    if (flag === 'wire') meshes.forEach((m) => { m.material.wireframe = flags.wire; m.userData.edges.visible = !flags.wire; });
    if (flag === 'bed' && bed) bed.visible = flags.bed;
    if (flag === 'dims') drawDims();
    dirty = true;
    return flags[flag];
  }

  return { init, update, setView, reframe, toggle, applyTheme };
})();
