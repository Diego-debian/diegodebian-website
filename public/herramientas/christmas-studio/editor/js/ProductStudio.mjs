import * as THREE from '../vendor/three/build/three.module.js';
import { AppConfig } from './AppConfig.mjs';
import TemplateLibrary from './TemplateLibrary.mjs';
import { createGeometryEngine } from './GeometryEngine.mjs';
import { validateBuild } from './MeshValidator.mjs';
import { createExports, buildProjectJSON } from './ExportManager.mjs';
import { Viewport3D } from './Viewport3D.mjs';
import { createVilla, shapePath } from './VillaTemplate.mjs';

const $ = id => document.getElementById(id);
const PALETTES = [
  { id:'classic', name:'Bosque y marfil', colors:['#F5F1E8','#FFF8E8','#173D32','#C6A55A'] },
  { id:'night', name:'Noche de pino', colors:['#173D32','#FFF8E8','#D71920','#C6A55A'] },
  { id:'red', name:'Rojo de fiesta', colors:['#D71920','#FFF8E8','#173D32','#F4D000'] },
  { id:'snow', name:'Invierno suave', colors:['#EFF4F2','#173D32','#A44736','#C6A55A'] },
];
const SAMPLE_COLORS = [['Negro','#101010'],['Blanco','#FFFFFF'],['Rojo','#D71920'],['Amarillo','#F4D000']];
const GROUPS = [['base','Base'],['text','Texto'],['deco1','Decoración 1'],['deco2','Decoración 2']];
const CATALOG_COLORS = { base:'#F5F1E8', text:'#FFF8E8', deco1:'#173D32', deco2:'#C6A55A' };
const FEATURED = [
  { id:'villa', name:'Villa navideña', subtitle:'Una casa iluminada, pinos y paisaje abierto alrededor de tu nombre.', badge:'Diseño especial', art:'villa' },
  { id:'forest_band', name:'Bosque con banda', subtitle:'Pinos, estrellas y un nombre enmarcado entre escenas abiertas.', badge:'Favorito', art:'forest_band' },
  { id:'tree', name:'Pino festivo', subtitle:'Ramas escalonadas y detalles de temporada en una forma reconocible.', badge:'Clásico', art:'tree' },
  { id:'snowflake', name:'Copos con nombre', subtitle:'Un copo simétrico con el nombre integrado en el centro.', badge:'Calado natural', art:'snowflake' },
  { id:'winter_crown', name:'Corona de invierno', subtitle:'Ramas y bayas forman un marco calado alrededor del nombre.', badge:'Nuevo', art:'winter_crown' },
  { id:'dog_paw', name:'Mascota navideña', subtitle:'Una huella con el nombre de quien también celebra en familia.', badge:'Para regalar', art:'dog_paw' },
];
const CLASSIC_IDS = ['tree','reindeer','snowman','star','bauble','dog_paw'];
const CLASSIC_NAMES = { tree:'Árbol de Navidad', reindeer:'Reno', snowman:'Muñeco de nieve', star:'Estrella', bauble:'Esfera navideña', dog_paw:'Huella de mascota' };
const SIZE_MAP = { small:[70,80.5], medium:[80,92], large:[90,103.5] };
let engine, buildResult, state = null, timer, stale = true, colorEditOpen = false;

