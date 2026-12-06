import { BufferGeometry, Float32BufferAttribute, FontLoader } from '../vendor/three/build/three.module.js';
import { getManifoldModule } from '../vendor/manifold-3d/lib/wasm.js';

const FONT_FILES = { droid_sans_bold:'droid_sans_bold.typeface.json', droid_sans_mono:'droid_sans_mono_regular.typeface.json', optimer_bold:'optimer_bold.typeface.json', helvetiker_bold:'helvetiker_bold.typeface.json', droid_serif_bold:'droid_serif_bold.typeface.json', gentilis_bold:'gentilis_bold.typeface.json' };
export async function createGeometryEngine() {
  const { CrossSection } = await getManifoldModule();
  const loadedFonts = await Promise.all(Object.entries(FONT_FILES).map(async ([id,file]) => {
    const response = await fetch(new URL(`../assets/fonts-json/${file}`, import.meta.url));
    if (!response.ok) throw new Error(`No se pudo cargar la fuente local ${id} (${response.status}).`);
    return [id, new FontLoader().parse(await response.json())];
  }));
  const fonts = Object.fromEntries(loadedFonts);

  function closedPolygon(points) {
    const out = points.map(p => [Number(p[0]), Number(p[1])]);
    if (out.length < 3 || out.some(p => p.some(v => !Number.isFinite(v)))) throw new TypeError('A profile needs at least three finite points.');
    return out;
  }

  function roundedRectangle(width, height, radius, steps = 12) {
    const r = Math.min(radius, width / 2, height / 2);
    const corners = [[width/2-r,height/2-r,0],[ -width/2+r,height/2-r,90],[-width/2+r,-height/2+r,180],[width/2-r,-height/2+r,270]];
    const points=[];
    for(const [cx,cy,start] of corners) for(let i=0;i<=steps;i++){const a=(start+i*90/steps)*Math.PI/180;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
    return closedPolygon(points);
  }

  function baseProfile(params) {
    const { width, height, shape, cornerRadius, holePosition, holeDiameter } = params;
    if (!(width > 0 && height > 0)) throw new RangeError('Base dimensions must be positive.');
    let outer;
    if (shape === 'rectangular') outer = CrossSection.square([width,height], true);
    else if (shape === 'rounded' || shape === 'tag') outer = new CrossSection(roundedRectangle(width,height,shape==='tag'?Math.min(height*.25,cornerRadius):cornerRadius));
    else if (shape === 'oval') outer = CrossSection.circle(1,128).scale([width/2,height/2]);
    else throw new TypeError(`Unsupported base shape: ${shape}`);
    if (holePosition === 'none') return outer;
    if (!(holeDiameter > 0 && holeDiameter < Math.min(width,height))) { outer.delete(); throw new RangeError('Hole diameter is outside the base dimensions.'); }
    const edge=params.holeEdgeMargin??3.2;
    const x = holePosition === 'left' ? -width/2 + edge + holeDiameter/2 + (params.holeOffsetX??0) : holePosition === 'right' ? width/2-edge-holeDiameter/2+(params.holeOffsetX??0) : (params.holeOffsetX??0);
    const y = holePosition === 'top' ? height/2-edge-holeDiameter/2+(params.holeOffsetY??0) : (params.holeOffsetY??0);
    const hole = CrossSection.circle(holeDiameter/2,96).translate([x,y]);
    const clearance = CrossSection.circle(holeDiameter/2+0.25,96).translate([x,y]);
    const inside=outer.intersect(clearance),insideArea=inside.area(),clearanceArea=clearance.area();
    inside.delete();clearance.delete();
    if(clearanceArea-insideArea>1e-5){outer.delete();hole.delete();throw new RangeError('Through-hole clearance is under 0.25 mm or outside the base.');}
    const result=outer.subtract(hole); outer.delete(); hole.delete();
    return result;
  }

  function profileFromText(text, size, fontId, letterSpacing, offsetX=0, offsetY=0) {
    const font=fonts[fontId];
    if(!font) throw new Error(`Unsupported local font: ${fontId}`);
    for(const glyph of [...text]) if (!font.data.glyphs[glyph]) throw new Error(`Font ${fontId} has no glyph for ${JSON.stringify(glyph)}.`);
    let cursorX=0;const fontScale=size/font.data.resolution,loops=[];
    for(const glyph of [...text]){const chars=font.generateShapes(glyph,size);for(const shape of chars){const extracted=shape.extractPoints(24);for(const contour of [extracted.shape,...extracted.holes])loops.push(contour.map(p=>[p.x+cursorX,p.y]));}cursorX+=font.data.glyphs[glyph].ha*fontScale+letterSpacing;}
    if(!loops.length) throw new Error('Font produced no text contours.');
    const pts=loops.flat();
    const bounds=pts.reduce((b,p)=>({minX:Math.min(b.minX,p[0]),minY:Math.min(b.minY,p[1]),maxX:Math.max(b.maxX,p[0]),maxY:Math.max(b.maxY,p[1])}),{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity});
    const rawW=bounds.maxX-bounds.minX,rawH=bounds.maxY-bounds.minY;
    if(!(rawW>0&&rawH>0&&Number.isFinite(rawW)&&Number.isFinite(rawH)))throw new RangeError('Text has invalid local font metrics.');
    const polygons=loops.map(loop=>loop.map(([x,y])=>[x-(bounds.minX+bounds.maxX)/2+offsetX,y-(bounds.minY+bounds.maxY)/2+offsetY]));
    const profile=new CrossSection(polygons,'EvenOdd');
    const textBounds={width:rawW,height:rawH};
    return {profile,textBounds};
  }

  function componentCount(solid) { const parts=solid.decompose(); for(const part of parts)part.delete(); return parts.length; }

  function build(params) {
    const normalized={shape:'rounded',width:80,height:28,thickness:3.2,cornerRadius:4,holePosition:'left',holeDiameter:5,holeEdgeMargin:3.2,text:'DIEGODEBIAN',fontId:'droid_sans_bold',textSize:8.5,textHeight:1.4,letterSpacing:0,textMargin:2,marginX:2,marginY:2,autoSize:false,...params};
    if(!['rounded','rectangular','oval','tag'].includes(normalized.shape))throw new TypeError(`Unsupported base shape: ${normalized.shape}`);
    if(!['left','right','top','none'].includes(normalized.holePosition))throw new TypeError(`Unsupported hole position: ${normalized.holePosition}`);
    for(const key of ['width','height','thickness','cornerRadius','holeDiameter','holeEdgeMargin','textSize','textHeight','letterSpacing','textMargin','marginX','marginY']) if(!Number.isFinite(normalized[key])) throw new TypeError(`${key} must be finite.`);
    if(normalized.width<=0||normalized.height<=0||normalized.thickness<=0||normalized.textHeight<=0||normalized.textSize<=0||normalized.textMargin<0||normalized.marginX<0||normalized.marginY<0||normalized.cornerRadius<0||normalized.letterSpacing<0) throw new RangeError('Dimensions and font sizes must be positive; spacing, margins and corner radius cannot be negative.');
    let base2d=null,text2d=null,base=null,text=null,single=null,holeZone=null;
    try {
      const measured=profileFromText(normalized.text,normalized.textSize,normalized.fontId,normalized.letterSpacing);
      const textBounds=measured.textBounds; measured.profile.delete();
      const holeClearance=normalized.holePosition==='none'?0:normalized.holeDiameter+2*normalized.holeEdgeMargin;
      const tagExtra=normalized.shape==='tag'?4:0,ovalX=normalized.shape==='oval'?6:0,ovalY=normalized.shape==='oval'?3:0;
      if(normalized.autoSize){
        if(normalized.holePosition==='left'||normalized.holePosition==='right'){
          normalized.width=Math.max(28,Math.ceil(textBounds.width+normalized.marginX*2+holeClearance+tagExtra+ovalX));
          normalized.height=Math.max(16,Math.ceil(Math.max(textBounds.height+normalized.marginY*2,holeClearance)+ovalY));
        } else if(normalized.holePosition==='top'){
          normalized.width=Math.max(28,Math.ceil(textBounds.width+normalized.marginX*2+ovalX));
          normalized.height=Math.max(20,Math.ceil(textBounds.height+normalized.marginY*2+holeClearance+ovalY));
        } else {
          normalized.width=Math.max(26,Math.ceil(textBounds.width+normalized.marginX*2+ovalX));
          normalized.height=Math.max(16,Math.ceil(textBounds.height+normalized.marginY*2+ovalY));
        }
      }
      base2d=baseProfile(normalized);
      const defaultOffsetX=normalized.holePosition==='left'?holeClearance*.42:normalized.holePosition==='right'?-holeClearance*.42:0;
      const defaultOffsetY=normalized.holePosition==='top'?-holeClearance*.42:0;
      const offsetX=defaultOffsetX+(normalized.textOffsetX??0),offsetY=defaultOffsetY+(normalized.textOffsetY??0);
      const textProfile=profileFromText(normalized.text,normalized.textSize,normalized.fontId,normalized.letterSpacing,offsetX,offsetY);
      text2d=textProfile.profile;
      if(textBounds.width/2+Math.abs(offsetX)>normalized.width/2-normalized.marginX+1e-5||textBounds.height/2+Math.abs(offsetY)>normalized.height/2-normalized.marginY+1e-5) throw new RangeError(`Text extends beyond the base boundary (${textBounds.width.toFixed(2)} x ${textBounds.height.toFixed(2)} mm).`);
      if(normalized.holePosition!=='none'){
        const edge=normalized.holeEdgeMargin??3.2;
        const holeX=normalized.holePosition==='left'?-normalized.width/2+edge+normalized.holeDiameter/2+(normalized.holeOffsetX??0):normalized.holePosition==='right'?normalized.width/2-edge-normalized.holeDiameter/2+(normalized.holeOffsetX??0):(normalized.holeOffsetX??0);
        const holeY=normalized.holePosition==='top'?normalized.height/2-edge-normalized.holeDiameter/2+(normalized.holeOffsetY??0):(normalized.holeOffsetY??0);
        holeZone=CrossSection.circle(normalized.holeDiameter/2,96).translate([holeX,holeY]);
        const collision=text2d.intersect(holeZone),collisionArea=collision.area();collision.delete();
        if(collisionArea>1e-7) throw new Error('Text collides with the through-hole clearance zone.');
      }
      const outsideProfile=text2d.subtract(base2d),outsideArea=outsideProfile.area();outsideProfile.delete();
      if(outsideArea>1e-7) throw new RangeError(`Text contours extend outside the ${normalized.shape} base by ${outsideArea.toFixed(6)} mm2.`);
      base=base2d.extrude(normalized.thickness);
      text=text2d.extrude(normalized.textHeight).translate([0,0,normalized.thickness]);
      if(base.status()!=='NoError'||text.status()!=='NoError') throw new Error('Manifold rejected an invalid solid.');
      single=base.add(text);
      const baseComponents=componentCount(base),textComponents=componentCount(text),singleComponents=componentCount(single);
      if(single.status()!=='NoError'||singleComponents!==1) throw new Error('The text and base do not form one connected solid.');
      const overlap=base.intersect(text);
      if(Math.abs(overlap.volume())>1e-7) throw new Error('Base and text overlap in volume; the multicolor parts must only contact.');
      overlap.delete();
      let released=false;
      return {
        baseSolid:base,textSolid:text,singleSolid:single,
        basePositions:solidPositions(base),textPositions:solidPositions(text),singlePositions:solidPositions(single),
        createThreeGeometries(){if(released)throw new Error('BuildResult was released.');return {base:toThreeGeometry(base),text:toThreeGeometry(text),single:toThreeGeometry(single)};},
        meta:{text:normalized.text,fontId:normalized.fontId,letterSpacingMm:normalized.letterSpacing,shape:normalized.shape,units:'mm',orientation:'Z-up',textBoundsMm:textBounds,effectiveWidthMm:normalized.width,effectiveHeightMm:normalized.height,textOffsetMm:[offsetX,offsetY],baseComponents,textComponents,singleComponents},
        release(){if(released)return;released=true;for(const s of [base,text,single])s?.delete();for(const c of [base2d,text2d,holeZone])c?.delete();}
      };
    } catch(error) { for(const s of [base,text,single])s?.delete();base2d?.delete();text2d?.delete();holeZone?.delete();throw error; }
  }

  function solidPositions(solid) {
    const mesh=solid.getMesh(),positions=[];
    for(const id of mesh.triVerts) for(let axis=0;axis<3;axis++) positions.push(mesh.vertProperties[id*mesh.numProp+axis]);
    return positions;
  }

  function toThreeGeometry(solid) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(solidPositions(solid),3));
    geometry.computeVertexNormals();
    return geometry;
  }

  function boolean(a,b,operation) {
    if(!['union','difference','intersection'].includes(operation)) throw new TypeError(`Unsupported boolean operation: ${operation}`);
    const result=operation==='union'?a.add(b):operation==='difference'?a.subtract(b):a.intersect(b);
    if(result.status()!=='NoError') { result.delete(); throw new Error(`Manifold boolean ${operation} failed.`); }
    return result;
  }

  function writeBinarySTL(solid, label='DD Keychain Studio') {
    if(solid.status()!=='NoError'||solid.volume()<=0) throw new Error('Cannot export a failed or zero-volume solid.');
    const mesh=solid.getMesh(),count=mesh.triVerts.length/3,buffer=new ArrayBuffer(84+count*50),view=new DataView(buffer);
    const header = new TextEncoder().encode(`${label} | mm | Z-up`.slice(0,80));
    new Uint8Array(buffer,0,header.length).set(header);view.setUint32(80,count,true);
    let offset=84;
    for(let i=0;i<count;i++){
      const tri=[0,1,2].map(j=>Array.from({length:3},(_,k)=>mesh.vertProperties[mesh.triVerts[3*i+j]*mesh.numProp+k]));
      const n=cross3(sub3(tri[1],tri[0]),sub3(tri[2],tri[0])),length=Math.hypot(...n);
      if(!Number.isFinite(length)||length<=0)throw new Error(`Invalid triangle normal at ${i}.`);
      for(const v of [...n.map(x=>x/length),...tri.flat()]){view.setFloat32(offset,v,true);offset+=4;}view.setUint16(offset,0,true);offset+=2;
    }
    return {bytes:new Uint8Array(buffer),triangles:count,byteLength:buffer.byteLength};
  }
  const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub3=(a,b)=>a.map((v,i)=>v-b[i]);
  return {build,boolean,writeBinarySTL};
}
