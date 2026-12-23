/* ANCLAJE-01: anclaje exterior integrado, con inserto multicolor independiente. */
(function(root){
 'use strict';
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
 const uid=()=>`keyring_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;
 function ensure(s){
  if(!Array.isArray(s.keyringAnchors))s.keyringAnchors=[];
  for(const a of s.keyringAnchors){
   a.id=String(a.id||uid());a.name=String(a.name||'Argolla');a.enabled=a.enabled!==false;
   if(!['front_shell','center_body','back_cover'].includes(a.target))a.target='front_shell';
   if(!['+x','-x','+y','-y'].includes(a.surface))a.surface='+x';
   for(const [k,d,min,max] of [['angleDeg',0,-3600,3600],['uMm',0,-500,500],['zMm',0,-500,500],['rotationDeg',0,-3600,3600],['lengthMm',14,7,30],['widthMm',8,5,18],['holeDiaMm',4.5,2.5,10],['thicknessMm',3,1.2,8],['reinforcementMm',2,0,8]])a[k]=clamp(a[k]??d,min,max);
   if(!/^#[0-9a-f]{6}$/i.test(a.color||''))a.color='#E90045';
  }
  return s.keyringAnchors;
 }
 function makeShape(THREE,a,embed){
  const r=a.widthMm/2,cx=Math.max(r+1,a.lengthMm-r),flare=a.reinforcementMm,s=new THREE.Shape();
  s.moveTo(-embed,-r-flare);s.lineTo(0,-r);s.lineTo(cx,-r);s.absarc(cx,0,r,-Math.PI/2,Math.PI/2,false);s.lineTo(0,r);s.lineTo(-embed,r+flare);s.closePath();
  const h=new THREE.Path();h.absarc(cx,0,a.holeDiaMm/2,0,Math.PI*2,true);s.holes.push(h);return s;
 }
 function frame(THREE,g,origin,normal,rotation,depth){
  const n=normal.clone().normalize(),up=new THREE.Vector3(0,0,1).addScaledVector(n,-n.z).normalize();
  if(up.lengthSq()<0.9)throw new Error('No se puede orientar la argolla sobre esta superficie.');
  const z=new THREE.Vector3().crossVectors(n,up).normalize(),rad=rotation*Math.PI/180;
  const x2=n.clone().multiplyScalar(Math.cos(rad)).addScaledVector(up,Math.sin(rad));
  const y2=up.clone().multiplyScalar(Math.cos(rad)).addScaledVector(n,-Math.sin(rad));
  g.translate(0,0,-depth/2);g.applyMatrix4(new THREE.Matrix4().makeBasis(x2,y2,z).setPosition(origin));g.computeVertexNormals();g.computeBoundingBox();return g;
 }
 function surface(THREE,part,env,a,state,dz=0){
  const g=part.geometry;g.computeBoundingBox();const b=g.boundingBox,c=new THREE.Vector3();b.getCenter(c);let n,o;
  if(state.enclosure?.enclosureType==='circular_threaded'){
   const t=a.angleDeg*Math.PI/180;n=new THREE.Vector3(Math.cos(t),Math.sin(t),0);const r=Number(env.outerDiaMm||Math.max(b.max.x-b.min.x,b.max.y-b.min.y))/2;
   // Keep the saved zMm intact across enclosure changes, but map its relative
   // position into the safe axial span of the selected circular target.
   const halfSpan=Math.max(0,(b.max.z-b.min.z)/2-(a.widthMm/2+a.reinforcementMm));
   const referenceHalf=Math.max(1,Number(env.totalOuterD||0)/2);
   const axial=clamp(halfSpan*clamp(a.zMm/referenceHalf,-1,1)+dz,-halfSpan,halfSpan);
   o=new THREE.Vector3((env.centerX??c.x)+n.x*(r+12),(env.centerY??c.y)+n.y*(r+12),c.z+axial);
  }else{
   const q={'+x':[new THREE.Vector3(1,0,0),new THREE.Vector3(b.max.x+12,(env.centerY||0)+a.uMm,a.zMm)],'-x':[new THREE.Vector3(-1,0,0),new THREE.Vector3(b.min.x-12,(env.centerY||0)+a.uMm,a.zMm)],'+y':[new THREE.Vector3(0,1,0),new THREE.Vector3((env.centerX||0)+a.uMm,b.max.y+12,a.zMm)],'-y':[new THREE.Vector3(0,-1,0),new THREE.Vector3((env.centerX||0)+a.uMm,b.min.y-12,a.zMm)]};[n,o]=q[a.surface];
  }
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})),hits=new THREE.Raycaster(o,n.clone().negate(),0,1000).intersectObject(m,false);m.material.dispose();
  if(!hits.length)throw new Error(`Argolla ${a.name}: no encuentra ${a.target} en la posición indicada.`);
  const hit=hits[0],normal=hit.face.normal.clone().transformDirection(m.matrixWorld);if(normal.dot(n)<0)normal.negate();return{point:hit.point,normal};
 }
 function countBodies(s){const n=s?._use?.(),d=n?._Decompose?.(),count=d?d.size():1;d?.delete?.();return count;}
 function removeExactZeroAreaTriangles(THREE,geometry){
  const source=geometry.index?geometry.toNonIndexed():geometry,attrs=source.attributes,pos=attrs.position;
  if(!pos||pos.count%3!==0)throw new Error('La malla de la argolla no tiene triángulos completos.');
  const keep=[];
  for(let i=0;i<pos.count;i+=3){
   const a=[pos.getX(i),pos.getY(i),pos.getZ(i)],b=[pos.getX(i+1),pos.getY(i+1),pos.getZ(i+1)],c=[pos.getX(i+2),pos.getY(i+2),pos.getZ(i+2)];
   const u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
   if(cross[0]===0&&cross[1]===0&&cross[2]===0)continue;
   keep.push(i,i+1,i+2);
  }
  if(keep.length===pos.count){if(source!==geometry)source.dispose();return{geometry,removed:0};}
  const cleaned=new THREE.BufferGeometry();
  for(const [name,attr] of Object.entries(attrs)){
   const Ctor=attr.array.constructor,out=new Ctor(keep.length*attr.itemSize);
   for(let j=0;j<keep.length;j++)for(let k=0;k<attr.itemSize;k++)out[j*attr.itemSize+k]=attr.array[keep[j]*attr.itemSize+k];
   cleaned.setAttribute(name,new THREE.BufferAttribute(out,attr.itemSize,attr.normalized));
  }
  source.dispose();if(source!==geometry)geometry.dispose();
  cleaned.computeBoundingBox();cleaned.computeBoundingSphere();
  return{geometry:cleaned,removed:(pos.count-keep.length)/3};
 }
 function checkNearbyCutouts(a,point,env,state){
  const circular=state.enclosure?.enclosureType==='circular_threaded',radius=Number(env.outerDiaMm||0)/2;
  for(const h of state.holes||[]){
   if(h.enabled===false||(h.target||'back_cover')!==a.target)continue;
   const w=Number(h.w)||8,hh=Number(h.h)||w,span=Math.max(w,hh)/2,face=h.face||'front';
   if(circular){
    let ang,z;if(face==='cylindrical'){ang=Number(h.angleDeg??h.u)||0;z=(env.centerZ||0)+(Number(h.v)||0);}else if(['left','right','top','bottom'].includes(face)){ang={right:0,top:90,left:180,bottom:270}[face];z=(env.centerZ||0)+((face==='left'||face==='right')?(Number(h.u)||0):(Number(h.v)||0));}else continue;
    let d=Math.abs(((ang-a.angleDeg+540)%360)-180)*Math.PI/180*radius;
    if(d<a.thicknessMm/2+span+1&&Math.abs(z-point.z)<a.widthMm/2+a.reinforcementMm+span)throw new Error(`Argolla ${a.name}: invade la abertura ${h.name||h.id||''}.`);
   }else{
    const expected={'+x':'right','-x':'left','+y':'top','-y':'bottom'}[a.surface];if(face!==expected)continue;
    const u=face==='right'||face==='left'?(env.centerY||0)+(Number(h.v)||0):(env.centerX||0)+(Number(h.u)||0);
    const z=(env.centerZ||0)+((face==='right'||face==='left')?(Number(h.u)||0):(Number(h.v)||0));
    if(Math.abs((face==='right'||face==='left'?(env.centerY||0):(env.centerX||0))+a.uMm-u)<a.thicknessMm/2+span+1&&Math.abs(point.z-z)<a.widthMm/2+a.reinforcementMm+span)throw new Error(`Argolla ${a.name}: invade la abertura ${h.name||h.id||''}.`);
   }
  }
  if(!circular)for(const j of state.joints||[]){if(j.enabled===false)continue;const d=Math.hypot(point.x-(Number(j.x)||0),point.y-(Number(j.y)||0));if(d<(Number(j.bossDia)||5.4)/2+a.thicknessMm/2+1)throw new Error(`Argolla ${a.name}: invade el refuerzo de la unión ${j.name||j.id||''}.`);}
 }
 function apply(CSG,THREE,state,parts,env,getComponentBounds){
  root.__keyringReports=[];const rows=ensure(state).filter(a=>a.enabled),nozzle=Number(state.dfm?.nozzle||.4),embed=Math.max(1.2,nozzle*2.5);
  // Volumen físico que sobresale de cada argolla ya colocada: es lo que puede chocar, no su color.
  const placed=[];
  const isCirc=state.enclosure?.enclosureType==='circular_threaded',paramError=/espesor|agujero deja|no está disponible|orientar/;
  const place=(a,dz)=>{
   const target=parts.find(p=>p.id===a.target);if(!target)throw new Error(`Argolla ${a.name}: ${a.target} no está disponible en esta carcasa.`);
   if(a.thicknessMm<nozzle*2)throw new Error(`Argolla ${a.name}: el espesor debe cubrir al menos dos perímetros.`);
   if(a.holeDiaMm>=a.widthMm-2*nozzle)throw new Error(`Argolla ${a.name}: el agujero deja menos de dos perímetros de pared.`);
   const circular=state.enclosure?.enclosureType==='circular_threaded';
   // Apoyo y contacto contra la tapa sin argollas: otra argolla no es superficie de anclaje.
   const bare=target.splitGeometry||target.geometry;
   const hit=surface(THREE,{...target,geometry:bare},env,a,state,dz),{point,normal}=hit,shape=makeShape(THREE,a,embed);
   if(!bare.boundingBox)bare.computeBoundingBox();const bb=bare.boundingBox;
   // On a circular shell the target's measured axial bounds already encode
   // the threaded split; keep the full support envelope inside those bounds.
   const seamMargin=circular?a.widthMm/2+a.reinforcementMm:4+a.widthMm/2+a.reinforcementMm;
   if(circular&&(point.z<bb.min.z+seamMargin||point.z>bb.max.z-seamMargin))throw new Error(`Argolla ${a.name}: posición demasiado cerca de la rosca o borde de ${a.target}.`);
   // Rosca perimetral, solo en el extremo de la pieza que la lleva (hembra, o macho con su puente de 2,2 mm).
   const thread=circular?root.__closure01Report:null,zones=[];
   if(thread){const len=thread.engagementLenMm,F=thread.splitFrontZ,B=thread.splitBackZ;
    if(target.id==='front_shell')zones.push([F,F+len]);else if(target.id==='center_body')zones.push([B,B+len],[F-2.2,F+len]);else if(target.id==='back_cover')zones.push([(B??F)-2.2,(B??F)+len]);}
   const half=a.widthMm/2+a.reinforcementMm,nearThread=zones.some(([z0,z1])=>point.z+half>z0-2&&point.z-half<z1+2);
   checkNearbyCutouts(a,point,env,state);
   const origin=point.clone().addScaledVector(normal,-embed*.55),depth=a.thicknessMm;
   const outer=frame(THREE,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:24,steps:1}),origin,normal,a.rotationDeg,depth);
   const ring=CSG.fromGeometry(outer),host=CSG.fromGeometry(target.geometry),wallOnly=CSG.fromGeometry(bare),contact=ring.intersect(wallOnly),contactVol=contact?.volumeMm3?.()??0;
   if(contactVol<.1)throw new Error(`Argolla ${a.name}: contacto insuficiente con ${a.target} (${contactVol.toFixed(2)} mm³).`);
   // Choque físico: el sólido de la argolla dentro del cilindro que ocupan las dos roscas.
   for(const [z0,z1] of zones){const core=CSG.fromGeometry(new THREE.CylinderGeometry(thread.rFemaleRootMm,thread.rFemaleRootMm,z1-z0,96).rotateX(Math.PI/2),new THREE.Matrix4().makeTranslation(env.centerX||0,env.centerY||0,(z0+z1)/2)),inside=ring.intersect(core).volumeMm3();
    if(inside>.05)throw new Error(`Argolla ${a.name}: invade la rosca de ${a.target} (${inside.toFixed(2)} mm³ dentro del recorrido roscado).`);}
   const protrusion=ring.subtract(wallOnly);
   const obstacles=[...parts.filter(p=>p!==target&&!p.overlay).map(p=>({name:p.name,solid:CSG.fromGeometry(p.geometry),volume:ring})),...placed.map(p=>({...p,volume:protrusion}))];
   for(const other of obstacles){const overlap=other.volume.intersect(other.solid).volumeMm3?.()??0;if(overlap>.05)throw new Error(`Argolla ${a.name}: interfiere con ${other.name} (${overlap.toFixed(2)} mm³).`);}
   const box=outer.boundingBox;
   if(typeof getComponentBounds==='function')for(const c of state.components||[]){if(c.active===false)continue;const b=getComponentBounds(c);if(box.max.x>b.minX&&box.min.x<b.maxX&&box.max.y>b.minY&&box.min.y<b.maxY&&box.max.z>b.minZ&&box.min.z<b.maxZ)throw new Error(`Argolla ${a.name}: invade la envolvente reservada de ${c.name}.`);}
   let joined=host.union(ring);if(countBodies(joined)!==1)throw new Error(`Argolla ${a.name}: no queda integrada en un único cuerpo continuo.`);
   // La pieza de color es la argolla completa que sobresale de la tapa. La geometría de la tapa conserva la unión
   // (STL de un color); `splitGeometry` es la tapa sin argolla, complementaria, para el visor y el multicolor.
   const colored=removeExactZeroAreaTriangles(THREE,protrusion.toGeometry()).geometry;
   const overlap=CSG.fromGeometry(colored).intersect(wallOnly).volumeMm3?.()??0,joinedBodiesBeforeInset=countBodies(joined);
   if(overlap>.02)throw new Error(`Argolla ${a.name}: la zona de color se solapa con la tapa (${overlap.toFixed(3)} mm³).`);
   target.splitGeometry||=target.geometry;
   const joinedRaw=joined.toGeometry(),zeroAreaCleanup=removeExactZeroAreaTriangles(THREE,joinedRaw);let joinedGeometry=zeroAreaCleanup.geometry;
   const joinedReport=root.GeometryEngine?.validate?.(joinedGeometry,`Argolla ${a.name}`);
   if(joinedReport?.degenerateTris>0){
    let canonical=CSG.fromGeometry(joinedGeometry).toGeometry(),canonicalReport=root.GeometryEngine.validate(canonical,`Argolla ${a.name}`);
    if(canonicalReport.degenerateTris>0){const cleaned=removeExactZeroAreaTriangles(THREE,canonical);if(cleaned.geometry!==canonical)canonical.dispose();canonical=cleaned.geometry;canonicalReport=root.GeometryEngine.validate(canonical,`Argolla ${a.name}`);}
    if(!canonicalReport.passed||canonicalReport.openEdges>0||canonicalReport.nonManifoldEdges>0||canonicalReport.degenerateTris>0){canonical.dispose();joinedGeometry.dispose();throw new Error(`Argolla ${a.name}: la unión conserva defectos de malla tras canonicalizar y retirar facetas de área exactamente cero (${canonicalReport.issues.join(', ')}).`);}
    joinedGeometry.dispose();joinedGeometry=canonical;
   }
   target.geometry=joinedGeometry;
   placed.push({name:`Argolla ${a.name}`,solid:protrusion});
   parts.push({id:`keyring_${a.id}`,name:`Color argolla · ${a.name}`,purpose:'Inserto multicolor ANCLAJE-01, alojado en la argolla integrada',geometry:colored,color:a.color,opacity:1,ink:true,overlay:true,host:a.target,explodeDir:new THREE.Vector3()});
   root.__keyringReports.push({id:a.id,name:a.name,slidMm:Number(dz.toFixed(2)),nearThread,target:a.target,contactVolMm3:contactVol,connectedBodies:countBodies(joined),connectedBodiesBeforeInset:joinedBodiesBeforeInset,insetOverlapMm3:overlap,position:point.toArray(),normal:normal.toArray(),exactZeroAreaTrianglesRemoved:zeroAreaCleanup.removed});
   outer.dispose();
  };
  // BODY-STABILITY-01A: en una carcasa circular, `zMm` es una posición relativa a la profundidad total y la pieza elegida puede no tener sitio en ese punto
  // (rosca, pieza vecina). Si la posición pedida choca, la argolla se desliza por su misma pieza al punto válido más cercano; si ninguno cabe, se conserva el error original.
  for(const a of rows){
   try{place(a,0);}
   catch(err){
    if(!isCirc||paramError.test(err.message))throw err;
    const t=parts.find(p=>p.id===a.target),bare=t&&(t.splitGeometry||t.geometry);if(!bare)throw err;
    bare.computeBoundingBox();const bb=bare.boundingBox,half=Math.max(0,(bb.max.z-bb.min.z)/2-(a.widthMm/2+a.reinforcementMm));
    const axial0=half*clamp(a.zMm/Math.max(1,Number(env.totalOuterD||0)/2),-1,1),goals=new Set([half,-half]);
    for(let d=-Math.floor(half);d<=half;d++)goals.add(d);
    const order=[...goals].filter(g=>Math.abs(g-axial0)>1e-6).sort((p,q)=>Math.abs(p-axial0)-Math.abs(q-axial0)||p-q);
    let placedOk=false;
    for(const g of order){try{place(a,g-axial0);placedOk=true;break;}catch(e2){if(paramError.test(e2.message))throw e2;}}
    if(!placedOk)throw err;
   }
  }
  return parts;
 }
 root.KeyringAnchors={ensure,apply,create:()=>({id:uid(),name:'Argolla nueva',enabled:true,target:'front_shell',surface:'+x',angleDeg:0,uMm:0,zMm:0,rotationDeg:0,lengthMm:14,widthMm:8,holeDiaMm:4.5,thicknessMm:3,reinforcementMm:2,color:'#E90045'})};
})(typeof window!=='undefined'?window:self);
