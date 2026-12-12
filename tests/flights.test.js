import test from 'node:test';
import assert from 'node:assert/strict';
import {Mission,sectors} from '../dist/sim.js';
import {createFighter,createDrone} from '../dist/fighter.js';
import {createCore,createConduit,createTurret} from '../dist/fortress.js';
import {createRocks} from '../dist/rocks.js';
import {createUniverse} from '../dist/universe.js';
import {Effects} from '../dist/effects.js';
import {Scene,PerspectiveCamera,Vector3} from 'three';
const idle={sx:0,sy:0,fire:false,pulse:false,face:false,boost:false};
const run=(level,difficulty=1)=>new Mission(level,0,{assist:true,difficulty},()=>{});
test('The core is protected until its last node fails',()=>{
  const g=run(1),c=g.station;
  g.hit(c,80,c.p);assert.equal(c.hp,c.max);
  for(const n of c.nodes)g.hit(n,n.max,n.p);
  assert.ok(c.open);assert.equal(g.end,'');
  g.hit(c,c.max,c.p);assert.equal(g.end,'win');
  assert.equal(g.score,2250)
});
test('Holding fire without steering leaves targets on Arcade',()=>{
  const g=run(1);
  for(let i=0;i<1200;i++)g.tick(1/90,{...idle,fire:true});
  assert.notEqual(g.end,'win');assert.ok(g.station.nodes.some(t=>!t.dead))
});
test('A pulse clears nearby incoming fire and has a cooldown',()=>{
  const g=run(1);g.hostile(g.drones[0]);g.shots[0].p.copy(g.p);
  g.triggerPulse();assert.equal(g.shots.length,0);g.tick(.1,idle);
  g.triggerPulse();assert.ok(g.pulse<8&&g.pulse>7)
});
test('Damage, shield recovery and defeat',()=>{
  const g=run(1);g.hurt(90);assert.equal(g.shield,10);
  g.hitTime=-5;g.tick(1/60,idle);assert.ok(g.shield>10);
  g.hurt(250);assert.equal(g.end,'lose')
});
test('All missions can be finished with assisted steering',()=>{
  for(let l=1;l<=sectors.length;l++){
    const g=run(l,0);
    for(let i=0;i<18000&&!g.end;i++)g.tick(1/90,{...idle,fire:true,pulse:g.shield<70});
    assert.equal(g.end,'win','Sector '+l);assert.equal(g.completed,g.total)
  }
});
test('Full campaign with active targeting on Arcade',()=>{
  for(let l=1;l<=sectors.length;l++){
    const g=run(l);
    for(let i=0;i<18000&&!g.end;i++){
      const o=g.station.nodes.find(n=>!n.dead)||g.station;
      const direction=o.p.clone().sub(g.p).normalize();
      g.tick(1/90,{...idle,fire:true,mouse:direction,pulse:g.shield<75});
    }
    assert.equal(g.end,'win','Sector '+l);assert.equal(g.completed,g.total)
  }
});
test('Models, procedural environments and particles give finite transforms',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(56,1.8,.2,4000),effects=new Effects(scene);
  const g=run(12),rocks=createRocks(),space=createUniverse(),hull=createFighter(),core=createCore();
  scene.add(rocks,space,hull,core,createTurret(),createConduit(),createDrone(),createDrone(1));
  for(let i=0;i<12;i++){
    const p=new Vector3(i,2,-18);
    hull.userData.animate(i,i/12);core.userData.animate(i,1-i/12);
    space.userData.update(i,p,i+1);rocks.userData.reset(i,g.rocks);
    for(const type of ['boom','hit','core','shield','pulse'])effects.burst(p,type,3);
    effects.update(.03,camera,[{p,v:new Vector3(1,0,20),enemy:true}]);
    scene.updateMatrixWorld();
    scene.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)));
  }
});
