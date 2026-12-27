// Codificación y lectura de STL. No usa el DOM.

// Devuelve { buffer: ArrayBuffer, triCount } en STL binario. Coordenadas sin escalar (mm).
export function encodeBinarySTL(THREE, geometry) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  const triCount = Math.floor(pos.count / 3);
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = 'DiegoDebian Lithophane Studio Binary STL';
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, triCount, true);

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const cb = new THREE.Vector3(), ab = new THREE.Vector3();
  let offset = 84;

  for (let i = 0; i < triCount; i++) {
    const i3 = i * 3;
    vA.fromBufferAttribute(pos, i3);
    vB.fromBufferAttribute(pos, i3 + 1);
    vC.fromBufferAttribute(pos, i3 + 2);
    cb.subVectors(vC, vB);
    ab.subVectors(vA, vB);
    cb.cross(ab).normalize();

    view.setFloat32(offset, cb.x, true); offset += 4;
    view.setFloat32(offset, cb.y, true); offset += 4;
    view.setFloat32(offset, cb.z, true); offset += 4;

    for (const v of [vA, vB, vC]) {
      view.setFloat32(offset, v.x, true); offset += 4;
      view.setFloat32(offset, v.y, true); offset += 4;
      view.setFloat32(offset, v.z, true); offset += 4;
    }
    view.setUint16(offset, 0, true); offset += 2;
  }

  if (geo !== geometry) geo.dispose();
  return { buffer, triCount };
}

// STL binario o ASCII -> BufferGeometry centrada en el origen.
export function parseSTL(THREE, arrayBuffer) {
  // Detect Binary vs ASCII STL
  const dv = new DataView(arrayBuffer);
  const isBinary = arrayBuffer.byteLength > 84 && (84 + dv.getUint32(80, true) * 50 === arrayBuffer.byteLength);
  const positions = [];

  if (isBinary) {
    const tris = dv.getUint32(80, true);
    let off = 84;
    for (let i = 0; i < tris; i++) {
      off += 12; // skip normal
      for (let k = 0; k < 9; k++) {
        positions.push(dv.getFloat32(off, true));
        off += 4;
      }
      off += 2;
    }
  } else {
    const text = new TextDecoder().decode(arrayBuffer);
    const regex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
    let m;
    while ((m = regex.exec(text)) !== null) {
      positions.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.center();
  return geo;
}
