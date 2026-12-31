import * as T from 'three';

// All light is local to depth-tested geometry. The soft edges are generated
// once, avoiding both full-screen bloom and per-frame canvas uploads.
const tau=Math.PI*2;
const clamp=x=>Math.min(1,Math.max(0,x));
function profile(style) {
  const n=style==='gas'?128:64;
  const pixels=new Uint8Array(n*n*4);
  for(let j=0,o=0;j<n;j++) for(let i=0;i<n;i++,o+=4){
    const x=2*(i+.5)/n-1,y=2*(j+.5)/n-1,r2=x*x+y*y;
    let a=0;
    if(style==='streak'){
      a=(.82*Math.exp(-18*x*x)+.18*Math.exp(-4*x*x))
        *Math.pow(.5+.5*y,.56)*clamp((1-y)*9);
    } else if(style==='gas'){
      // Nested warps break up the edge of each billowing fire pocket.
      const v=Math.sin(7*x+Math.sin(y*8)+.46*Math.sin(x*25+y*24));
      const u=Math.cos(9*y-v*2+.5*Math.sin(34*x-27*y));
      const noise=.42*v+.36*u+.14*Math.sin(32*x+6*v)*Math.cos(22*y+4*u)
        +.08*Math.sin(82*y+4*v)*Math.cos(95*x-2*u);
      const r=Math.sqrt(r2)+.18*noise;
      a=(.31+.69*clamp(.52+noise))*clamp((.8-r)*9)*clamp(1-r2)
        +.47*Math.exp(-4*r2);
    } else {
      a=.68*Math.exp(-12*r2)+.33*Math.exp(-4*r2);
    }
    pixels[o]=pixels[o+1]=pixels[o+2]=255;
    pixels[o+3]=Math.round(255*clamp(a));
  }
  const map=new T.DataTexture(pixels,n,n);
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

function waveGeometry(){
  const positions=[],colours=[],indices=[];
  const edges=[[.846,0],[.961,.095],[.989,.38],[.996,1],[1,.55],[1.023,0]];
  for(let j=0;j<edges.length;j++){
    const [r,g]=edges[j];
    for(let i=0;i<96;i++){
      const angle=i*tau/96, k=j*96+i, next=j*96+(i+1)%96;
      positions.push(r*Math.cos(angle),r*Math.sin(angle),0);
      colours.push(g,g,g);
      if(j)indices.push(k-96,k,next,k-96,next,next-96);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);
  return geometry;
}

const tint=new T.Color(), matrix=new T.Matrix4();
class Batch extends T.InstancedMesh {
  constructor(scene,label,style,max){
    const wave=style==='wave';
    const material=new T.MeshBasicMaterial({map:wave?null:profile(style),
      blending:T.AdditiveBlending,transparent:true,toneMapped:false,
      vertexColors:wave,side:wave?T.DoubleSide:T.FrontSide,
      depthWrite:false,fog:false});
    material.forceSinglePass=true;
    super(wave?waveGeometry():new T.PlaneGeometry(),material,max);
    this.name=label;
    this.count=0;
    this.frustumCulled=false;
    this.visible=false;
    this.renderOrder=8;
    this.setColorAt(0,tint);
    this.instanceColor.setUsage(T.DynamicDrawUsage);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this);
  }
  write(m,r,g,b){
    if (this.count>=this.instanceMatrix.count) return;
    this.setMatrixAt(this.count,m);
    this.setColorAt(this.count,tint.setRGB(r,g,b));
    this.count++;
  }
  upload(){
    this.visible=this.count>0;
    if(!this.visible)return;
    this.instanceMatrix.clearUpdateRanges();
    this.instanceMatrix.addUpdateRange(0,16*this.count);
    this.instanceMatrix.needsUpdate=true;
    this.instanceColor.clearUpdateRanges();
    this.instanceColor.addUpdateRange(0,3*this.count);
    this.instanceColor.needsUpdate=true;
  }
}

const axis=new T.Vector3(0,0,1),scale=new T.Vector3(),q=new T.Quaternion();
const right=new T.Vector3(),along=new T.Vector3(),face=new T.Vector3(),middle=new T.Vector3();
function billboard(batch,camera,p,w,h,r,g,b,spin=0){
  q.copy(camera.quaternion);
  if(spin) q.multiply(turn.setFromAxisAngle(axis,spin));
  batch.write(matrix.compose(p,q,scale.set(w,h,1)),r,g,b);
}
const turn=new T.Quaternion();
function trail(batch,camera,p,v,length,width,r,g,b){
  // Place a ribbon along the actual flight vector. The cross axis faces
  // the camera, so its thickness survives banking and off-axis views.
  along.copy(v).normalize();
  face.subVectors(camera.position,p);
  right.crossVectors(along,face);
  if(right.lengthSq()<1e-10)return;
  right.normalize();
  face.crossVectors(right,along);
  right.multiplyScalar(width);
  middle.copy(p).addScaledVector(along,-length*.5);
  along.multiplyScalar(length);
  batch.write(matrix.makeBasis(right,along,face).setPosition(middle),r,g,b);
}

const R=Math.random;
const forward=new T.Vector3(),point=new T.Vector3();
const circles = [new T.Quaternion()];
for(let i=0;i<4;i++) circles.push(new T.Quaternion().setFromEuler(new T.Euler(1.23,0,i*Math.PI/4,'ZXY')));

export class Effects {
  constructor(scene){
    // Large batches force vertex-attribute instancing instead of allocating
    // a large uniform array on mobile WebGL devices with small UBO limits.
    this.light=new Batch(scene,'Shot heads and flashes','glow',1024);
    this.tails=new Batch(scene,'Tracers and ejecta','streak',1024);
    this.gas=new Batch(scene,'Plasma clouds','gas',192);
    this.rings=new Batch(scene,'Shock fronts','wave',32);
    this.batches=[this.light,this.tails,this.gas,this.rings];
    this.slots=Array.from({length:560},()=>({
      origin:new T.Vector3(),dir:new T.Vector3(),age:0,life:0,style:'',size:0,
      spin:0,velocity:0,cold:false
    }));
    this.reset();
  }
  reset(){
    this.active=0;
    for(const batch of this.batches){
      batch.count=0;
      batch.visible=false;
    }
  }
  particle(pos,style,size,life,velocity,delay,cold=false){
    if(this.active>=this.slots.length)return;
    const slot=this.slots[this.active++];
    slot.age=-delay;
    slot.origin.copy(pos);
    slot.style=style;
    slot.size=size;
    slot.life=life;
    slot.spin=(R()-.5)*tau;
    slot.velocity=velocity;
    slot.cold=cold;
    const z=R()*2-1, r=Math.sqrt(1-z*z), a=R()*tau;
    slot.dir.set(r*Math.cos(a),r*Math.sin(a),z);
  }
  burst(pos,type,size=1){
    const pulse=type==='pulse', core=type==='core', boom=core||type==='boom';
    const cold=type==='shield'||pulse;
    if(pulse){
      this.particle(pos,'sphere',size,.71,0,0,true);
      this.particle(pos,'flash',3,.17,0,0,true);
      return;
    }
    this.particle(pos,'flash',size,core?.54:boom?.29:.13,0,0,cold);
    if(boom||cold)this.particle(pos,'wave',size*(core?4.8:boom?3.1:1.85),core?1.26:boom?.64:.28,0,0,cold);
    const count=core?58:boom?24:7;
    for(let i=0;i<count;i++){
      const speed=(.54+.95*R())*(core?61:boom?37:19);
      const life=(.55+.56*R())*(core?1.68:boom?.87:.33);
      this.particle(pos,'spark',core?.36:boom?.23:.136,life,speed,R()*(core?.25:.038),cold);
    }
    if(!boom)return;
    for(let i=0;i<(core?33:15);i++){
      const delay=i===0?0:(core?.73:.24)*R()**1.6;
      const life=(core?1.18:.64)*(.65+R()*.59);
      this.particle(pos,'cloud',size*(.47+R()*.81),life,(core?25:11)*(.55+R()),delay);
    }
  }
  update(dt,camera,shots=[]){
    for(const batch of this.batches)batch.count=0;
    forward.set(0,0,-1).applyQuaternion(camera.quaternion);
    for(const shot of shots) {
      const {p,v,enemy}=shot;
      if(middle.subVectors(p,camera.position).dot(forward)<.3)continue;
      const d=Math.min(1.72,1+.004*Math.max(0,middle.length()-32));
      if(enemy){
        trail(this.tails,camera,p,v,4.62,1.64*d,1,.038,.009);
        trail(this.tails,camera,p,v,3.2,.61*d,1,.27,.045);
        billboard(this.light,camera,p,3.76*d,3.76*d,1.14,.027,.003);
        billboard(this.light,camera,p,.99*d,.99*d,1.97,1.23,.98);
      }else{
        trail(this.tails,camera,p,v,5.65,1.37*d,.011,.44,1.31);
        trail(this.tails,camera,p,v,5.18,.44*d,1.32,1.84,2.11);
        billboard(this.light,camera,p,1.63*d,1.63*d,.04,.65,1.51);
        billboard(this.light,camera,p,.64*d,.64*d,1.33,1.92,2.05);
      }
    }
    for(let i=0;i<this.active;){
      const slot=this.slots[i];
      slot.age+=dt;
      if(slot.age>=slot.life){
        this.slots[i]=this.slots[--this.active];
        this.slots[this.active]=slot;
        continue;
      }
      i++;
      if(slot.age<0)continue;
      const {style,origin,dir,velocity,age,size,cold,spin}=slot;
      const t=age/slot.life,fade=1-t,energy=fade*fade;
      if(style==='sphere'||style==='wave'){
        const sphere=style==='sphere';
        const radius=size*(1-fade**(sphere?1.58:2.5));
        const brightness=(cold?.39:.92)*fade;
        for(let k=0;k<(sphere?circles.length:1);k++){
          q.copy(camera.quaternion).multiply(circles[k]);
          matrix.compose(origin,q,scale.setScalar(Math.max(.001,radius)));
          const a=brightness*(k?.47:1);
          if(cold)this.rings.write(matrix,.046*a,.76*a,a);
          else this.rings.write(matrix,a,.38*a,.072*a);
        }
        if(sphere){
          // Cross sections of the advancing shell remain visible after
          // its outer limb has expanded beyond the chase camera.
          for(let k=0;k<3;k++){
            const f=.59+k*.18;
            point.copy(origin).addScaledVector(forward,radius*f);
            const s=radius*Math.sqrt(1-f*f);
            this.rings.write(matrix.compose(point,camera.quaternion,scale.setScalar(Math.max(.001,s))),
              .02*fade,.11*fade,.16*fade);
          }
        }
        continue;
      }
      const travel=velocity*age/(1+age*(style==='cloud'?1.9:.75));
      point.copy(origin).addScaledVector(dir,travel);
      const depth=middle.subVectors(point,camera.position).dot(forward);
      if(depth<.16)continue;
      if(style==='flash'){
        const r=cold?.082:1,g=cold?.66:.32,b=cold?1.15:.034;
        const d=Math.min(size*(3.41+2*t),2.03*depth);
        billboard(this.light,camera,point,d,d,r*energy,g*energy,b*energy);
        billboard(this.light,camera,point,d*2.6,d*.135,r*fade,g*fade,b*fade,-.036);
        billboard(this.light,camera,point,d*.61,d*.61,1.61*energy,1.57*energy,1.28*energy);
      }else if(style==='spark'){
        const hot=fade*(.84+.148*Math.sin(spin*10+age*38));
        const r=cold?.16*hot:hot,g=hot*(cold?.78:.16+.61*energy),b=cold?hot:.13*energy;
        const length=Math.min(travel+.08,velocity*.083)*(.35+.65*fade);
        trail(this.tails,camera,point,dir,length,size*2.28,r,g,b);
        billboard(this.light,camera,point,size*2.61,size*2.61,r,g,b);
      }else{
        const d=size*(.24+2.21*Math.sqrt(t));
        const a=Math.min(1,depth/d)*fade**1.56;
        billboard(this.gas,camera,point,d,d,1.22*a,a*(.05+.44*energy),.067*energy*a,spin*(1+.27*t));
      }
    }
    for(const batch of this.batches)batch.upload();
  }
}
