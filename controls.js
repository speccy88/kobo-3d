import {Vector3} from 'three';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function controls(){
  const el=document.getElementById('flight'),stick=document.getElementById('stick'),knob=stick.querySelector('b');
  const keys=new Set(), contacts=new Map(),mouse=new Vector3();
  let id=null,x=0,y=0,ox=0,oy=0,on=false,mx=0,my=0,lastMouse=0,
    fire=false,tap=false,pulse=false,radius=55,face=false;
  const has=k=>keys.has(k);
  const actives=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyZ','KeyF','KeyQ'];
  addEventListener('keydown',e=>{
    if(!on||e.ctrlKey||e.altKey||e.metaKey||!actives.includes(e.code))return;
    e.preventDefault();
    keys.add(e.code);
    if(e.code==='KeyQ'&&!e.repeat)pulse=true;
    if(e.code==='Space'||e.code==='KeyZ')tap=true;
    if(!(e.code.startsWith('Shift')||['KeyZ','Space','KeyQ'].includes(e.code)))lastMouse=0;
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  const setMouse=e=>{mx=e.clientX;my=e.clientY;lastMouse=performance.now()};
  const center=()=>{id=null;x=y=0;knob.style.transform='';stick.style.left=stick.style.top=''};
  function drag(e){
    const dx=e.clientX-ox,dy=e.clientY-oy,len=Math.max(1,Math.hypot(dx,dy));
    const force=clamp((len/radius-.08)/.92,0,1);
    x=dx/len*force;y=-dy/len*force;
    knob.style.transform='translate('+x*radius+'px,'+(-y*radius)+'px)';
  }
  el.oncontextmenu=e=>e.preventDefault();
  el.addEventListener('pointerdown',e=>{
    if(!on||e.target.closest('#pause'))return;
    e.preventDefault();
    const button=e.target.closest('.action');
    el.setPointerCapture(e.pointerId);
    if(button){
      contacts.set(e.pointerId,button);button.classList.add('is-down');
      if(button.id==='pulse')pulse=true;
      if(button.id==='fire')tap=true;
    }else if(e.pointerType==='mouse'){
      if(e.button===2)pulse=true;
      if(e.button===0){setMouse(e);fire=tap=true}
    }else if(id===null&&e.clientX<innerWidth*.65){
      id=e.pointerId;lastMouse=0;
      const s=stick.clientWidth/2;
      ox=e.clientX;oy=e.clientY;
      stick.style.left=ox-s+'px';stick.style.top=oy-s+'px';
      radius=s*.75;drag(e);
    }else if(e.clientX>innerWidth*.65){
      const b=document.getElementById('fire');contacts.set(e.pointerId,b);tap=true;b.classList.add('is-down')
    }
  });
  el.addEventListener('pointermove',e=>{
    if(!on)return;
    if(e.pointerType==='mouse'&&!e.target.closest('#pause'))setMouse(e);
    if(id===e.pointerId)drag(e)
  });
  function lift(e){
    if(e.pointerType==='mouse')fire=false;
    if(e.pointerId===id)center();
    const b=contacts.get(e.pointerId);b?.classList.remove('is-down');contacts.delete(e.pointerId);
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,lift);
  el.onpointerleave=e=>{if(e.pointerType==='mouse'){lastMouse=0;if(!el.hasPointerCapture(e.pointerId))fire=false}};
  const active=name=>{for(const b of contacts.values())if(b.id===name)return true;return false};
  return {
    enable(v){on=v;keys.clear();center();fire=tap=pulse=face=false;lastMouse=0;
      for(const b of contacts.values())b.classList.remove('is-down');contacts.clear()
    },
    sample(camera,g){
      const sx=clamp(x+Number(has('KeyD')||has('ArrowRight'))-Number(has('KeyA')||has('ArrowLeft')),-1,1);
      const sy=clamp(y+Number(has('KeyW')||has('ArrowUp'))-Number(has('KeyS')||has('ArrowDown')),-1,1);
      const pointing=!sx&&!sy&&lastMouse>0&&(performance.now()-lastMouse<1250||fire);
      if(pointing){
        const distance=g.station.p.distanceTo(g.p);
        mouse.set(2*mx/innerWidth-1,1-2*my/innerHeight,.6).unproject(camera).sub(camera.position).normalize();
        mouse.multiplyScalar((distance+camera.position.distanceTo(g.p))/Math.max(.43,g.front.dot(mouse))).add(camera.position).sub(g.p).normalize();
      }
      const input={sx,sy,mouse:pointing?mouse:null,mx,my,fire:fire||tap||has('Space')||has('KeyZ')||active('fire'),boost:has('ShiftLeft')||has('ShiftRight')||active('boost'),pulse,face:has('KeyF')||face};
      pulse=tap=face=false;
      return input;
    }
  }
}
