import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = 2 * Math.PI;
const BLACK = 0x111825, IRON = 0x293648, ALLOY = 0x516074, SILVER = 0x8895a5;
const RED = 0xb13021, MAGMA = 0xff3614, HOT = 0xff9b3b, ICE = 0xbce9ff;
const surface = new T.MeshStandardMaterial({vertexColors:true, metalness:.44, roughness:.42});
const beacon = new T.MeshBasicMaterial({vertexColors:true, toneMapped:false});
const colors = new Map();
function rgb(hex) {
  if (!colors.has(hex)) colors.set(hex,new T.Color(hex));
  return colors.get(hex);
}

// Sweep a cross section around the local Z axis. Each section stores a radius,
// axial depth and the color of the face leading to the next point.
class Batch {
  p=[]; c=[]; index=[];
  vertex(x,y,z,h) {
    const v = rgb(h);
    this.p.push(x,y,z);
    this.c.push(v.r,v.g,v.b);
  }
  sweep(path,center=0,width=TAU,steps=48) {
    const a=center-width/2, b=center+width/2;
    for (let i=0; i<steps; i++) {
      const u = a+i*width/steps, v = a+(i+1)*width/steps;
      const c0=Math.cos(u), s0=Math.sin(u), c1=Math.cos(v), s1=Math.sin(v);
      for (let k=1; k<path.length; k++) {
        const [r,z,t]=path[k-1], [R,Z]=path[k], n=this.p.length/3;
        this.vertex(c0*r,s0*r,z,t);
        this.vertex(c0*R,s0*R,Z,t);
        if (R>0) this.vertex(c1*R,s1*R,Z,t);
        if (r>0) this.vertex(c1*r,s1*r,z,t);
        this.index.push(n,n+1,n+2);
        if(r>0 && R>0) this.index.push(n,n+2,n+3);
      }
    }
    if (width<TAU && path.length>2) {
      for(const angle of [a,b]) {
        const n=this.p.length/3;
        for (const [r,z] of path) this.vertex(r*Math.cos(angle),r*Math.sin(angle),z,IRON);
        for(let k=2;k<path.length;k++) {
          if(angle===a) this.index.push(n,n+k,n+k-1);
          else this.index.push(n,n+k-1,n+k);
        }
      }
    }
  }
  // A raised tile, recessed at its upper edge to catch the light.
  tile(a,w,r0,r1,z0,z1,color,steps=1,bevel=0) {
    const b=Math.min(bevel,(r1-r0)*.45,(z1-z0)*.85);
    if (b>0) {
      this.sweep([[r0,z0,IRON],[r0,z1-b,ALLOY],[r0+b,z1,color],
        [r1-b,z1,SILVER],[r1,z1-b,IRON],[r1,z0]],a,w,steps);
    } else {
      this.sweep([[r0,z0,BLACK],[r0,z1,color],[r1,z1,IRON],[r1,z0]],a,w,steps);
    }
  }
  strip(a,w,r0,r1,z,color,steps=1) {
    this.sweep([[r0,z,color],[r1,z]],a,w,steps);
  }
  window(a,w,r,z0,z1,color,steps=1) {
    this.sweep([[r,z1,color],[r,z0]],a,w,steps);
  }
  build(parent,material,name,both=true) {
    let g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    if(both) {
      // Reuse the whole modeled half and correct winding after mirroring.
      const back=g.clone().scale(1,1,-1), idx=back.index.array;
      for(let i=0;i<idx.length;i+=3) {
        const t=idx[i+1]; idx[i+1]=idx[i+2]; idx[i+2]=t;
      }
      const joined=mergeGeometries([g,back]);
      g.dispose(); back.dispose(); g=joined;
    }
    const mesh=new T.Mesh(g,material);
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
}

// A procedural plasma lens. The flare and its glow occupy a single draw.
// The transparent fringe falls across the adjacent armor. There are no
// screen-space passes and no render targets for bloom.
let plasmaTexture;
function plasma() {
  if (plasmaTexture) return plasmaTexture;
  const size=384, pixels=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
    const x=(2*i+1)/size-1,y=(2*j+1)/size-1;
    const r=Math.hypot(x,y), a=Math.atan2(y,x), t=r*3.15;
    const v=Math.sin(a*13+t*8)*Math.cos(a*7-t*4);
    const noise=Math.sin(94*x+Math.cos(70*y))*Math.sin(102*y+Math.cos(113*x));
    const edge=t+.025*v+.012*noise;
    const disk=1/(1+Math.exp(95*(edge-1)));
    const center=Math.exp(-4.2*t*t);
    const gas=.5+.25*v+.25*noise;
    const ring=Math.exp(-Math.abs(t-.90)*35)+Math.exp(-Math.abs(edge-.68)*55)*.48;
    const beam=Math.exp(-Math.abs(y)*88)*Math.max(0,1-r)*.8;
    const glow=Math.pow(1-r,2)*1.22;
    const red=glow+disk*(.8+gas*.26)+ring+beam;
    const green=.23*glow+disk*(.28+gas*.44+1.7*center)+ring*.86+beam*.64;
    const blue=.04*glow+disk*(.03+gas*.12+1.58*center)+ring*.43+beam*.49;
    const offset=(j*size+i)*4;
    if(r<1) {
      pixels[offset]=Math.min(255,red*255);
      pixels[offset+1]=Math.min(255,green*255);
      pixels[offset+2]=Math.min(255,blue*255);
      pixels[offset+3]=255;
    }
  }
  const map=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return plasmaTexture=map;
}

