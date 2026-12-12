import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const stub=`export * from 'three';
export class WebGPURenderer {
  backend={isWebGPUBackend:true};
  async init(){}
  setSize(w,h){globalThis.lastSize=[w,h]}
  render(scene,camera){
    camera.updateMatrixWorld();scene.updateMatrixWorld();
    if(scene.children.length<10)throw new Error('Scene not populated');
    ++globalThis.frames;
  }
}`;
const stubURL='data:text/javascript,'+encodeURIComponent(stub.replace("'three'","'"+import.meta.resolve('three')+"'"));
registerHooks({resolve(id,ctx,next){
  if(id==='three'&&ctx.parentURL?.endsWith('/game.js'))return {url:stubURL,shortCircuit:true};
  return next(id,ctx)
}});
const {createGame}=await import('../dist/game.js');

const listener={},events={},elements={};
function element(id){
  return elements[id]??={
    id,style:{},classList:{add(){},remove(){},toggle(){}},clientWidth:104,
    getContext(){return new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{
      get:(o,k)=>o[k]??((...args)=>{if(args.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('Nonfinite canvas point '+String(k))})
    })},prepend(){},addEventListener(key,cb){events[key]=cb},
    querySelector(s){return element(id+s)},setPointerCapture(){},closest(q){return q==='.action'&&['fire','boost','pulse'].includes(id)?this:null}
  }
}
const q=new Map();let seq=0,startup=true;
Object.assign(globalThis,{innerWidth:1440,innerHeight:900,devicePixelRatio:2,frames:0,
  document:{getElementById:element,createElementNS(){return {addEventListener(){}}}},getComputedStyle(){return {top:'14px',right:'15px'}},
  requestAnimationFrame(cb){if(startup){queueMicrotask(cb);return 0}q.set(++seq,cb);return seq},
  cancelAnimationFrame(i){q.delete(i)},
  addEventListener(name,cb){listener[name]=cb}
});
function frame(){
  const callbacks=[...q.values()];q.clear();
  for(const cb of callbacks)cb((frames+1)*16.667)
}
function press(id,x,y,device='touch'){
  events.pointerdown({target:element(id),pointerType:device,clientX:x,clientY:y,pointerId:id,preventDefault(){},button:0})
}
function lift(id){events.pointerup({pointerId:id,pointerType:'touch'})}
test('Scene updates and input across desktop and both phone orientations using a render stub',async()=>{
  const heard=[],wins=[];
  const game=await createGame({prefs:{assist:true,graphics:1,difficulty:0},touch:true,sound:{fx(k){heard.push(k)},engine(){}},
    done(win){wins.push(win)},record(){},failed(e){throw e}
  });
  startup=false;
  game.start(1,0);
  listener.keydown({code:'Space',preventDefault(){}});
  for(let i=0;i<800;i++)frame();
  assert.deepEqual(wins,[true]);assert.ok(game.points>0);
  innerWidth=430;innerHeight=932;game.start(12,game.points);
  press('flight',72,821);
  events.pointermove({clientX:110,clientY:798,pointerId:'flight',pointerType:'touch'});
  for(const id of ['fire','boost','pulse'])press(id,374,760);
  for(let i=0;i<80;i++)frame();
  assert.ok(heard.includes('boost')&&heard.includes('fire')&&heard.includes('pulse'));
  for(const id of ['fire','boost','pulse','flight'])lift(id);
  assert.equal(element('stickb').style.transform,'');
  assert.deepEqual(lastSize,[860,1864]);
  game.pause();assert.equal(q.size,0);
  innerWidth=932;innerHeight=430;game.resize();game.resume();
  for(let i=0;i<110;i++)frame();
  assert.deepEqual(lastSize,[1864,860]);
  press('flight',482,221,'mouse');
  for(let i=0;i<160;i++)frame();
  game.start(6,0);frame();game.stop();assert.equal(q.size,0);
});
