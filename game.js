import * as T from 'three';
import {createFighter,createDrone} from './fighter.js';
import {createCore,createTurret,createConduit} from './fortress.js';
import {createUniverse} from './universe.js';
import {createRocks} from './rocks.js';
import {Effects} from './effects.js';
import {Mission} from './sim.js';
import {controls} from './controls.js';
import {makeHUD} from './hud.js';
const A=new T.Vector3(),B=new T.Vector3();
const raf=()=>new Promise(r=>requestAnimationFrame(r));
export async function createGame({prefs,sound,touch,done,record,failed}){
  const stage=document.getElementById('stage');
  const renderer=new T.WebGPURenderer({antialias:true,colorBufferType:touch?T.UnsignedByteType:T.HalfFloatType,alpha:false,powerPreference:'high-performance'});
  await renderer.init();
  stage.prepend(renderer.domElement);
  const backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2';
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(56,1,.2,4000);
  const light=(color,strength,x,y,z)=>{
    const sun=new T.DirectionalLight(color,strength);
    sun.position.set(x,y,z);scene.add(sun);return sun
  };
  scene.add(new T.HemisphereLight(0xddeaff,0x678bc6,1.28));
  light(0xffecd7,2.72,-7,8,4);
  light(0x6cafff,2.2,2,3,-7);
  light(0xff8747,.92,6,1,3);
  const hud=makeHUD(touch);
  const input=controls();
  const ship=createFighter(),effects=new Effects(scene);
  const drones=[createDrone(0),createDrone(1)],turret=createTurret(),pipe=createConduit(24);
  const nodes=[],cores=[],enemies=[];
  const coreTemplate=createCore();cores.push(coreTemplate);scene.add(coreTemplate,ship);
  await raf();
  const rocks=createRocks();scene.add(rocks);
  await raf();
  const universe=createUniverse();scene.add(universe);
  const shield=new T.Mesh(new T.IcosahedronGeometry(10.55,1),new T.MeshBasicMaterial({color:0xff612b,wireframe:true,transparent:true,opacity:.125,depthWrite:false,blending:T.AdditiveBlending}));
  scene.add(shield);
  const shieldRing=new T.Mesh(new T.RingGeometry(10.38,10.56,96),new T.MeshBasicMaterial({color:0xff591c,side:T.DoubleSide,transparent:true,opacity:.6,depthWrite:false,blending:T.AdditiveBlending}));
  shield.add(shieldRing);
  function arrange(m){
    for(const o of [...cores,...nodes,...enemies])if(o)o.visible=false;
    for(const c of m.cores){
      if(!cores[c.i]){cores.push(coreTemplate.clone());scene.add(cores[c.i])}
      const body=cores[c.i];
      body.position.copy(c.p);body.quaternion.copy(c.q);
      for(const n of c.nodes){
        const key=m.nodes.indexOf(n);
        if(!nodes[key]){
          const group=new T.Group(),arm=pipe.clone(),end=turret.clone();
          group.add(arm,end);scene.add(group);nodes.push(group)
        }
        const group=nodes[key];
        group.position.copy(c.p);group.quaternion.copy(c.q);group.rotateZ(n.a);
        group.children[0].scale.x=n.length/24;group.children[1].position.x=n.length;
        n.view=group;
      }
    }
    rocks.userData.reset(m.level*347,m.rocks);
    effects.reset()
  }
  let g=null,playing=false,request=0,last=0,w=0,h=0,auto=1,avg=16,samples=0,resizeDelay=0;
  const resolution=()=>{
    const cap=[.72,1.92,3.4][prefs.graphics]*1e6;
    const density=Math.min(devicePixelRatio||1,Math.sqrt(cap/(w*h)),touch?2:1.75);
    const ratio=density*(prefs.graphics===1?auto:1);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
  };
  function resize(){
    w=innerWidth;h=innerHeight;camera.aspect=w/h;camera.updateProjectionMatrix();
    hud.resize(w,h);resolution();
  }
  addEventListener('resize',()=>{clearTimeout(resizeDelay);resizeDelay=setTimeout(resize,90)});
  resize();
  function cameraFrame(){
    const portrait=w<h;
    const distance=(portrait?Math.min(19,10*h/w):12.1)+g.boost*1.35;
    const rise=(portrait?.317:.325)*distance;
    camera.position.copy(g.p).addScaledVector(g.front,-distance).addScaledVector(g.up,rise);
    if(g.shake){
      const noise=g.shake*(prefs.graphics===0?.3:.72);
      camera.position.addScaledVector(g.right,noise*Math.sin(g.t*146.3)).addScaledVector(g.up,noise*Math.sin(g.t*89));
    }
    camera.up.copy(g.up);
    camera.lookAt(A.copy(g.p).addScaledVector(g.front,64));
    camera.rotateZ(g.bank*.125);
    const fov=(portrait?69:56)+g.boost*8;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.updateMatrixWorld();
    ship.position.copy(g.p);ship.position.addScaledVector(g.up,.067*Math.sin(g.t*2));
    ship.rotation.set(g.pitch,-g.yaw,g.bank,'YXZ');
    ship.visible=g.end!=='lose';
    ship.userData.animate(g.t,Math.max(g.boost,g.speed/56));
    universe.userData.update(g.t,camera.position,g.level);
  }
  function sync(){
    const c=g.station;
    for(const o of g.cores){
      const display=!o.dead&&o.i<=g.active+1;
      const core=cores[o.i];core.visible=display;
      core.userData.animate?.(g.t,o.hp/o.max);
      if(o.i>0){core.rotation.z=o.i*.21+.09*g.t}
      for(const n of o.nodes)n.view.visible=display&&!n.dead;
    }
    shield.visible=!c.open&&!c.dead;
    shield.position.copy(c.p);shield.quaternion.copy(c.q);shield.rotateZ(g.t*.14);
    shield.material.opacity=.1+.045*Math.sin(g.t*3);
    for(const enemy of enemies)if(enemy)enemy.visible=false;
    for(const [i,d] of g.drones.entries()){
      if(d.dead)continue;
      const k=2*i+Number(d.heavy);
      if(!enemies[k]){enemies[k]=drones[Number(d.heavy)].clone();scene.add(enemies[k])}
      const model=enemies[k];model.visible=true;model.position.copy(d.p);
      model.lookAt(A.copy(d.p).multiplyScalar(2).sub(g.p));model.rotateZ(Math.sin(g.t*1.4+d.phase)*.48);
      model.scale.setScalar(d.heavy?1.4:1);
    }
  }
  function event(type,p,size){
    if(size)effects.burst(p,type,size);
    if(type==='shield')return;
    const pan=p?B.copy(p).sub(g.p).normalize().dot(g.right):0;
    sound.fx(type,pan*.7)
  }
  function frame(now){
    if(!playing)return;
    try{
      const raw=last?now-last:16;last=now;
      const dt=Math.max(0,Math.min(raw/1000,1/15));
      if(prefs.graphics===1&&g.t>1.5){
        avg+=.055*(Math.min(70,raw)-avg);
        if(++samples>95){
          const n=avg>23?Math.max(.61,auto-.10):avg<17.8?Math.min(1,auto+.05):auto;
          if(n!==auto){auto=n;resolution()}
          samples=0;
        }
      }
      const active=input.sample(camera,g);
      const substeps=Math.max(1,Math.ceil(dt*90));
      for(let i=0;i<substeps;i++)g.tick(dt/substeps,active);
      cameraFrame();sync();effects.update(dt,camera,g.shots);
      sound.engine(g.boost);renderer.render(scene,camera);
      hud.draw(g,camera,active);
      if(g.end&&g.endTimer<=0){
        stop();done(g.end==='win',g.score);return
      }
      request=requestAnimationFrame(frame)
    }catch(e){stop();failed(e)}
  }
  function stop(){cancelAnimationFrame(request);playing=false;input.enable(false);sound.engine(0)}
  function resume(){if(playing)return;input.enable(true);playing=true;last=0;request=requestAnimationFrame(frame)}
  function start(level,score){
    stop();g=new Mission(level,score,prefs,event);arrange(g);resize();cameraFrame();sync();resume()
  }
  function pause(){stop();record(g.score)}
  renderer.onDeviceLost=()=>failed(new Error('Graphics context lost'));
  return {start,pause,resume,resize,stop,backend,get points(){return g?.score||0}}
}