function addLens(parent,r,z,tint) {
  const material=new T.MeshBasicMaterial({
    map:plasma(),color:tint,toneMapped:false,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false
  });
  const diameter=r*6.3;
  const a=new T.PlaneGeometry(diameter,diameter).translate(0,0,z);
  const b=a.clone().rotateY(Math.PI);
  const lens=new T.Mesh(mergeGeometries([a,b]),material);
  a.dispose(); b.dispose();
  lens.name='Plasma';
  parent.add(lens);
  return lens;
}

export function createCore() {
  const core=new T.Group(), mantle=new T.Group(), rotor=new T.Group();
  core.name='Reactor';
  mantle.name='Outer armor';
  rotor.name='Iris';
  core.add(mantle,rotor);

  const shell=new Batch(), fixedLight=new Batch();
  shell.sweep([
    [0,4.34,0x741106],[2.8,4.34,0x68140f],[2.8,4.65,0xc44625],
    [2.96,4.85,IRON],[3.24,4.85,SILVER],[3.4,4.68,BLACK],
    [3.4,3.5,0x401817],[4.25,3.5,IRON],[4.25,2.25,BLACK],
    [6.4,2.25,IRON],[6.4,1.51,BLACK],[8.56,1.51,ALLOY],
    [8.93,1.25,IRON],[8.93,.42,BLACK],[8.62,.35,IRON],[8.62,0]
  ]);
  fixedLight.strip(0,TAU,2.96,3.12,4.875,HOT,48);
  fixedLight.strip(0,TAU,3.47,3.94,3.52,MAGMA,48);
  fixedLight.window(0,TAU,8.66,0,.13,MAGMA,48);
  for(let i=0;i<24;i++) {
    const a=i*TAU/24;
    shell.tile(a,.128,3.16,3.50,4.12,4.96,i%3 ? ALLOY:RED);
    fixedLight.strip(a,.065,3.21,3.45,4.98,i%3 ? HOT:ICE);
    shell.tile(a,.095,5.72,6.5,2.21,2.62,ALLOY);
    fixedLight.strip(a+.12,.11,5.99,6.18,2.28,MAGMA);
  }
  shell.build(core,surface,'Reactor housing');
  fixedLight.build(core,beacon,'Thermal vents');

  const fins=new Batch(), finsLight=new Batch();
  for(let i=0;i<18;i++) {
    const a=i*TAU/18;
    fins.sweep([[3.79,2.42,BLACK],[3.79,3.78,0xc45b34],
      [3.94,4.25,i%3===0?RED:ALLOY],[4.41,4.08,IRON],
      [5.78,3.28,SILVER],[5.98,3.07,BLACK],[5.98,2.42]],a,.31,2);
    fins.tile(a-.068,.089,4.38,5.48,3.52,4.11,IRON);
    finsLight.strip(a-.068,.043,4.48,5.38,4.124,MAGMA);
    finsLight.strip(a+.063,.102,4.05,4.25,4.25,HOT);
    finsLight.strip(a+.055,.089,5.58,5.78,3.44,i%3===0?ICE:MAGMA);
  }
  fins.build(rotor,surface,'Rotary vanes');
  finsLight.build(rotor,beacon,'Vane indicators');

  const plates=new Batch(), lamps=new Batch();
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    const broad=i%3===0;
    const radius=broad?10.16:9.61;
    const top=broad?3.42:3.12;
    plates.sweep([[6.31,1.32,BLACK],[6.31,top-.21,ALLOY],
      [6.56,top,broad?0x71312b:0x394456],[8.35,top,IRON],
      [radius-.36,2.79,SILVER],[radius,2.34,IRON],
      [radius,.48,ALLOY],[radius-.39,.28,BLACK],[radius-.39,0]],a,.461,4);
    // Split armored segments, an engraved central panel and raised lips.
    plates.tile(a-.112,.192,6.8,8.28,top-.125,top+.18,broad?RED:ALLOY,2,.08);
    for(let j=0;j<4;j++) {
      const r=7.43+j*.157;
      plates.strip(a-.112,.118,r,r+.089,top+.19,IRON,2);
    }
    plates.strip(a-.161,.032,7.045,7.219,top+.19,SILVER);
    lamps.strip(a-.109,.046,7.045,7.219,top+.19,broad?HOT:ICE);
    plates.tile(a+.124,.139,6.62,8.58,top-.28,top+.32,ALLOY,2,.1);
    plates.strip(a+.127,.071,6.84,8.34,top+.34,IRON);
    plates.tile(a-.025,.315,8.56,radius-.38,2.48,top+.09,IRON,3,.128);
    plates.strip(a-.035,.284,8.8,9.1,top+.11,BLACK,3);
    plates.tile(a-.01,.39,6.27,6.69,top-.21,top+.28,IRON,3,.07);
    lamps.strip(a,.255,6.4,6.56,top+.3,broad?HOT:MAGMA,3);
    lamps.strip(a+.12,.045,6.96,7.82,top+.357,broad?HOT:MAGMA);
    for(let j=0;j<6;j++) {
      const t=a-.158+j*.048;
      lamps.strip(t,.03,8.85,9.006,top+.133,(i+j)%5===1?HOT:ICE);
      lamps.window(t,.031,radius+.015,1.44,1.65,(j+i)%3?HOT:ICE);
    }
    lamps.window(a,.276,radius+.025,.74,.94,MAGMA,3);
    for (const sign of [-1,1]) {
      const t=a+sign*.192;
      plates.tile(t,.056,radius-.72,radius+.09,.48,2.84,ALLOY);
      lamps.strip(t,.027,radius-.56,radius-.09,2.86,HOT);
    }
    if(broad) {
      plates.tile(a-.015,.151,9.24,10.22,1.89,3.76,ALLOY,2,.16);
      plates.strip(a-.03,.087,9.46,10.04,3.79,BLACK);
      for(let j=0;j<3;j++) lamps.strip(a-.03,.074,9.49+j*.19,9.58+j*.19,3.81,MAGMA);
    }
  }
  plates.build(mantle,surface,'Segmented armor');
  lamps.build(mantle,beacon,'Docking windows');

  const lens=addLens(core,2.86,5.02,0xfff1d7);
  core.userData.animate=(time,health=1)=>{
    mantle.rotation.z=.18+time*.103;
    rotor.rotation.z=-time*.365;
    const damaged=1-Math.min(1,Math.max(0,health));
    lens.material.opacity=.94+.057*Math.sin(time*6.25)+damaged*.2*Math.sin(time*18);
    const size=1+.031*Math.sin(time*4.3)+damaged*.018*Math.sin(time*29);
    lens.scale.set(size,size,1);
  };
  return core;
}

