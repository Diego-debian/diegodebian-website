import { AppConfig } from './AppConfig.mjs';

function edgeTopology(solid){
  const mesh=solid.getMesh(),directed=new Map();
  const vertex=(index)=>{const at=index*mesh.numProp;return [0,1,2].map(axis=>Math.round(Math.fround(mesh.vertProperties[at+axis])*1e5));};
  const key=p=>p.join(',');
  for(let i=0;i<mesh.triVerts.length;i+=3){const p=[0,1,2].map(k=>key(vertex(mesh.triVerts[i+k])));for(const [a,b] of [[p[0],p[1]],[p[1],p[2]],[p[2],p[0]]]){const edge=`${a}>${b}`;directed.set(edge,(directed.get(edge)||0)+1);}}
  let boundary=0,nonManifold=0,duplicateDirection=0;
  for(const [edge,count] of directed){const [a,b]=edge.split('>'),reverse=directed.get(`${b}>${a}`)||0;if(!reverse)boundary++;else if(count+reverse>2)nonManifold++;if(count>1)duplicateDirection++;}
  return {boundary,nonManifold,duplicateDirection,watertight:boundary===0&&nonManifold===0&&duplicateDirection===0};
}

export function validateBuild(result,state,{topology=false}={}) {
  const checks=[];
  const check=(pass,name,detail='')=>checks.push({status:pass?'PASS':'FAIL',name,detail});
  const solids=Object.entries(result.solids);
  check(result.meta.assembledComponents===1,'ensamble conectado',`componentes=${result.meta.assembledComponents}`);
  check(result.meta.volumeMm3>0,'volumen positivo',`${result.meta.volumeMm3.toFixed(3)} mm³`);
  check(result.meta.triangles>0&&result.meta.triangles<=AppConfig.limits.triangles,'presupuesto de triángulos',`${result.meta.triangles}`);
  check(result.meta.dimensionsMm[0]<=AppConfig.printerBedMm.x&&result.meta.dimensionsMm[1]<=AppConfig.printerBedMm.y,'cabe en volumen XY de referencia',result.meta.dimensionsMm.map(v=>v.toFixed(2)).join(' × ')+' mm');
  check(result.meta.overlaps.every(pair=>pair.volumeMm3<=1e-7),'sin intersecciones volumétricas entre materiales',result.meta.overlaps.map(x=>`${x.a}/${x.b}:${x.volumeMm3}`).join(', ')||'sin pares');
  if(topology)for(const id of [...solids.map(([key])=>key),'single']){try{const bytes=result.exportSTL(id);check(bytes.byteLength>=84+50,'STL serializable: '+id,bytes.byteLength+' bytes');}catch(error){check(false,'STL serializable: '+id,error.message);}}  if(topology)for(const [id,solid] of [...solids,['single',result.singleSolid]]){const edges=edgeTopology(solid);check(edges.watertight,`${id}: topología estanca tras serialización STL`,`${edges.boundary} bordes libres, ${edges.nonManifold} no-manifold, ${edges.duplicateDirection} orientaciones duplicadas`);}
  check(!state.holeEnabled||result.meta.holePosition!==null,'agujero calculado',state.holeEnabled?`${state.holeDiameter} mm con holgura geométrica`:'desactivado');
  for(const [id,solid] of [...solids,['single',result.singleSolid]]){
    const mesh=solid.getMesh();
    let degenerate=0,nonFinite=0;
    for(let i=0;i<mesh.triVerts.length;i+=3){
      const pts=[0,1,2].map(k=>{const at=mesh.triVerts[i+k]*mesh.numProp;return [mesh.vertProperties[at],mesh.vertProperties[at+1],mesh.vertProperties[at+2]];});
      if(pts.some(p=>p.some(v=>!Number.isFinite(v)))) nonFinite++;
      const u=pts[1].map((v,j)=>v-pts[0][j]),v=pts[2].map((q,j)=>q-pts[0][j]);
      const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
      if(!(area>1e-12)) degenerate++;
    }
    check(solid.status()==='NoError',`${id}: estado Manifold`,solid.status());
    check(solid.volume()>0,`${id}: volumen`,`${solid.volume().toFixed(3)} mm³`);
    check(degenerate===0,`${id}: caras no degeneradas`,`${degenerate}`);
    check(nonFinite===0,`${id}: coordenadas finitas`,`${nonFinite}`);
  }
  const failed=checks.some(item=>item.status==='FAIL');
  return {status:failed?'FAIL':'PASS',checks,warning:state.thickness<2.4?'La geometría es válida, pero el espesor bajo 2,4 mm requiere evaluación de laminado; no equivale a certificación física.':null};
}
