import * as THREE from '../vendor/three/build/three.module.js';
import { OrbitControls } from '../vendor/three/examples/js/controls/OrbitControls.mjs';

export const Viewport3D=(()=>{
  let host,renderer,scene,camera,controls,group,bed,grid,objects=[];
  let userMoved=false,dirty=true,viewMode='front';
  const css=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  function init(container){
    host=container;
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio||1,1.5),2)); renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap; host.replaceChildren(renderer.domElement);
    scene=new THREE.Scene(); scene.background=new THREE.Color(css('--stage'));
    camera=new THREE.PerspectiveCamera(32,1,0.1,1500); camera.position.set(90,100,110);
    controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true; controls.dampingFactor=.08; controls.maxPolarAngle=Math.PI*.495;controls.enabled=viewMode==='3d';
    controls.addEventListener('start',()=>{userMoved=true;}); controls.addEventListener('change',()=>{dirty=true;});
    scene.add(new THREE.HemisphereLight('#ffffff','#47525c',1.15));
    const key=new THREE.DirectionalLight('#ffffff',1.4);key.position.set(70,120,85);key.castShadow=true;scene.add(key);
    group=new THREE.Group();group.rotation.x=-Math.PI/2;scene.add(group);
    bed=new THREE.Group(); grid=new THREE.GridHelper(200,20,css('--stage-grid-major'),css('--stage-grid-minor')); grid.material.transparent=true;grid.material.opacity=Number(css('--stage-grid-opacity'))||.32;grid.position.y=-.08;
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({opacity:.22}));plane.rotation.x=-Math.PI/2;plane.position.y=-.09;plane.receiveShadow=true;bed.add(grid,plane);scene.add(bed);updateGridTheme();
    const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);if(!userMoved)frameCurrent();dirty=true;};
    new ResizeObserver(resize).observe(host); window.addEventListener('resize',resize); resize();
    const loop=()=>{if(!renderer)return;requestAnimationFrame(loop);controls.update();if(dirty){dirty=false;renderer.render(scene,camera);}};loop();
    return true;
  }
  function clear(){for(const item of objects){group.remove(item.mesh);item.mesh.geometry.dispose();item.mesh.material.dispose();item.edges.geometry.dispose();item.edges.material.dispose();}objects=[];}
  function update(result,state){
    if(!renderer)return;clear();if(!result){dirty=true;return;}
    const mapped=result.createThreeGeometries();
    const names={base:'base',text:'text',deco1:'deco1',deco2:'deco2'};
    for(const id of ['base','text','deco1','deco2']){
      const source=mapped[id]; if(!source)continue;
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(source.getAttribute('position').array),3));geo.computeVertexNormals();geo.computeBoundingBox();source.dispose();
      const material=new THREE.MeshStandardMaterial({color:state.colors[names[id]],roughness:.48,metalness:.02,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
      const mesh=new THREE.Mesh(geo,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
      const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geo,40),new THREE.LineBasicMaterial({color:'#111820',transparent:true,opacity:.24}));mesh.add(edges);objects.push({mesh,edges});
    }
    if(!userMoved)frameCurrent();dirty=true;
  }
  function frameCurrent(){
    if(!objects.length)return;
    const box=new THREE.Box3();for(const {mesh} of objects)box.expandByObject(mesh);
    const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const max=Math.max(size.x,size.y,size.z,1);const distance=max/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.48;
    controls.target.copy(center);camera.up.set(0,0,-1);
    if(viewMode==='front'){camera.position.copy(center).add(new THREE.Vector3(0,distance,0));camera.lookAt(center);bed.visible=false;}
    else{camera.up.set(0,0,-1);camera.position.copy(center).add(new THREE.Vector3(1,1,1).normalize().multiplyScalar(distance));bed.visible=true;}
    camera.near=Math.max(.1,distance/1200);camera.far=distance*12;camera.updateProjectionMatrix();controls.update();
  }
  function frame(){userMoved=false;frameCurrent();dirty=true;}
  function setViewMode(mode){viewMode=mode==='front'?'front':'3d';userMoved=false;if(controls)controls.enabled=viewMode==='3d';frameCurrent();dirty=true;}
  function updateGridTheme(){
    if(!grid)return;
    const colors=grid.geometry.getAttribute('color');
    const major=new THREE.Color(css('--stage-grid-major'));
    const minor=new THREE.Color(css('--stage-grid-minor'));
    for(let line=0;line<=20;line++){
      const color=line===10?major:minor;
      for(let vertex=0;vertex<4;vertex++)color.toArray(colors.array,(line*4+vertex)*3);
    }
    colors.needsUpdate=true;
    grid.material.opacity=Number(css('--stage-grid-opacity'))||.32;
  }
  function setTheme(){if(!scene)return;scene.background.set(css('--stage'));updateGridTheme();dirty=true;}
  function screenshot(){if(!renderer)throw new Error('El visor no está inicializado.');renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');}
  function dispose(){clear();renderer?.dispose();renderer=null;host?.replaceChildren();}
  return Object.freeze({init,update,frame,setViewMode,setTheme,screenshot,dispose});
})();