export function createTurret() {
  const group=new T.Group(), frame=new Batch(), lamps=new Batch();
  group.name='Fortress node';
  frame.sweep([[0,1.58,0x9b1010],[1.07,1.58,RED],[1.07,1.93,IRON],
    [1.59,1.93,SILVER],[1.84,1.62,BLACK],[1.84,1.36,IRON],
    [2.18,1.36,ALLOY],[2.62,.89,IRON],[2.62,0]],0,TAU,16);
  lamps.strip(0,TAU,1.07,1.29,1.951,MAGMA,24);
  lamps.strip(0,TAU,1.86,2.13,1.385,MAGMA,16);
  lamps.window(0,TAU,2.65,0,.155,MAGMA,16);
  for(let i=0;i<8;i++) {
    const a=i*TAU/8+.392699;
    const large=i%2===0;
    const radius=large?3.04:2.82;
    const z=large?2.035:1.775;
    frame.sweep([[1.72,.32,BLACK],[1.72,z-.2,SILVER],[1.94,z,large?0x7b3030:ALLOY],
      [2.51,z-.12,IRON],[radius,1.23,IRON],[radius,.23]],a,.505,2);
    frame.tile(a,.194,1.89,2.76,1.33,z+.115,IRON);
    lamps.strip(a,.108,1.975,2.62,z+.136,large?HOT:MAGMA);
    lamps.window(a,.28,radius+.027,.57,.81,MAGMA);
    lamps.strip(a+.185,.112,2,2.20,z+.02,ICE);
  }
  frame.build(group,surface,'Node housing');
  lamps.build(group,beacon,'Tracking lights');
  addLens(group,1.11,2.185,0xff9473);
  return group;
}

