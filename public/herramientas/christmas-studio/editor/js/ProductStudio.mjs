import { AppConfig } from './AppConfig.mjs';
import TemplateLibrary from './TemplateLibrary.mjs';
import { buildProjectJSON } from './ExportManager.mjs';
import { Viewport3D } from './Viewport3D.mjs';
import { createVilla, shapePath } from './VillaTemplate.mjs';
import { createPreview2D } from './Preview2D.mjs';
import { renderModelThumbnail } from './ThumbnailRenderer.mjs';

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
let geometryWorker, state = null, timer, stale = true, colorEditOpen = false, viewportReady = false;
let geometryRevision = 0, readyRevision = 0, workerBusy = false, exportSequence = 0, exportPending = null;
let workerInitTimeMs = null, geometryBuildRequests = 0, geometryBuildCompletions = 0;
// Fabricar cuando el usuario deja de editar; la vista previa va por un Worker aparte.
const FABRICATION_IDLE_MS = 1200;
let previewWorker = null, preview2d = null, previewInFlight = false, previewQueued = false, viewMode = 'front', meshRevision = 0;
const previewStats = window.__previewStats = { times: [], lastRevision: 0 };

function ensurePreviewWorker(){
  if(previewWorker)return previewWorker;
  previewWorker=new Worker(new URL('./PreviewWorker.mjs',import.meta.url),{type:'module'});
  previewWorker.addEventListener('message',({data})=>{
    previewInFlight=false;
    if(previewQueued){previewQueued=false;requestPreview();}
    if(!state)return;
    const current=data.requestId===geometryRevision;
    if(data.type==='preview-error'){
      if(!current)return;
      preview2d.setOutdated(true);setStatus('fail',`No se puede fabricar: ${data.message}`);
      window.__productStudio={state:currentState(),validation:'FAIL',error:data.message,exportReady:false,revision:data.requestId,geometryBuildRequests,geometryBuildCompletions,workerInitTimeMs};
      return;
    }
    // Un resultado intermedio es más reciente que lo mostrado: se dibuja aunque ya haya otro en cola.
    if(data.requestId<previewStats.lastRevision)return;
    preview2d.draw(data);preview2d.setColors(state.colors);preview2d.setOutdated(false);
    previewStats.lastRevision=data.requestId;previewStats.times.push(data.timeMs);
    if(data.meshes&&readyRevision!==data.requestId){Viewport3D.update({meshes:data.meshes},currentState());meshRevision=data.requestId;}
    markStaleMesh();
    if(!current)return;
    const w=data.bounds.max[0]-data.bounds.min[0],h=data.bounds.max[1]-data.bounds.min[1];
    $('preview-size').textContent=`${w.toFixed(1)} × ${h.toFixed(1)} × ${data.heightMm.toFixed(1)} mm`;
    $('preview-caption-title').textContent=`${$('selected-name').textContent} · ${$('name').value.trim()||'Sin nombre'}`;
    $('text-fit').textContent=data.textEffectiveSizeMm?`Nombre ajustado a ${data.textEffectiveSizeMm.toFixed(1)} mm; año y mensaje quedan dentro de la zona disponible.`:'Texto pendiente de personalizar.';
    if(readyRevision===geometryRevision)return;
    setStatus('working','Vista previa al día · validando el modelo de fabricación…');
    scheduleFabrication();
  });
  previewWorker.addEventListener('error',event=>{
    console.error('Preview worker error',event.message);
    previewWorker?.terminate();previewWorker=null;previewInFlight=false;previewQueued=false;
    if(state)scheduleFabrication(); // sin vista rápida, la fabricación sigue funcionando
  });
  previewWorker.postMessage({type:'init'});
  return previewWorker;
}
// Como máximo una vista previa en curso y una pendiente: siempre con el estado más reciente.
function requestPreview(){
  if(!state)return;
  if(previewInFlight){previewQueued=true;return;}
  let input;
  try{input=currentState();AppConfig.validateState(input);}catch(error){setStatus('fail',`No se puede exportar: ${error.message}`);return;}
  previewInFlight=true;
  ensurePreviewWorker().postMessage({type:'preview',requestId:geometryRevision,input,meshes:viewMode==='3d'&&readyRevision!==geometryRevision});
}
// La malla 3D solo se ve nítida si corresponde a los parámetros actuales.
function markStaleMesh(){
  previewStats.meshRevision=meshRevision;
  const canvas=$('viewport').querySelector('canvas');
  if(canvas)canvas.style.opacity=state&&meshRevision!==geometryRevision?'.35':'1';
}
function setView(mode){
  viewMode=mode==='front'?'front':'3d';
  Viewport3D.setViewMode(viewMode);preview2d?.setVisible(viewMode==='front');
  if(viewMode==='3d'&&state&&meshRevision!==geometryRevision&&readyRevision!==geometryRevision)requestPreview();
}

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
    for(const [sampleName,hex] of SAMPLE_COLORS){const swatch=document.createElement('button');swatch.type='button';swatch.title=`${sampleName} ${hex}`;swatch.setAttribute('aria-label',`${sampleName} para ${label}`);swatch.style.backgroundColor=hex;swatch.addEventListener('click',()=>{input.value=hex;state.colors[key]=hex;selectPalette(null);applyCurrentColors();});samples.append(swatch);}
    row.append(title,input,samples);groups.append(row);
  }
  $('edit-colors').addEventListener('click',()=>{colorEditOpen=!colorEditOpen;groups.hidden=!colorEditOpen;$('edit-colors').textContent=colorEditOpen?'Ocultar colores':'Editar colores';});
}
function applyPalette(palette){GROUPS.forEach(([key],i)=>{state.colors[key]=palette.colors[i];const input=$(`color-${key}`);if(input)input.value=palette.colors[i];});selectPalette(palette.id);applyCurrentColors();}
function selectPalette(id){document.querySelectorAll('.palette-choice').forEach(b=>b.setAttribute('aria-pressed',b.dataset.palette===id?'true':'false'));}
function currentState(){
  const [width,height]=SIZE_MAP[$('size').value];
  const isVilla=state.templateId==='villa';
  return { ...AppConfig.defaults, templateId:state.templateId, name:$('name').value.trim(),year:$('year').value.trim(),message:$('message').value.trim(),width,height,thickness:Number($('thickness').value),reliefHeight:1.2,holeEnabled:isVilla?false:$('hole-enabled').checked,holeDiameter:Number($('hole-diameter').value),holePosition:$('hole-position').value,fontId:$('font').value,textSize:Number($('text-size').value),textPositionMm:Number($('text-position').value),colors:{...state.colors} };
}
function geometryKey(input){const {colors,...geometry}=input;return JSON.stringify(geometry);}
function exportButtons(enabled){for(const id of ['export-3mf','export-stl','export-zip','export-json'])$(id).disabled=!enabled;}
function ensureGeometryWorker(){
  if(geometryWorker)return geometryWorker;
  const worker=new Worker(new URL('./GeometryWorker.mjs',import.meta.url),{type:'module'});
  geometryWorker=worker;
  worker.addEventListener('message',({data})=>{
    if(worker!==geometryWorker)return;
    if(data.type==='ready'){workerInitTimeMs=data.initTimeMs;if(window.__productStudio)window.__productStudio.workerInitTimeMs=workerInitTimeMs;return;}
    if(data.type==='worker-error'){
      workerBusy=false;stale=true;exportButtons(false);setStatus('fail',`No fue posible iniciar el motor geométrico: ${data.message}`);return;
    }
    if(data.type==='built'){
      if(data.requestId!==geometryRevision)return;
      workerBusy=false;
      const latest=currentState();
      if(geometryKey(latest)!==geometryKey(data.input)){queueBuild();return;}
      Viewport3D.update({meshes:data.meshes},latest);meshRevision=data.requestId;markStaleMesh();
      readyRevision=data.requestId;stale=false;state={...state,templateId:latest.templateId,colors:latest.colors};
      geometryBuildCompletions++;
      const [w,h,z]=data.meta.dimensionsMm;
      $('preview-size').textContent=`${w.toFixed(1)} × ${h.toFixed(1)} × ${z.toFixed(1)} mm`;
      $('parts-count').textContent=`${Object.keys(data.meta.components).length} grupos de color`;
      $('preview-caption-title').textContent=`${$('selected-name').textContent} · ${latest.name||'Sin nombre'}`;
      const textSize=data.meta.textEffectiveSizeMm;
      $('text-fit').textContent=textSize?`Nombre ajustado a ${textSize.toFixed(1)} mm; año y mensaje quedan dentro de la zona disponible.`:'Texto pendiente de personalizar.';
      setStatus('pass','Diseño validado y listo para exportar.');exportButtons(true);
      window.__productStudio={state:structuredClone(latest),meta:data.meta,validation:'PASS',exportReady:true,buildTimeMs:data.buildTimeMs,revision:data.requestId,geometryBuildRequests,geometryBuildCompletions,workerInitTimeMs};
      requestAnimationFrame(()=>{if(window.__productStudio?.revision===data.requestId)window.__productStudio.viewport=Viewport3D.stats();});
      return;
    }
    if(data.type==='build-error'){
      if(data.requestId!==geometryRevision)return;
      workerBusy=false;stale=true;exportButtons(false);setStatus('fail',`No se puede exportar: ${data.message}`);
      window.__productStudio={state:currentState(),validation:'FAIL',error:data.message,exportReady:false,buildTimeMs:data.buildTimeMs,revision:data.requestId,geometryBuildRequests,geometryBuildCompletions,workerInitTimeMs};
      return;
    }
    if(data.type==='thumbnail-request'){
      if(!exportPending||data.exportId!==exportPending.id||data.requestId!==readyRevision||stale){
        worker.postMessage({type:'thumbnail-result',requestId:data.requestId,exportId:data.exportId,kind:data.kind,input:data.input,thumbnailError:'La geometría ya no corresponde al diseño actual.'});
        return;
      }
      const thumbnailStarted=performance.now();
      renderModelThumbnail(data.parts,data.boundsMm).then(({pngBytes,renderTimeMs})=>{
        if(worker!==geometryWorker||!exportPending||data.exportId!==exportPending.id)return;
        worker.postMessage({type:'thumbnail-result',requestId:data.requestId,exportId:data.exportId,kind:data.kind,input:data.input,pngBytes,thumbnailTimeMs:renderTimeMs},[pngBytes.buffer]);
      }).catch(error=>{
        if(worker!==geometryWorker||!exportPending||data.exportId!==exportPending.id)return;
        worker.postMessage({type:'thumbnail-result',requestId:data.requestId,exportId:data.exportId,kind:data.kind,input:data.input,thumbnailError:error?.message||String(error)});
      });
      return;
    }
    if(data.type==='exported'||data.type==='export-error'){
      if(!exportPending||data.exportId!==exportPending.id)return;
      workerBusy=false;
      if(data.type==='export-error'){
        exportPending=null;exportButtons(!stale&&readyRevision===geometryRevision);setStatus('fail',`No se pudo exportar: ${data.message}`);return;
      }
      const pending=exportPending,latest=currentState();
      if(stale||data.requestId!==readyRevision){exportPending=null;exportButtons(false);return;}
      if(JSON.stringify(latest)!==pending.stateKey){exportPending=null;requestExport(pending.kind);return;}
      exportPending=null;download(new Blob([data.bytes],{type:data.mime}),data.filename);exportButtons(true);message(data.thumbnailWarning||'Archivo creado en tu equipo.');
    }
  });
  worker.addEventListener('error',event=>{
    if(worker!==geometryWorker)return;
    workerBusy=false;stale=true;exportButtons(false);setStatus('fail','El cálculo geométrico se interrumpió. Vuelve a elegir o modificar una opción.');
    console.error('Geometry worker error',event.message);
  });
  worker.postMessage({type:'init'});
  return worker;
}
function stopBusyWorker(){
  if(!workerBusy||!geometryWorker)return;
  const worker=geometryWorker;geometryWorker=null;workerBusy=false;exportPending=null;exportButtons(false);worker.terminate();
}
function applyCurrentColors(){
  if(!state)return;
  const colors={...state.colors};Viewport3D.setColors(colors);preview2d?.setColors(colors);
  if(window.__productStudio?.state)window.__productStudio.state.colors=colors;
  if(exportPending)exportPending.stateKey='';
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
  previewStats.lastRevision=geometryRevision+1;
  $('selected-name').textContent=name;$('template-chip').textContent=name;$('catalog-page').hidden=true;$('custom-page').hidden=false;
  if(!viewportReady)viewportReady=Viewport3D.init($('viewport'));
  preview2d??=createPreview2D($('viewport'));preview2d.clear();preview2d.setVisible(viewMode==='front');Viewport3D.update(null,{colors:state.colors});
  ensureGeometryWorker();ensurePreviewWorker();
  $('name').value='diegodebian';$('year').value='';$('message').value='';$('size').value='medium';$('thickness').value='3.2';$('hole-enabled').checked=true;$('hole-diameter').value='3.5';$('font').value='droid_serif_bold';$('text-size').value='7.5';$('text-position').value='0';updateHoleControl();
  for(const input of $('custom-colors').querySelectorAll('input[type=color]'))input.value=state.colors[input.id.replace('color-','')];
  applyPalette(PALETTES[0]);selectPalette('classic');$('preview-caption-title').textContent=`${name} · diegodebian`;queueBuild();window.scrollTo({top:0,behavior:'smooth'});
}
function backToCatalog(){clearTimeout(timer);geometryRevision++;stale=true;readyRevision=0;if(workerBusy)stopBusyWorker();else geometryWorker?.postMessage({type:'release'});$('custom-page').hidden=true;$('catalog-page').hidden=false;state=null;exportButtons(false);Viewport3D.update(null,{colors:AppConfig.defaults.colors});window.scrollTo({top:0,behavior:'smooth'});}
function queueBuild(){
  if(!state)return;
  geometryRevision++;readyRevision=0;stale=true;
  if(workerBusy)stopBusyWorker();
  exportButtons(false);setStatus('working','Actualizando la vista previa…');
  clearTimeout(timer);
  window.__productStudio={validation:'WORKING',exportReady:false,revision:geometryRevision,geometryBuildRequests,geometryBuildCompletions,workerInitTimeMs};
  markStaleMesh();requestPreview();
}
function scheduleFabrication(){
  const revision=geometryRevision;clearTimeout(timer);
  timer=setTimeout(()=>{
    if(!state||revision!==geometryRevision||readyRevision===revision||workerBusy)return;
    try{
      const input=currentState();AppConfig.validateState(input);const worker=ensureGeometryWorker();
      workerBusy=true;geometryBuildRequests++;window.__productStudio={state:structuredClone(input),validation:'WORKING',exportReady:false,revision,geometryBuildRequests,geometryBuildCompletions,workerInitTimeMs};
      setStatus('working','Vista previa al día · validando el modelo de fabricación…');
      worker.postMessage({type:'build',requestId:revision,input});
    }catch(error){workerBusy=false;stale=true;setStatus('fail',`No se puede exportar: ${error.message}`);window.__productStudio={state:currentState(),validation:'FAIL',error:error.message,exportReady:false,revision};}
  },FABRICATION_IDLE_MS);
}
function requestExport(kind){
  if(stale||!geometryWorker||readyRevision!==geometryRevision){message('Espera a que termine la validación.');return;}
  if(workerBusy){message('Espera a que termine la tarea actual.');return;}
  const input=currentState();
  if(window.__productStudio?.validation!=='PASS'||geometryKey(input)!==geometryKey(window.__productStudio.state)){queueBuild();message('El diseño se está actualizando.');return;}
  const id=++exportSequence;exportPending={id,kind,stateKey:JSON.stringify(input)};workerBusy=true;exportButtons(false);
  geometryWorker.postMessage({type:'export',requestId:readyRevision,exportId:id,kind,input});
}
function exportFile(kind){
  if(stale||readyRevision!==geometryRevision){message('Espera a que termine la validación.');return;}
  const input=currentState();
  if(kind==='json'){
    try{const bytes=new TextEncoder().encode(buildProjectJSON(input));download(new Blob([bytes],{type:'application/json'}),`christmas-${input.name||input.templateId}.json`);message('Archivo creado en tu equipo.');}
    catch(error){setStatus('fail',`No se pudo exportar: ${error.message}`);}return;
  }
  requestExport(kind);
}
function bind(){
  $('back-catalog').addEventListener('click',backToCatalog);
  $('new-project').addEventListener('click',()=>{if(!$('custom-page').hidden)backToCatalog();});
  for(const id of ['name','year','message','thickness'])$(id).addEventListener('input',queueBuild);
  for(const id of ['size','hole-enabled','hole-diameter','hole-position','font','text-size','text-position'])$(id).addEventListener('change',queueBuild);
  $('custom-colors').addEventListener('input',event=>{const input=event.target.closest('input[type=color]');if(!input||!state)return;state.colors[input.id.replace('color-','')]=input.value.toUpperCase();selectPalette(null);applyCurrentColors();});
  document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',b===button?'true':'false');});setView(button.dataset.view);}));
  $('theme-toggle').addEventListener('click',()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';Viewport3D.setTheme();});
  $('export-3mf').addEventListener('click',()=>exportFile('neutral3MF'));$('export-stl').addEventListener('click',()=>exportFile('singleSTL'));$('export-zip').addEventListener('click',()=>exportFile('multicolorZip'));$('export-json').addEventListener('click',()=>exportFile('json'));
}
async function start(){
  renderCatalog();renderPalettes();bind();ensurePreviewWorker();ensureGeometryWorker();$('loading')?.remove();setStatus('pass','Elige una plantilla para empezar.');window.__productStudio={page:'catalog',templates:FEATURED.map(x=>x.id),classicTemplates:CLASSIC_IDS,ready:true};
}
start();
window.addEventListener('pagehide',()=>{clearTimeout(timer);geometryWorker?.terminate();geometryWorker=null;workerBusy=false;previewWorker?.terminate();previewWorker=null;previewInFlight=false;Viewport3D.dispose();},{once:true});
