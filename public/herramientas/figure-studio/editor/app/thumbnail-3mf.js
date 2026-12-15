// Inserta miniaturas OPC en copias de los 3MF exportados. No toca mallas ni relaciones ajenas.
(function (root) {
  'use strict';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const THUMB_REL = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail';
  const THUMB_PATH = 'Metadata/thumbnail.png';

  function parse(xml, label) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(`No se pudo leer ${label} del 3MF.`);
    return doc;
  }
  async function embedOne(JSZip, source, png) {
    const zip = await JSZip.loadAsync(source);
    if (!zip.file('3D/3dmodel.model')) throw new Error('El 3MF no contiene su modelo 3D.');
    const relFile = zip.file('_rels/.rels');
    if (!relFile) throw new Error('El 3MF no contiene las relaciones OPC requeridas.');
    const relDoc = parse(await relFile.async('string'), '_rels/.rels');
    const relRoot = relDoc.documentElement;
    if (relRoot.namespaceURI !== REL_NS || relRoot.localName !== 'Relationships') throw new Error('Las relaciones del 3MF no tienen el formato esperado.');
    const thumbs = [...relRoot.getElementsByTagNameNS(REL_NS, 'Relationship')].filter(r => r.getAttribute('Type') === THUMB_REL);
    if (thumbs.length > 1 || (thumbs.length === 1 && thumbs[0].getAttribute('Target') !== `/${THUMB_PATH}`)) throw new Error('El 3MF ya tiene otra miniatura relacionada; no se reemplazó.');
    if (!thumbs.length) {
      const used = new Set([...relRoot.getElementsByTagNameNS(REL_NS, 'Relationship')].map(r => r.getAttribute('Id')));
      let n = 1, id = `relThumb${n}`; while (used.has(id)) id = `relThumb${++n}`;
      const rel = relDoc.createElementNS(REL_NS, 'Relationship');
      rel.setAttribute('Target', `/${THUMB_PATH}`); rel.setAttribute('Id', id); rel.setAttribute('Type', THUMB_REL); relRoot.appendChild(rel);
    }
    const typeFile = zip.file('[Content_Types].xml');
    if (!typeFile) throw new Error('El 3MF no declara sus tipos de contenido.');
    const typeDoc = parse(await typeFile.async('string'), '[Content_Types].xml');
    const typeRoot = typeDoc.documentElement;
    if (typeRoot.namespaceURI !== CT_NS || typeRoot.localName !== 'Types') throw new Error('[Content_Types].xml no tiene el formato esperado.');
    const overrides = [...typeRoot.getElementsByTagNameNS(CT_NS, 'Override')].filter(x => x.getAttribute('PartName') === `/${THUMB_PATH}`);
    if (overrides.length > 1 || (overrides.length === 1 && overrides[0].getAttribute('ContentType') !== 'image/png')) throw new Error('El tipo de contenido de la miniatura es incompatible.');
    if (!overrides.length) {
      const override = typeDoc.createElementNS(CT_NS, 'Override');
      override.setAttribute('PartName', `/${THUMB_PATH}`); override.setAttribute('ContentType', 'image/png'); typeRoot.appendChild(override);
    }
    zip.file(THUMB_PATH, png, { binary: true });
    zip.file('_rels/.rels', new XMLSerializer().serializeToString(relDoc));
    zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(typeDoc));
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }
  async function embed(JSZip, source, thumbnails) {
    const outer = await JSZip.loadAsync(source);
    if (outer.file('3D/3dmodel.model')) {
      if (thumbnails.length !== 1) throw new Error('La miniatura no coincide con el único trabajo 3D.');
      return embedOne(JSZip, source, thumbnails[0]);
    }
    const paths = Object.keys(outer.files).filter(name => !outer.files[name].dir && /\.3mf$/i.test(name)).sort();
    if (!paths.length || paths.length !== thumbnails.length) throw new Error('La cantidad de miniaturas no coincide con los trabajos 3MF.');
    for (let i = 0; i < paths.length; i++) outer.file(paths[i], await embedOne(JSZip, await outer.file(paths[i]).async('blob'), thumbnails[i]));
    return outer.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }
  root.Thumbnail3MF = { embed, embedOne };
})(typeof window !== 'undefined' ? window : globalThis);