export function createConduit(length=15) {
  const group=new T.Group(), pipe=new Batch(), lights=new Batch();
  group.name='Power conduit';
  const L=Math.max(.2,length);
  // Author along +Z, then bake a rotation. The caller can aim the group
  // anywhere while keeping the pivot precisely on the first socket.
  pipe.window(0,TAU,.78,0,L,BLACK,8);
  const count=Math.max(1,Math.round(L/3.3));
  for(let i=0;i<4;i++) {
    const a=i*TAU/4;
    pipe.sweep([[.66,L,IRON],[.94,L,ALLOY],[.94,0,IRON],[.66,0]],a,.8,2);
    lights.window(a,.146,.98,0,L,i%2?HOT:MAGMA);
    pipe.sweep([[.74,L,IRON],[.92,L,IRON],[.92,0,BLACK],[.74,0]],a+TAU/8,.314,1);
  }
  for(let i=0;i<count;i++) {
    const center=(i+.5)*L/count;
    const w=Math.min(.35,L/count*.19), h=i%2?1.14:1.23;
    pipe.sweep([[.71,center+w,IRON],[h-.1,center+w,SILVER],
      [h,center+.6*w,IRON],[h,center-.6*w,ALLOY],
      [h-.1,center-w,IRON],[.71,center-w]],0,TAU,8);
    lights.window(0,TAU,h+.012,center-.17*w,center+.17*w,MAGMA,8);
  }
  pipe.build(group,surface,'Pipe jackets',false).geometry.rotateY(Math.PI/2);
  lights.build(group,beacon,'Bus lights',false).geometry.rotateY(Math.PI/2);
  return group;
}