function message(text){const el=$('toast');el.textContent=text;el.classList.add('visible');clearTimeout(el._timer);el._timer=setTimeout(()=>el.classList.remove('visible'),2600);}
function setStatus(status,text){const el=$('validation');el.dataset.state=status;el.lastElementChild.textContent=text;}
function download(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2500);}
function svgArt(templateId,colors){
  if(templateId!=='villa')return TemplateLibrary.generatePreviewSvg(templateId,{base:colors.base,text:colors.text,deco1:colors.deco1,deco2:colors.deco2});
  const {raw}=createVilla(80,92,'FAMILIA',null,8.5);
  const paths=[];
  const add=(shape,color)=>paths.push(`<path d="${shapePath(shape)}" fill="${color}" fill-rule="evenodd"/>`);
  add(raw.base,colors.base);for(const shape of raw.baseRail)add(shape,colors.base);for(const shape of raw.deco1)add(shape,colors.deco1);for(const shape of raw.deco2)add(shape,colors.deco2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-44 -50 88 100"><g transform="scale(1,-1)">${paths.join('')}</g><text x="0" y="2" text-anchor="middle" font-family="Georgia,serif" font-size="7" font-weight="bold" fill="${colors.text}">FAMILIA</text></svg>`;
}
function renderCatalog(){
  const root=$('featured-grid');root.replaceChildren();
  for(const item of FEATURED){
    const card=document.createElement('button');card.type='button';card.className='product-card';card.dataset.template=item.id;
    const art=document.createElement('div');art.className='product-art';art.innerHTML=svgArt(item.id,CATALOG_COLORS);
    const badge=document.createElement('span');badge.className='product-badge';badge.textContent=item.badge;art.append(badge);
    const info=document.createElement('div');info.className='product-info';info.innerHTML=`<strong>${item.name}</strong><p>${item.subtitle}</p><span class="product-action">PERSONALIZAR <b>→</b></span>`;
    card.append(art,info);card.addEventListener('click',()=>openTemplate(item.id));root.append(card);
  }
  const classic=$('classic-grid');classic.replaceChildren();
  for(const id of CLASSIC_IDS){
    const card=document.createElement('button');card.type='button';card.className='classic-card';card.dataset.template=id;
    const svg=new DOMParser().parseFromString(TemplateLibrary.generatePreviewSvg(id,CATALOG_COLORS),'image/svg+xml').documentElement;
    card.append(document.importNode(svg,true),document.createTextNode(CLASSIC_NAMES[id]));card.addEventListener('click',()=>openTemplate(id));classic.append(card);
  }
}
function renderPalettes(){
  const root=$('palette-grid');root.replaceChildren();
  for(const palette of PALETTES){
    const button=document.createElement('button');button.type='button';button.className='palette-choice';button.dataset.palette=palette.id;button.setAttribute('aria-pressed','false');
    const name=document.createElement('strong');name.textContent=palette.name;
    const swatches=document.createElement('span');swatches.className='palette-swatches';
    ['Base','Nombre','Decoración','Detalle'].forEach((label,index)=>{const item=document.createElement('span');item.className='palette-swatch';const color=document.createElement('i');color.style.backgroundColor=palette.colors[index];const caption=document.createElement('small');caption.textContent=label;item.append(color,caption);swatches.append(item);});
    button.append(name,swatches);button.addEventListener('click',()=>applyPalette(palette));root.append(button);
  }
  const groups=$('custom-colors');groups.replaceChildren();
  for(const [key,label] of GROUPS){
    const row=document.createElement('div');row.className='color-group';
    const title=document.createElement('span');title.textContent=label;
    const input=document.createElement('input');input.type='color';input.id=`color-${key}`;input.setAttribute('aria-label',`Color ${label}`);
    const samples=document.createElement('div');samples.className='swatch-row';
    for(const [sampleName,hex] of SAMPLE_COLORS){const swatch=document.createElement('button');swatch.type='button';swatch.title=`${sampleName} ${hex}`;swatch.setAttribute('aria-label',`${sampleName} para ${label}`);swatch.style.backgroundColor=hex;swatch.addEventListener('click',()=>{input.value=hex;state.colors[key]=hex;selectPalette(null);queueBuild();});samples.append(swatch);}
    row.append(title,input,samples);groups.append(row);
  }
  $('edit-colors').addEventListener('click',()=>{colorEditOpen=!colorEditOpen;groups.hidden=!colorEditOpen;$('edit-colors').textContent=colorEditOpen?'Ocultar colores':'Editar colores';});
}
function applyPalette(palette){GROUPS.forEach(([key],i)=>{state.colors[key]=palette.colors[i];const input=$(`color-${key}`);if(input)input.value=palette.colors[i];});selectPalette(palette.id);queueBuild();}
function selectPalette(id){document.querySelectorAll('.palette-choice').forEach(b=>b.setAttribute('aria-pressed',b.dataset.palette===id?'true':'false'));}
function scaledShape(shape,sx,sy){
  const extracted=shape.extractPoints(64),out=new THREE.Shape();
  for(const [index,p] of extracted.shape.entries()){const x=p.x*sx,y=p.y*sy;if(index===0)out.moveTo(x,y);else out.lineTo(x,y);}out.closePath();
  for(const loop of extracted.holes){const hole=new THREE.Path();for(const [index,p] of loop.entries()){const x=p.x*sx,y=p.y*sy;if(index===0)hole.moveTo(x,y);else hole.lineTo(x,y);}hole.closePath();out.holes.push(hole);}
  return out;
}
function villaAtSize(width,height){
  const {raw}=createVilla(80,92,state.name||'diegodebian',null,8.5),sx=width/80,sy=height/92;
  return {...raw,base:scaledShape(raw.base,sx,sy),baseRail:raw.baseRail.map(s=>scaledShape(s,sx,sy)),deco1:raw.deco1.map(s=>scaledShape(s,sx,sy)),deco2:raw.deco2.map(s=>scaledShape(s,sx,sy)),centralBand:raw.centralBand?scaledShape(raw.centralBand,sx,sy):null};
}
function currentState(){
  const [width,height]=SIZE_MAP[$('size').value];
  const isVilla=state.templateId==='villa';
  return { ...AppConfig.defaults, templateId:state.templateId, name:$('name').value.trim(),year:$('year').value.trim(),message:$('message').value.trim(),width,height,thickness:Number($('thickness').value),reliefHeight:1.2,holeEnabled:isVilla?false:$('hole-enabled').checked,holeDiameter:Number($('hole-diameter').value),holePosition:$('hole-position').value,fontId:$('font').value,textSize:Number($('text-size').value),textPositionMm:Number($('text-position').value),colors:{...state.colors} };
}
function updateHoleControl(){
  const villa=state.templateId==='villa';$('hole-enabled').disabled=villa;$('hole-enabled').checked=true;
  $('hole-note').textContent=villa?'Anillo con agujero integrado en el diseño.':(state.templateId==='forest_band'||state.templateId==='winter_crown'?'Al mover el agujero, el ojal superior se adapta a esa ubicación.':'Posición segura definida por cada plantilla.');
  $('hole-position-wrap').hidden=villa;$('hole-size-wrap').hidden=villa;
  const options=state.templateId==='forest_band'?[['top','Superior'],['upperLeft','Superior izquierda'],['upperRight','Superior derecha']]:state.templateId==='winter_crown'?[['top','Superior'],['upperLeft','Lateral izquierda'],['upperRight','Lateral derecha']]:[['top','Superior, definida por el diseño']];
  const position=$('hole-position');position.replaceChildren(...options.map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;return option;}));position.value='top';
}
function openTemplate(id){
  const featured=FEATURED.find(item=>item.id===id),name=featured?.name||CLASSIC_NAMES[id]||TemplateLibrary.getById(id).name;
  state={templateId:id,colors:{...AppConfig.defaults.colors}};
  colorEditOpen=false;$('custom-colors').hidden=true;$('edit-colors').textContent='Editar colores';
  $('selected-name').textContent=name;$('template-chip').textContent=name;$('catalog-page').hidden=true;$('custom-page').hidden=false;
  $('name').value='diegodebian';$('year').value='';$('message').value='';$('size').value='medium';$('thickness').value='3.2';$('hole-enabled').checked=true;$('hole-diameter').value='3.5';$('font').value='droid_serif_bold';$('text-size').value='7.5';$('text-position').value='0';updateHoleControl();
  for(const input of $('custom-colors').querySelectorAll('input[type=color]'))input.value=state.colors[input.id.replace('color-','')];
  applyPalette(PALETTES[0]);selectPalette('classic');$('preview-caption-title').textContent=`${name} · diegodebian`;queueBuild();window.scrollTo({top:0,behavior:'smooth'});
}
function backToCatalog(){$('custom-page').hidden=true;$('catalog-page').hidden=false;buildResult?.release();buildResult=null;stale=true;Viewport3D.update(null,{colors:AppConfig.defaults.colors});window.scrollTo({top:0,behavior:'smooth'});}
function queueBuild(){
  stale=true;for(const id of ['export-3mf','export-stl','export-zip','export-json'])$(id).disabled=true;
  setStatus('working','Actualizando la vista del diseño…');clearTimeout(timer);timer=setTimeout(buildModel,100);
}
function buildModel(){
  let next;
  try{
    const input=currentState();AppConfig.validateState(input);
    const shapes=input.templateId==='villa'?villaAtSize(input.width,input.height):null;
    next=shapes?engine.buildParametric(input,shapes):engine.build(input);
    const validation=validateBuild(next,input,{topology:['villa','forest_band','winter_crown'].includes(input.templateId)});
    if(validation.status!=='PASS')throw new Error(validation.checks.filter(x=>x.status==='FAIL').map(x=>x.name+(x.detail?`: ${x.detail}`:'')).join('; ')||'La geometría no superó la validación.');
    Viewport3D.update(next,input);
    const old=buildResult;buildResult=next;old?.release();state={...state,templateId:input.templateId,colors:input.colors};stale=false;
    const [w,h,z]=next.meta.dimensionsMm;$('preview-size').textContent=`${w.toFixed(1)} × ${h.toFixed(1)} × ${z.toFixed(1)} mm`;
    $('parts-count').textContent=`${Object.keys(next.solids).length} grupos de color`;$('preview-caption-title').textContent=`${$('selected-name').textContent} · ${input.name||'Sin nombre'}`;
    const textSize=next.meta.textEffectiveSizeMm;$('text-fit').textContent=textSize?`Nombre ajustado a ${textSize.toFixed(1)} mm; año y mensaje quedan dentro de la zona disponible.`:'Texto pendiente de personalizar.';
    setStatus('pass','Diseño validado y listo para exportar.');for(const id of ['export-3mf','export-stl','export-zip','export-json'])$(id).disabled=false;
    $('loading')?.remove();window.__productStudio={state:structuredClone(input),meta:next.meta,validation:'PASS',exportReady:true};
  }catch(error){next?.release();buildResult=null;stale=true;setStatus('fail',`No se puede exportar: ${error.message}`);window.__productStudio={state:currentState(),validation:'FAIL',error:error.message,exportReady:false};}
}
function exportFile(kind){
  if(stale||!buildResult){message('Espera a que termine la validación.');return;}
  try{
    const input=currentState(),exports=createExports(buildResult,input),item=kind==='json'?{bytes:new TextEncoder().encode(buildProjectJSON(input)),mime:'application/json',filename:`christmas-${input.name||input.templateId}.json`}:exports[kind];
    download(new Blob([item.bytes],{type:item.mime}),item.filename);message('Archivo creado en tu equipo.');
  }catch(error){setStatus('fail',`No se pudo exportar: ${error.message}`);}
}
function bind(){
  $('back-catalog').addEventListener('click',backToCatalog);
  for(const id of ['name','year','message','thickness'])$(id).addEventListener('input',queueBuild);
  for(const id of ['size','hole-enabled','hole-diameter','hole-position','font','text-size','text-position'])$(id).addEventListener('change',queueBuild);
  $('custom-colors').addEventListener('input',event=>{const input=event.target.closest('input[type=color]');if(!input)return;state.colors[input.id.replace('color-','')]=input.value.toUpperCase();selectPalette(null);queueBuild();});
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',b===button?'true':'false');});Viewport3D.setViewMode(button.dataset.view);}));
  $('theme-toggle').addEventListener('click',()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';Viewport3D.setTheme();});
  $('export-3mf').addEventListener('click',()=>exportFile('neutral3MF'));$('export-stl').addEventListener('click',()=>exportFile('singleSTL'));$('export-zip').addEventListener('click',()=>exportFile('multicolorZip'));$('export-json').addEventListener('click',()=>exportFile('json'));
}
async function start(){
  renderCatalog();renderPalettes();Viewport3D.init($('viewport'));bind();
  try{engine=await createGeometryEngine();$('loading')?.remove();setStatus('pass','Elige una plantilla para empezar.');window.__productStudio={page:'catalog',templates:FEATURED.map(x=>x.id),classicTemplates:CLASSIC_IDS,ready:true};}
  catch(error){$('loading').textContent='No fue posible iniciar el motor geométrico local.';setStatus('fail',error.message);console.error(error);}
}
start();
window.addEventListener('pagehide',()=>{buildResult?.release();Viewport3D.dispose();},{once:true});
