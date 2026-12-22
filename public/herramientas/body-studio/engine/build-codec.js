/* BODY-PERF-02 — Serialización del resultado geométrico entre Worker e hilo principal.
 * Solo viajan datos planos y ArrayBuffers; los objetos Three.js se reconstruyen al llegar. */
(function (root) {
  'use strict';

  function encode(value, transfer) {
    if (!value || typeof value !== 'object') return typeof value === 'function' ? undefined : value;
    if (value.isBufferGeometry) {
      const attributes = {};
      for (const [name, attr] of Object.entries(value.attributes)) {
        const array = new attr.array.constructor(attr.array);
        transfer.push(array.buffer);
        attributes[name] = { array, itemSize: attr.itemSize };
      }
      let index = null;
      if (value.index) { index = new value.index.array.constructor(value.index.array); transfer.push(index.buffer); }
      return { __geometry: { attributes, index, userData: value.userData } };
    }
    if (value.isVector3) return { __vector3: [value.x, value.y, value.z] };
    if (value.isMatrix4) return { __matrix4: value.elements.slice() };
    if (ArrayBuffer.isView(value)) return value;
    if (Array.isArray(value)) return value.map(v => encode(v, transfer));
    const out = {};
    for (const [k, v] of Object.entries(value)) if (typeof v !== 'function') out[k] = encode(v, transfer);
    return out;
  }

  function decode(THREE, value) {
    if (!value || typeof value !== 'object' || ArrayBuffer.isView(value)) return value;
    if (value.__geometry) {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(value.__geometry.attributes)) g.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize));
      if (value.__geometry.index) g.setIndex(new THREE.BufferAttribute(value.__geometry.index, 1));
      Object.assign(g.userData, value.__geometry.userData);
      return g;
    }
    if (value.__vector3) return new THREE.Vector3(...value.__vector3);
    if (value.__matrix4) return new THREE.Matrix4().fromArray(value.__matrix4);
    if (Array.isArray(value)) return value.map(v => decode(THREE, v));
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = decode(THREE, v);
    return out;
  }

  root.BuildCodec = { encode, decode };
})(self);
