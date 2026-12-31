import {Vector3 as V,Quaternion,Euler} from 'three';
export const sectors=[
  [3],[4],[5],[3,3],[5,4],[6,4],[4,4,4],[5,3,6],[6,6,4],[6,4,5,4],[6,6,6,5],[6,6,6,6,8]
];
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const TAU=Math.PI*2;
function rng(s){return ()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296}
const aux=new V(), temp=new V(), upAxis=new V(0,1,0);
const ease=(t,dt)=>1-Math.exp(-dt*t);
const wrap=r=>Math.atan2(Math.sin(r),Math.cos(r));
function turn(heading,x,y,z){
  heading.set(Math.asin(clamp(y,-1,1)),Math.atan2(x,-z),0);
  return heading;
}
export class Mission {
  constructor(level,score,prefs,event){
    Object.assign(this,{level,score,prefs,event,t:0,age:0,speed:16,boost:0,energy:1,pulse:0,
      yaw:0,pitch:0,bank:0,hp:100,shield:100,hitTime:-10,fireTime:0,stun:0,manual:0,
      shake:0,end:'',endTimer:0,combo:0,lastHit:-5,toast:'',toastUntil:0,completed:0,
      fireAnim:0,highlight:0,focus:null,lock:null,scored:[],p:new V(),front:new V(0,0,-1),right:new V(1,0,0),up:new V(0,1,0),
      cores:[],drones:[],nodes:[],shots:[],rocks:[],active:0,rand:rng(9000+level*113),aim:new V(0,0,-1)});
    this.total=sectors[level-1].length;
    this.setup();
  }
  setup(){
    const R=this.rand;
    // Successive fortresses lie on a slalom course through the belt.
    let center=new V(0,2,-124);
    const layout=sectors[this.level-1];
    layout.forEach((count,i)=>{
      const final=this.level===12&&i===4;
      const q=new Quaternion().setFromEuler(new Euler((R()-.5)*.25,i?(R()-.5)*.78:-.16,.05));
      const health=31+this.level*2+(final?34:0);
      const core={p:center.clone(),q,r:10,hp:health,max:health,type:'core',nodes:[],i,open:false,rate:1,dead:false};
      this.cores.push(core);
      const offset=i===0&&this.level===1?Math.PI/2:R()*TAU;
      for(let j=0;j<count;j++){
        const a=j*TAU/count+offset;
        const length=count>5?25+(j%2)*5:21+(this.level%3)*1.5;
        const p=new V(length*Math.cos(a),length*Math.sin(a),0).applyQuaternion(q).add(center);
        const hp=13+Math.floor(this.level*.8);
        const node={p,r:3,q,type:'node',core,hp,max:hp,rate:1.4+j*.85+R(),length,a,dead:false};
        core.nodes.push(node);this.nodes.push(node);
      }
      const dx=(i%2?-1:1)*(80+50*R());
      center.add(new V(dx,(R()-.5)*94,-145-42*R()));
    });
    this.spawnWave();
    // Leave flight corridors clear of large rocks.
    for(let i=0;i<390&&this.rocks.length<205;i++){
      const z=i<145?22-R()*275:45-R()*(300+190*(this.total-1));
      const x=(R()-.47)*(i<145?342:520),y=(R()-.5)*(i<145?211:330);
      const r=.58+R()**3*10;
      const p=new V(x,y,z);
      if(this.cores.some(c=>p.distanceTo(c.p)<55+r))continue;
      if(Math.abs(x)<32+r&&Math.abs(y)<31+r&&z>-170)continue;
      if(Math.abs(y)<36+r&&x>-28&&x<161&&z<-148)continue;
      this.rocks.push({x,y,z,r,p});
    }
    this.rocks.push(...[[-32,9,-28,5],[37,-12,-45,6],[55,21,-67,3.3],[-53,-23,-75,4.3],[-24,-11,-24,1.8],[27,11,-25,2.3]].map(([x,y,z,r])=>({x,y,z,r,p:new V(x,y,z)})));
    this.focus=this.nodes[0];
  }
  spawnWave(){
    const station=this.cores[this.active],count=Math.min(9,2+Math.floor(this.level/2)+this.active);
    for(let i=0;i<count;i++){
      const phase=i*TAU/count+.44;
      const p=station.p.clone().add(new V(Math.cos(phase)*40,Math.sin(phase)*18,45+this.rand()*18));
      const heavy=(this.level>2&&i%3===2);
      const hp=heavy?10:6;
      this.drones.push({p,v:new V(),phase,heavy,r:2.1,type:'drone',hp,max:hp,rate:2.7+i*.62,dead:false,born:this.t});
    }
  }
  get station(){return this.cores[this.active]}
  toastFor(str,d=1.55){this.toast=str;this.toastUntil=this.t+d}
  get threats(){return [...this.station.nodes,this.station,...this.drones]}
  target(aim,force=false){
    let best=-5,focus=null,auto=null,value=-5;
    const assist=this.prefs.assist, mode=this.prefs.difficulty;
    for(const o of this.threats){
      if(o.dead||o.type==='core'&&!o.open)continue;
      const dir=aux.copy(o.p).sub(this.p),d=dir.length();
      const dot=dir.normalize().dot(aim),drone=o.type==='drone';
      const limit=(assist?[.155,.102,.066][mode]:.007)+Math.atan(o.r/Math.max(d,1));
      const f=dot+(drone?-.003:0);
      if(d<315&&dot>Math.cos(limit)&&f>best){best=f;focus=o}
      if(!drone&&dot>value){auto=o;value=dot}
    }
    this.focus=auto;
    this.lock=focus;
    if(!focus&&assist&&!force&&auto&&value>Math.cos(mode===0?.56:mode===1?.14:.07))this.lock=auto;
    if(this.lock&&this.lock.dead)this.lock=null;
  }
  move(dt,input){
    let {sx,sy,mouse,boost,face}=input;
    this.manual=Math.max(0,this.manual-dt);
    if(sx||sy||mouse)this.manual=.84;
    if(face)this.manual=0;
    const c=this.station;
    const direct=mouse||this.front;
    const previous=this.lock;
    this.target(direct,!!mouse||this.manual>0);
    if(input.fire&&previous&&!previous.dead&&this.prefs.assist&&!this.lock&&!sx&&!sy&&
       aux.copy(previous.p).sub(this.p).normalize().dot(direct)>.971)this.lock=previous;
    const follow=face||(!this.manual&&this.prefs.assist);
    const easy=this.prefs.difficulty===0, lost=aux.copy(c.p).sub(this.p).normalize().dot(this.front)<.43;
    const regroup=lost||c.p.distanceTo(this.p)>177;
    const look=face?this.focus:follow?(this.lock?.type!=='drone'&&this.lock||(easy?this.focus:regroup?c:null)):null;
    let yawRate=sx*1.65,pitchRate=sy*1.25;
    if(look||mouse){
      const dir=look?temp.subVectors(look.p,this.p).normalize():mouse;
      const angles=turn(aux,dir.x,dir.y,dir.z);
      const ry=wrap(angles.y-this.yaw),rx=angles.x-this.pitch;
      const dead=mouse?.29:0;
      const limit=face?2.6:1.55;
      yawRate=clamp((ry-Math.sign(ry)*Math.min(dead,Math.abs(ry)))*(mouse?1.95:2.3),-limit,limit);
      pitchRate=clamp((rx-Math.sign(rx)*Math.min(dead*.75,Math.abs(rx)))*(mouse?2.25:2.3),-limit,limit);
    }
    this.yaw=wrap(this.yaw+yawRate*dt);
    this.pitch=clamp(this.pitch+pitchRate*dt,-1.43,1.43);
    this.bank+=(-yawRate*.38-this.bank)*ease(5.6,dt);
    this.front.set(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(this.yaw)*Math.cos(this.pitch));
    this.right.crossVectors(this.front,upAxis).normalize();this.up.crossVectors(this.right,this.front);
    this.aim.copy(mouse||this.front);
    const dist=c.p.distanceTo(this.p),near=clamp((dist-39)/48,.08,1);
    if(this.energy<.01)this.exhausted=true;
    if(!boost||this.energy>.48)this.exhausted=false;
    const active=boost&&!this.exhausted&&this.energy>.01;
    if(active&&!this.boosting)this.event('boost');
    this.boosting=active;
    this.energy=clamp(this.energy+(active?-.38:.18)*dt,0,1);
    this.boost+=((active?1:0)-this.boost)*ease(4.2,dt);
    const speed=(c.p.z-this.p.z < -175?32:18)*near+this.boost*36;
    this.speed+=(speed-this.speed)*ease(3.1,dt);
    this.p.addScaledVector(this.front,this.speed*dt);
    // Bank to side-slip while turning. Near a fortress, keep a clear shot at the whole structure.
    this.p.addScaledVector(this.right,-this.bank*dt*13);
    const minDistance=37;
    if(c.p.distanceTo(this.p)<minDistance){
      const n=aux.subVectors(this.p,c.p).normalize();
      this.p.copy(c.p).addScaledVector(n,minDistance);
    }
    if(dist>235){
      this.p.addScaledVector(aux.subVectors(c.p,this.p).normalize(),Math.min(90,(dist-235)*2.5)*dt);
      if(this.manual>0||!this.prefs.assist)this.toastFor('Return to the fortress',.6);
    }
    for(const rock of this.rocks){
      const d=rock.p.distanceToSquared(this.p);
      if(d<(rock.r+1.7)**2){
        const n=aux.subVectors(this.p,rock.p).normalize();
        this.p.copy(rock.p).addScaledVector(n,rock.r+1.73);
        if(this.t-this.hitTime>.85)this.hurt(12);
      }
    }
  }
  launch(input){
    this.fireTime=.141;
    this.fireAnim=.085;this.event('fire');
    const lock=this.lock;
    const aim=lock?lock.p.clone():this.aim.clone().multiplyScalar(180).add(this.p);
    if(lock?.v)aim.addScaledVector(lock.v,this.p.distanceTo(aim)/245);
    for(const side of [-1,1]){
      const p=this.p.clone().addScaledVector(this.right,2.37*side).addScaledVector(this.front,.65);
      const v=aim.clone().sub(p).setLength(255);
      this.shots.push({p,v,life:1.45,enemy:false})
    }
  }
  hostile(o,angle=0){
    const R=this.rand,p=o.p.clone(),d=p.distanceTo(this.p);
    if(d>205||d<6)return;
    const v=this.p.clone().sub(p);
    const spread=[5.2,3.6,2.7][this.prefs.difficulty];
    v.addScaledVector(this.right,(R()-.5)*spread).addScaledVector(this.up,(R()-.5)*spread);
    v.applyAxisAngle(upAxis,angle).setLength(31+this.level*.93);
    p.addScaledVector(v,(o.r+.3)/v.length());
    this.shots.push({p,v,life:6.2,enemy:true});
    if(!angle)this.event('enemy',p);
  }
  incoming(dt){
    const c=this.station,rate=[1.4,1,.78][this.prefs.difficulty];
    for(const o of c.nodes){
      if(o.dead)continue;
      o.rate-=dt;
      if(o.rate<=0){
        this.hostile(o);o.rate=(3.1+this.rand()*2.5)*rate;
      }
    }
    if(c.open&&(c.rate-=dt)<=0){
      this.hostile(c);
      if(this.level>1){this.hostile(c,-.11);this.hostile(c,.11)}
      c.rate=1.65*rate;
    }
    for(const d of this.drones){
      if(d.dead)continue;
      const t=this.t-d.born,a=t*(d.heavy?.43:.64)+d.phase;
      const base=aux.copy(this.p).lerp(c.p,.54);
      base.x+=Math.cos(a)*(32+7*Math.cos(t));
      base.y+=Math.sin(a*1.7)*17;
      base.z+=Math.sin(a*2)*11;
      d.v.subVectors(base,d.p).multiplyScalar(2.5).clampLength(0,23);
      d.p.addScaledVector(d.v,dt);
      if((d.rate-=dt)<=0){
        this.hostile(d);
        if(d.heavy){this.hostile(d,-.19);this.hostile(d,.19)}
        d.rate=(3.8+this.rand()*2)*rate;
      }
    }
  }
  hurt(amount){
    if(this.t-this.hitTime<.38||this.stun>0||this.end)return;
    this.hitTime=this.t;this.shake=.33;
    this.event('damage',this.p);
    const dmg=Math.round(amount*[.62,1,1.42][this.prefs.difficulty]);
    this.hp=Math.round(this.hp-Math.max(0,dmg-this.shield));this.shield=Math.max(0,this.shield-dmg);
    if(this.hp<=0){
      this.hp=0;this.end='lose';this.endTimer=1.35;
      this.event('boom',this.p,4)
    }
  }
  hit(o,n,p){
    if(o.dead||this.end)return;
    if(o.type==='core'&&!o.open){
      this.event('shield',p,1.3);
      if(this.t>this.toastUntil)this.toastFor('Destroy the outer nodes first',1.3);
      return
    }
    o.hp-=n;o.flash=this.t;this.lastHit=this.t;
    if(n<=1)this.event('hit',p,1.2);
    if(o.hp>0)return;
    o.dead=true;
    const value=o.type==='node'?250:o.type==='drone'?100:1000;
    this.score+=value;this.scored.push({p:o.p.clone(),value,t:this.t});
    this.event(o.type==='core'?'core':'boom',o.p,o.r);
    if(o.type==='node'){
      this.shield=Math.min(100,this.shield+8);
      this.shake=Math.max(this.shake,.14);
      if(o.core.nodes.every(x=>x.dead)){
        o.core.open=true;this.toastFor('Core exposed');this.event('pickup')
      }
    }
    if(o.type==='core'){
      this.shake=.5;this.completed++;
      for(const d of this.drones)if(!d.dead){d.dead=true;this.event('boom',d.p,2)}
      this.shots.length=0;
      if(this.completed>=this.total){
        this.end='win';this.endTimer=2.15;this.score+=Math.ceil(this.hp)*5;
        this.toastFor('Fortress destroyed',1.8)
      }else{
        this.active++;this.shield=Math.min(100,this.shield+55);this.hp=Math.min(100,this.hp+12);
        this.stun=1.7;this.manual=0;this.drones.length=0;this.spawnWave();
        this.toastFor('Fortress '+(this.active+1)+' / '+this.total);
      }
    }
    this.lock=null;
  }
  triggerPulse(){
    if(this.pulse>0||this.end)return;
    this.pulse=8;this.stun=1.45;
    this.event('pulse',this.p,75);
    this.shots=this.shots.filter(s=>!s.enemy||s.p.distanceTo(this.p)>80);
    for(const o of this.threats){
      if(!o.dead&&o.p.distanceTo(this.p)<75&&(o.type!=='core'||o.open))this.hit(o,o.type==='drone'?10:5,o.p)
    }
  }
  fly(dt){
    const list=this.threats;
    for(let i=this.shots.length-1;i>=0;i--){
      const s=this.shots[i];if(!s)break;
      s.life-=dt;
      s.p.addScaledVector(s.v,dt);
      if(s.enemy){
        if(this.p.distanceToSquared(s.p)<2.05**2){this.hurt(13);s.life=0}
      }else{
        for(const o of list){
          if(o.dead||s.p.distanceToSquared(o.p)>(o.r+.53)**2)continue;
          this.hit(o,1,s.p);s.life=0;break;
        }
      }
      if(s.life<=0)this.shots.splice(i,1);
    }
  }
  tick(dt,input){
    this.t+=dt;this.shake*=Math.exp(-dt*5.1);
    this.scored=this.scored.filter(o=>this.t-o.t<1.15);
    if(this.end){this.endTimer-=dt;return}
    for(const k of ['pulse','stun','fireTime','fireAnim'])this[k]=Math.max(0,this[k]-dt);
    if(this.t-this.hitTime>4)this.shield=Math.min(100,this.shield+dt*4);
    this.move(dt,input);
    if(input.pulse)this.triggerPulse();
    if(input.fire&&this.fireTime<=0&&!this.end)this.launch(input);
    if(!this.end){this.incoming(dt);this.fly(dt)}
  }
}
