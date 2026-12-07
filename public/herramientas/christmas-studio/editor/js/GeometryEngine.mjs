import { BufferGeometry, Float32BufferAttribute } from '../vendor/three/build/three.module.js';
import { getManifoldModule, setWasmUrl } from '../vendor/manifold-3d/lib/wasm.js';
import TemplateLibrary from './TemplateLibrary.mjs';
import { AppConfig } from './AppConfig.mjs';
import { createFontManager } from './FontManager.mjs';

const EPS_AREA = 1e-7;
const EPS_VOLUME = 1e-7;

export async function createGeometryEngine() {
  setWasmUrl(new URL('../vendor/manifold-3d/manifold.wasm', import.meta.url).href);
  const { CrossSection } = await getManifoldModule();
  const fonts = await createFontManager(CrossSection);

  function fromShape(shape) {
    const extracted = shape.extractPoints(48);
    const loops = [extracted.shape, ...extracted.holes].map(loop => loop.map(p => [p.x,p.y]));
    const points = loops.reduce((sum, loop) => sum + loop.length, 0);
    if (points < 3 || points > AppConfig.limits.templatePoints) throw new RangeError(`Contorno fuera del límite de complejidad (${points}).`);
    const profile = new CrossSection(loops, 'EvenOdd');
    if (!(profile.area() > EPS_AREA)) { profile.delete(); throw new Error('El contorno no produce un área válida.'); }
    return profile;
  }

  function combineShapes(shapes) {
    let result = null;
    try {
      for (const shape of shapes) {
        const next = fromShape(shape);
        if (!result) result = next;
        else { const merged = result.add(next); result.delete(); next.delete(); result = merged; }
      }
      return result;
    } catch (error) { result?.delete(); throw error; }
  }

  function subtract(a, b) {
    if (!a) return null;
    if (!b) return a;
    const result = a.subtract(b);
    a.delete();
    if (!(result.area() > EPS_AREA)) { result.delete(); return null; }
    return result;
  }

  function outsideArea(inner, boundary) {
    const extra = inner.subtract(boundary);
    const area = extra.area();
    extra.delete();
    return area;
  }

  function componentCount(solid) {
    const parts = solid.decompose();
    const count = parts.length;
    for (const part of parts) part.delete();
    return count;
  }

  function positions(solid) {
    const mesh = solid.getMesh();
    const result = new Float32Array(mesh.triVerts.length * 3);
    let k = 0;
    for (const vertex of mesh.triVerts) {
      const at = vertex * mesh.numProp;
      result[k++] = mesh.vertProperties[at]; result[k++] = mesh.vertProperties[at+1]; result[k++] = mesh.vertProperties[at+2];
    }
    return result;
  }

  function geometry(solid) {
    const out = new BufferGeometry();
    out.setAttribute('position', new Float32BufferAttribute(positions(solid), 3));
    out.computeVertexNormals();
    out.computeBoundingBox();
    return out;
  }

  function stl(solid, label) {
    if (solid.status() !== 'NoError' || !(solid.volume() > 0)) throw new Error(`No se puede exportar ${label}: sólido inválido.`);
    const mesh=solid.getMesh(), count=mesh.triVerts.length/3;
    if (count > AppConfig.limits.triangles) throw new RangeError('La malla supera el límite de triángulos.');
    const buffer=new ArrayBuffer(84+count*50), view=new DataView(buffer);
    const header=new TextEncoder().encode(`${label} | mm | Z-up`.slice(0,80)); new Uint8Array(buffer,0,header.length).set(header); view.setUint32(80,count,true);
    let offset=84;
    const point=(index)=>{const at=index*mesh.numProp;return [mesh.vertProperties[at],mesh.vertProperties[at+1],mesh.vertProperties[at+2]];};
    for(let i=0;i<count;i++){
      const [a,b,c]=[point(mesh.triVerts[i*3]),point(mesh.triVerts[i*3+1]),point(mesh.triVerts[i*3+2])];
      const u=b.map((v,j)=>v-a[j]),v=c.map((q,j)=>q-a[j]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const len=Math.hypot(...n); if(!(len>0)) throw new Error(`Triángulo degenerado ${i} en ${label}.`);
      for(const value of [...n.map(x=>x/len),...a,...b,...c]){view.setFloat32(offset,value,true);offset+=4;} view.setUint16(offset,0,true);offset+=2;
    }
    return new Uint8Array(buffer);
  }

  // Volumen compartido por dos sólidos de material, sin booleana 3D cuando la geometría ya lo determina.
  function overlapVolumeOf(a, b, solids, profiles, reliefHeight) {
    const A=solids[a].boundingBox(), B=solids[b].boundingBox();
    // El volumen común nunca supera el de la intersección de las cajas envolventes (base y relieve solo se tocan en una cara).
    const bound=[0,1,2].reduce((v,i)=>v*Math.max(0,Math.min(A.max[i],B.max[i])-Math.max(A.min[i],B.min[i])),1);
    if(bound<=EPS_VOLUME) return {volume:0,method:'aabb'};
    // Dos relieves son prismas con la misma altura: volumen = área común de sus perfiles × altura.
    if(a!=='base'&&b!=='base') { const common=profiles[a].intersect(profiles[b]); const volume=Math.abs(common.area())*reliefHeight; common.delete(); return {volume,method:'prism'}; }
    const intersection=solids[a].intersect(solids[b]);
    if(intersection.status()!=='NoError') {intersection.delete();throw new Error(`Falló intersección de validación ${a}/${b}.`);}
    const volume=Math.abs(intersection.volume()); intersection.delete();
    return {volume,method:'boolean'};
  }

  function circleAt(radius, position) {
    const circle=CrossSection.circle(radius,96), moved=circle.translate(position);
    circle.delete();
    return moved;
  }

  function extrudeMaterial(id, profile, params) {
    if(id==='base') return profile.extrude(params.thickness);
    const flat=profile.extrude(params.reliefHeight), raised=flat.translate([0,0,params.thickness]);
    flat.delete();
    return raised;
  }

  function build(input, shapeOverride = null, options = {}) {
    const params={...AppConfig.defaults,...input,colors:{...AppConfig.defaults.colors,...input.colors}};
    AppConfig.validateState(params);
    const tpl=TemplateLibrary.getById(params.templateId);
    if(!AppConfig.betaTemplateIds.includes(tpl.id)) throw new RangeError('Plantilla no disponible en beta.');
    const rawShapes=shapeOverride || tpl.buildShapes(params.width,params.height,params);
    let base2d=null, deco1Raw=null, deco2Raw=null, textRaw=null, centralBandRaw=null, hole=null;
    const profiles={}; const solids={}; let single=null; let released=false;
    const clippedAreaMm2={deco1:0,deco2:0};
    try {
      base2d=fromShape(rawShapes.base);
      if(rawShapes.baseRail){const rail=Array.isArray(rawShapes.baseRail)?combineShapes(rawShapes.baseRail):fromShape(rawShapes.baseRail);const merged=base2d.add(rail);base2d.delete();rail.delete();base2d=merged;}
      deco1Raw=combineShapes(rawShapes.deco1);
      deco2Raw=combineShapes(rawShapes.deco2);
      if(rawShapes.centralBand)centralBandRaw=fromShape(rawShapes.centralBand);
      const textLines=[{kind:'name',text:params.name},{kind:'year',text:params.year},{kind:'message',text:params.message}];
      let textBuilt=null,effectiveTextSize=params.textSize??7.5;
      const textOptions={width:rawShapes.customComposition?params.width*.92:params.width,height:rawShapes.customComposition?params.height*.34:params.height,fontId:params.fontId,offsetY:(rawShapes.defaultTextOffset||tpl.defaultTextOffset).y*params.height+(params.textPositionMm||0),letterSpacing:params.letterSpacing??0.15};
      let fitFailure=null;
      for(;effectiveTextSize>=4;effectiveTextSize=Math.round((effectiveTextSize-.25)*100)/100){
        let candidate=null;
        try{
          candidate=fonts.buildMessage(textLines,{...textOptions,textSize:effectiveTextSize});
          if(candidate.profile&&outsideArea(candidate.profile,base2d)>EPS_AREA)throw new RangeError('El texto rebasa el contorno exterior.');
          if(rawShapes.customComposition&&centralBandRaw&&candidate.profile&&outsideArea(candidate.profile,centralBandRaw)>EPS_AREA)throw new RangeError('El texto rebasa la franja central.');
          textBuilt=candidate;fitFailure=null;break;
        }catch(error){candidate?.profile?.delete();fitFailure=error;}
      }
      if(!textBuilt)throw new RangeError(`El texto no cabe respetando la zona disponible ni a 4 mm: ${fitFailure?.message||'reduce el nombre o elimina una línea.'}`);
      textRaw=textBuilt.profile;
      if(rawShapes.customComposition&&textRaw&&centralBandRaw&&outsideArea(textRaw,centralBandRaw)>EPS_AREA)throw new RangeError('El texto queda fuera de la franja central; reduce el nombre o elimina año o mensaje.');

      if(textRaw && outsideArea(textRaw,base2d)>EPS_AREA) throw new RangeError('El texto sale del contorno de la base.');

      let baseWithHole=base2d;
      let holeClearance=null;
      let holePosition=null;
      if(params.holeEnabled){
        const selectedHole=rawShapes.safeHolePositions?.[params.holePosition];
        const [nx,ny]=[(rawShapes.defaultHoleNorm||tpl.defaultHoleNorm).x,(rawShapes.defaultHoleNorm||tpl.defaultHoleNorm).y];
        holePosition=selectedHole||[nx*params.width,ny*params.height];
        hole=circleAt(params.holeDiameter/2,holePosition);
        holeClearance=circleAt(params.holeDiameter/2+0.35,holePosition);
        const holeOutside=outsideArea(holeClearance,base2d);
        holeClearance.delete(); holeClearance=null;
        if(holeOutside>EPS_AREA) throw new RangeError('El agujero no conserva 0,35 mm de pared dentro del contorno.');
        const cut=base2d.subtract(hole); baseWithHole=cut;
      }

      const subtractHole=(profile)=>profile&&hole?subtract(profile,hole):profile;
      profiles.base=baseWithHole;
      const d1Clipped=deco1Raw ? deco1Raw.intersect(base2d) : null;
      if(deco1Raw){clippedAreaMm2.deco1=deco1Raw.area()-d1Clipped.area();if(clippedAreaMm2.deco1>Math.max(EPS_AREA,deco1Raw.area()*0.05)){d1Clipped.delete();throw new RangeError('La decoración 1 requiere un recorte mayor al 5% de su área.');}}
      const d1WithText=rawShapes.customComposition&&textRaw?subtract(d1Clipped,textRaw):d1Clipped;
      profiles.deco1=subtractHole(d1WithText);
      const d2Clipped=deco2Raw ? deco2Raw.intersect(base2d) : null;
      if(deco2Raw){clippedAreaMm2.deco2=deco2Raw.area()-d2Clipped.area();if(clippedAreaMm2.deco2>Math.max(EPS_AREA,deco2Raw.area()*0.05)){d2Clipped.delete();throw new RangeError('La decoración 2 requiere un recorte mayor al 5% de su área.');}}
      profiles.deco2=d2Clipped ? subtractHole(subtract(d2Clipped,profiles.deco1)) : null;
      const textClipped=textRaw ? textRaw.intersect(base2d) : null;
      if(textClipped && textClipped.area() < textRaw.area()-EPS_AREA) { textClipped.delete(); throw new RangeError('El texto rebasa la silueta.'); }
      if(rawShapes.customComposition&&textClipped&&deco2Raw){const collision=textClipped.intersect(deco2Raw);const area=collision.area();collision.delete();if(area>EPS_AREA){textClipped.delete();throw new RangeError('Un motivo invade el texto; mueve el motivo o cambia su escala.');}}
      profiles.text=textClipped ? (rawShapes.customComposition?subtractHole(textClipped):subtractHole(subtract(subtract(textClipped,profiles.deco1),profiles.deco2))) : null;

      // Vista previa: los mismos perfiles que se fabrican, sin booleanas 3D ni validación de ensamble.
      if(options.preview){
        const groups={}, meshPositions={};
        const lo=[Infinity,Infinity], hi=[-Infinity,-Infinity];
        for(const [id,profile] of Object.entries(profiles)){
          if(!profile || !(profile.area()>EPS_AREA)) continue;
          groups[id]=profile.toPolygons();
          for(const loop of groups[id]) for(const p of loop) for(let axis=0;axis<2;axis++){lo[axis]=Math.min(lo[axis],p[axis]);hi[axis]=Math.max(hi[axis],p[axis]);}
          if(options.meshes){const solid=extrudeMaterial(id,profile,params);meshPositions[id]=positions(solid);solid.delete();}
        }
        for(const profile of new Set([...Object.values(profiles),base2d,deco1Raw,deco2Raw,textRaw,centralBandRaw,hole])) profile?.delete();
        return {groups,positions:options.meshes?meshPositions:null,bounds:{min:lo,max:hi},heightMm:params.thickness+params.reliefHeight,textEffectiveSizeMm:textBuilt.lines.length?Math.min(...textBuilt.lines.map(line=>line.sizeMm)):null};
      }

      for(const [id,profile] of Object.entries(profiles)){
        if(!profile || !(profile.area()>EPS_AREA)) continue;
        const solid=extrudeMaterial(id,profile,params);
        if(solid.status()!=='NoError'||!(solid.volume()>0)) {solid.delete();throw new Error(`Manifold rechazó el sólido ${id}.`);}
        // Manifold may emit zero-area seam triangles at coincident relief edges.
        // Its own simplify pass removes those without rebuilding or concatenating meshes.
        const cleaned=solid.simplify(1e-8); solid.delete();
        if(cleaned.status()!=='NoError'||!(cleaned.volume()>0)) {cleaned.delete();throw new Error(`La limpieza Manifold rechazó el sólido ${id}.`);}
        solids[id]=cleaned;
      }
      const overlaps=[];
      const keys=Object.keys(solids);
      for(let i=0;i<keys.length;i++) for(let j=i+1;j<keys.length;j++){
        const {volume:overlapVolume,method}=overlapVolumeOf(keys[i],keys[j],solids,profiles,params.reliefHeight);
        overlaps.push({a:keys[i],b:keys[j],volumeMm3:overlapVolume,method});
        if(overlapVolume>EPS_VOLUME) throw new Error(`Solapamiento volumétrico entre ${keys[i]} y ${keys[j]}.`);
      }
      single=solids.base.clone();
      for(const id of ['deco1','deco2','text']) if(solids[id]){const joined=single.add(solids[id]);single.delete();single=joined;}
      const cleanedSingle=single.simplify(1e-7); single.delete(); single=cleanedSingle;
      const assembledComponents=componentCount(single);
      if(single.status()!=='NoError'||!(single.volume()>0)||assembledComponents!==1) throw new Error(`El conjunto no forma un sólido conectado (componentes: ${assembledComponents}).`);
      const mesh=single.getMesh();
      if(mesh.triVerts.length/3>AppConfig.limits.triangles) throw new RangeError('La malla supera el límite de complejidad.');
      const xyz=positions(single);
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<xyz.length;i+=3) for(let axis=0;axis<3;axis++){lo[axis]=Math.min(lo[axis],xyz[i+axis]);hi[axis]=Math.max(hi[axis],xyz[i+axis]);}
      const meta={templateId:tpl.id,units:'mm',orientation:'Z-up',boundsMm:{min:lo,max:hi},dimensionsMm:hi.map((v,i)=>v-lo[i]),volumeMm3:single.volume(),triangles:mesh.triVerts.length/3,components:Object.fromEntries(Object.entries(solids).map(([id,s])=>[id,componentCount(s)])),assembledComponents,holePosition,holeDiameter:params.holeEnabled?params.holeDiameter:null,textLines:textBuilt.lines,textEffectiveSizeMm:textBuilt.lines.length?Math.min(...textBuilt.lines.map(line=>line.sizeMm)):null,clippedAreaMm2,overlaps,contactPolicy:'component solids are z=face-contacting and planar profiles are disjoint'};
      return {
        solids, singleSolid:single, meta,
        positions:Object.fromEntries(Object.entries(solids).map(([id,s])=>[id,positions(s)])),
        createThreeGeometries(){if(released)throw new Error('BuildResult liberado.');return Object.fromEntries(Object.entries(solids).map(([id,s])=>[id,geometry(s)]));},
        exportSTL:(id='single')=>stl(id==='single'?single:solids[id],id),
        release(){if(released)return;released=true;for(const s of new Set([...Object.values(solids),single]))s?.delete();for(const p of new Set([...Object.values(profiles),base2d,deco1Raw,deco2Raw,textRaw,centralBandRaw,hole]))p?.delete();}
      };
    } catch(error) {
      for(const solid of new Set([...Object.values(solids),single])) solid?.delete();
      for(const profile of new Set([...Object.values(profiles),base2d,deco1Raw,deco2Raw,textRaw,centralBandRaw,hole])) profile?.delete();
      throw error;
    }
  }

  return Object.freeze({ build, buildParametric(input, shapes) { return build(input, shapes); }, preview(input, shapes, meshes) { return build(input, shapes, { preview: true, meshes }); }, fonts, writeSTL:stl });
}
