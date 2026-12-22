/* Serializador 3MF multicolor: un objeto ensamblado con subpartes independientes. */
(function(root){
  'use strict';
  const NS='http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function meshData(geometry){
    const attr=geometry?.attributes?.position;
    if(!attr||attr.count<3)throw new Error('El 3MF contiene una pieza sin vértices.');
    const cornerCount=geometry.index?geometry.index.count:attr.count;
    if(cornerCount%3)throw new Error('La malla no contiene triángulos completos.');
    const lookup=new Map(),vertices=[],triangles=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const indexAt=i=>geometry.index?geometry.index.getX(i):i;
    const getVertex=i=>{
      const k=indexAt(i),xyz=[Math.fround(attr.getX(k)),Math.fround(attr.getY(k)),Math.fround(attr.getZ(k))];
      if(!xyz.every(Number.isFinite))throw new Error('El 3MF contiene una coordenada no finita.');
      for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],xyz[axis]);max[axis]=Math.max(max[axis],xyz[axis]);}
      const key=xyz.map(v=>v===0?'0':String(v)).join(',');
      let id=lookup.get(key);
      if(id===undefined){id=vertices.length;lookup.set(key,id);vertices.push(xyz);}
      return id;
    };
    for(let i=0;i<cornerCount;i+=3){
      const tri=[getVertex(i),getVertex(i+1),getVertex(i+2)];
      if(new Set(tri).size!==3)throw new Error('La malla contiene un triángulo degenerado.');
      triangles.push(tri);
    }
    let volume6=0;
    for(const [ia,ib,ic] of triangles){const a=vertices[ia],b=vertices[ib],c=vertices[ic];volume6+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);}
    const volumeMm3=volume6/6;
    if(!(volumeMm3>0))throw new Error('La malla 3MF debe tener orientación exterior y volumen positivo.');
    return{vertices,triangles,bounds:{min,max},volumeMm3};
  }
  const P_NS='http://schemas.microsoft.com/3dmanufacturing/production/2015/06',B_NS='http://schemas.bambulab.com/package/2021';
  const uuid=(a,b)=>`${a.toString(16).padStart(8,'0')}-${b.toString(16).padStart(4,'0')}-4c03-9d28-80fed5dfa1dc`;
  const num=v=>{const r=Math.round(v*1e6)/1e6;return r===0?'0':String(r);};
  /* IMPORTANTE: Flash Studio solo conserva los componentes como partes de un objeto si Application empieza por "BambuStudio-";
     con otro productor (o una versión anterior a la de Flash Studio, 02.04.00.02) avisa de \"OrcaSlicer antiguo, cargar solo geometría\" o registra "3mf from other vendor, split as instance" y separa cada pieza en un objeto distinto.
     El valor es un marcador de compatibilidad de formato; el generador real queda en Designer. */
  /* Estructura idéntica a la que guarda Flash Studio (Orca/Bambu): un único objeto ensamblado cuyos componentes
     (p:path) apuntan a mallas independientes; Metadata/model_settings.config declara las partes y el extrusor
     (filamento) de cada una. Cada malla se guarda centrada en su propia caja y su componente la devuelve a la
     posición absoluta del montaje, de modo que carcasa y letras no se desplazan entre sí. */
  function buildModel({title,parts,bed=[110,110]}){
    if(!Array.isArray(parts)||!parts.length)throw new Error('No hay piezas para crear el objeto 3MF.');
    const slots=[];
    const prepared=parts.map((part,i)=>{
      const color=String(part.color||'').toUpperCase();
      if(!/^#[0-9A-F]{6}$/.test(color))throw new Error(`Color 3MF no válido para ${part.id}.`);
      const mesh=meshData(part.geometry);
      if(!slots.includes(color))slots.push(color);
      const {min,max}=mesh.bounds,center=[0,1,2].map(k=>Math.fround((min[k]+max[k])/2));
      return{...part,color,mesh,partId:part.id,id:i+1,extruder:slots.indexOf(color)+1,center};
    });
    const assemblyId=prepared.length+1,objPath=`/3D/Objects/${String(title).replace(/[^A-Za-z0-9_-]+/g,'_')}_1.model`;
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const p of prepared)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p.mesh.bounds.min[k]);hi[k]=Math.max(hi[k],p.mesh.bounds.max[k]);}
    // Una sola traslación del elemento <build> coloca el conjunto en la cama: base en Z=0 y caja centrada.
    const place=[bed[0]-(lo[0]+hi[0])/2,bed[1]-(lo[1]+hi[1])/2,-lo[2]];
    const matrix=c=>`1 0 0 ${num(c[0])} 0 1 0 ${num(c[1])} 0 0 1 ${num(c[2])} 0 0 0 1`;
    const affine=c=>`1 0 0 0 1 0 0 0 1 ${num(c[0])} ${num(c[1])} ${num(c[2])}`;
    const objects=prepared.map(p=>{
      const c=p.center;
      const vertices=p.mesh.vertices.map(v=>`<vertex x="${num(v[0]-c[0])}" y="${num(v[1]-c[1])}" z="${num(v[2]-c[2])}"/>`).join('');
      const triangles=p.mesh.triangles.map(t=>`<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('');
      return`<object id="${p.id}" p:UUID="${uuid(p.id,1)}" type="model"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object>`;
    }).join('');
    const head=`<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="es-CO" xmlns="${NS}" xmlns:BambuStudio="${B_NS}" xmlns:p="${P_NS}" requiredextensions="p">`;
    const objectsModel=`${head}<metadata name="BambuStudio:3mfVersion">1</metadata><resources>${objects}</resources><build/></model>`;
    const components=prepared.map(p=>`<component p:path="${objPath}" objectid="${p.id}" p:UUID="${uuid(p.id,2)}" transform="${affine(p.center)}"/>`).join('');
    const rootModel=`${head}<metadata name="Application">BambuStudio-02.04.00.02</metadata><metadata name="Designer">DD_BODY_STUDIO</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">${esc(title)}</metadata><resources><object id="${assemblyId}" p:UUID="${uuid(assemblyId,3)}" type="model"><components>${components}</components></object></resources><build p:UUID="${uuid(0,4)}"><item objectid="${assemblyId}" p:UUID="${uuid(assemblyId,5)}" transform="${affine(place)}" printable="1"/></build></model>`;
    const partCfg=prepared.map(p=>`<part id="${p.id}" subtype="normal_part"><metadata key="name" value="${esc(p.name)}"/><metadata key="matrix" value="${matrix(p.center)}"/><metadata key="source_object_id" value="0"/><metadata key="source_volume_id" value="${p.id-1}"/><metadata key="extruder" value="${p.extruder}"/></part>`).join('');
    const modelSettings=`<?xml version="1.0" encoding="UTF-8"?>\n<config><object id="${assemblyId}"><metadata key="name" value="${esc(title)}"/><metadata key="extruder" value="${prepared[0].extruder}"/>${partCfg}</object><plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value=""/><metadata key="locked" value="false"/><model_instance><metadata key="object_id" value="${assemblyId}"/><metadata key="instance_id" value="0"/><metadata key="identify_id" value="${assemblyId*100}"/></model_instance></plate><assemble><assemble_item object_id="${assemblyId}" instance_id="0" transform="${affine(place)}" offset="0 0 0"/></assemble></config>`;
    const modelRels=`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="${objPath}" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
    const files=[
      {name:'[Content_Types].xml',data:CONTENT_TYPES},
      {name:'_rels/.rels',data:ROOT_RELS},
      {name:'3D/3dmodel.model',data:rootModel},
      {name:'3D/_rels/3dmodel.model.rels',data:modelRels},
      {name:objPath.slice(1),data:objectsModel},
      {name:'Metadata/model_settings.config',data:modelSettings},
      {name:'Metadata/project_settings.config',data:root.FlashStudioProfile.build(slots)}
    ];
    return{files,xml:rootModel,assemblyId,filamentColors:slots,placement:place,parts:prepared.map(p=>({id:p.partId,name:p.name,color:p.color,objectId:p.id,extruder:p.extruder,vertices:p.mesh.vertices.length,triangles:p.mesh.triangles.length,bounds:p.mesh.bounds,volumeMm3:p.mesh.volumeMm3,offset:p.center}))};
  }
  const CONTENT_TYPES='<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="application/xml"/></Types>';
  const ROOT_RELS='<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  root.Multicolor3MF={buildModel};
})(typeof window!=='undefined'?window:globalThis);
