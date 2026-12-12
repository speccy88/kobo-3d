import * as T from 'three';

// The observer never translates with respect to an astronomical body.
// The planet's visible cap can therefore use nearly all of a square map.
const N = 1024, mask = N - 1, D = 2200, radius = .604;
const limb = Math.sqrt(1 - radius * radius);
const tau = Math.PI * 2, clamp = v => Math.max(0, Math.min(1, v));
const rand = seed => () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
function weather() {
  const random = rand(718342);
  const field = new Float32Array(N*N), lattice = new Float32Array(N*N);
  const sm = new Float32Array(N);
  // Periodic value noise. One row interpolation per cell, then a linear scan.
  for (let cell = 256, amp = 1; cell >= 2; cell >>= 1, amp *= .725) {
    const m = N / cell;
    for (let i = 0; i < m*m; i++) lattice[i] = random()*2 - 1;
    for (let x = 0; x < cell; x++) { const u = x/cell; sm[x] = u*u*(3-2*u); }
    let k = 0;
    for (let y = 0; y < N; y++) {
      const row = Math.floor(y/cell) * m, next = (row + m) % (m*m), f = sm[y % cell];
      let b = (lattice[row] + (lattice[next]-lattice[row])*f)*amp;
      for (let j = 0; j < m; j++) {
        const a = b, u = (j+1) & (m-1);
        b = (lattice[row+u] + (lattice[next+u]-lattice[row+u])*f) * amp;
        for (let i = 0; i < cell; i++) field[k++] += a+(b-a)*sm[i];
      }
    }
  }
  for (let i=0; i<field.length; i++) field[i] += .076*(2*random()-1);
  const sample = (x, y) => field[((y & mask) << 10) + (x & mask)];
  const land = new Uint8Array(N*N), cloud = new Uint8Array(N*N);
  for (let y=0, i=0; y<N; y++) for (let x=0; x<N; x++, i++) {
    const f = field[i], t = sample(x*3+331,y*3), detail = sample(y*9,x*9);
    const h = sample(x+33*t+3*detail, y+46*sample(x*2,98-y*2)) + .12*t + .04*detail;
    land[i] = Math.max(0, Math.min(255, 90+87*h));
    // Two storm systems, with nested, laterally stretched turbulence.
    const dx = x-(x<491?306:692), dy = y-(x<491?789:686);
    const r = (dx*dx+dy*dy)/26800;
    const a = r<1 ? (1-r)*(1-r)*(x<491?-2.7:4.05) : 0;
    const ca=a ? Math.cos(a)-1 : 0, sa=a ? Math.sin(a) : 0;
    const u = x+t*a*2.4+dx*ca-dy*sa;
    const v = y+f*a*2.1+dx*sa+dy*ca;
    const v1 = sample(2*u+50,2*v), v2 = sample(2*v, 2*u-75);
    const w = u+32*v1+11*t+2*detail, z = v+45*v2+8*sample(5*u,7*v)+2*detail;
    const p = sample(w+144,1.38*z+w*.27) + .34*sample(2*w+340,z*3) + .17*sample(w*5,z*8);
    const wisps = .19*Math.abs(sample(3*z,4*w)) + .09*detail;
    cloud[i] = 250*clamp((p+.19+wisps)*.94) * (.78+.22*clamp(.5+f));
  }
  return {land,cloud};
}

function mapTexture(size) {
  const tex = new T.DataTexture(new Uint8Array(4*size*size),size,size);
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const palettes = [
  [[4,22,57],[11,101,164],[44,74,87],[168,181,188],[231,244,255],0x2295ff,0xb5fcff],
  [[33,9,19],[155,44,23],[114,49,31],[249,146,74],[255,205,144],0xf03920,0xffc76b],
  [[1,29,44],[9,118,128],[11,83,83],[120,184,137],[197,249,245],0x00a3ab,0xa9fff9],
  [[16,12,42],[67,44,142],[71,48,116],[186,154,212],[251,220,255],0x773df7,0xffb2ff],
  [[7,25,48],[47,118,137],[129,155,168],[246,250,255],[228,241,255],0x548beb,0xe9ffff]
];
function paint(texture, fields, palette, sector) {
  const pixels = texture.image.data;
  const {land,cloud} = fields;
  const density = [1,.34,.66,.56,.92][sector%5];
  for (let i = 0; i < land.length; i++) {
    const h = land[i], water = h < 131, a = water?0:2;
    const blend = water ? (h*h)/17161 : (h-131)/124;
    const cover = density * (cloud[i]/255);
    const light = 1-.28*density*cloud[(i+3*N+1)&(N*N-1)]/255;
    for (let c=0; c<3; c++) {
      const ground = palette[a][c] + (palette[a+1][c]-palette[a][c])*blend;
      pixels[4*i+c] = ground*light*(1-cover) + palette[4][c]*cover;
    }
    pixels[4*i+3]=255;
  }
  texture.needsUpdate=true;
}

function surface(texture, r, sunAngle, moon=false) {
  // Only build the visible spherical cap, plus a narrow safety margin.
  const geom = new T.SphereGeometry(1,moon ? 72 : 176,moon ? 22 : 40,0,tau,0,Math.acos(r)+.015);
  geom.rotateX(Math.PI/2);
  const positions = geom.attributes.position, colors = [];
  const scale = .494/Math.sqrt(1-r*r);
  const light = new T.Vector3(Math.cos(sunAngle),Math.sin(sunAngle),moon?-.39:-.2).normalize();
  const p = new T.Vector3();
  for (let i=0;i<positions.count;i++) {
    p.fromBufferAttribute(positions,i);
    geom.attributes.uv.setXY(i, .5+p.x*scale,.5+p.y*scale);
    const day = clamp((p.dot(light)+.052)*1.65);
    const factor = .005 + Math.pow(day,.85);
    colors.push(factor, factor + .009, factor + .022);
  }
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh = new T.Mesh(geom,new T.MeshBasicMaterial({map:texture,vertexColors:true, toneMapped:false, fog:false}));
  mesh.scale.setScalar(D*r);
  return mesh;
}

function atmosphere(phi) {
  // Render the limb as a set of concentric strips at the projected tangent.
  const z = D*radius+4, R = (D-z)*radius/limb;
  const stops = [[.48,0,0],[.7,.045,0],[.84,.13,0],[.93,.32,0],[.978,.57,.08],
    [.992,.7,.4],[.998,.9,.9],[1,1,1],[1.002,.8,.55],[1.007,.48,.11],
    [1.016,.28,.01],[1.035,.14,0],[1.07,.047,0],[1.14,.008,0],[1.21,0,0]];
  const pos=[], indices=[], seg=192;
  for (let k=0;k<stops.length;k++) {
    for (let j=0;j<seg;j++) {
      const t = j*tau/seg, r = stops[k][0]*R;
      pos.push(r*Math.cos(t),r*Math.sin(t),z);
      if (k) {
        const h = k*seg+j, l = k*seg+(j+1)%seg;
        indices.push(h-seg,h,l,h-seg,l,l-seg);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setIndex(indices);
  const colors = new T.BufferAttribute(new Float32Array(pos.length),3);
  geometry.setAttribute('color',colors);
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({transparent:true,vertexColors:true,
    blending:T.AdditiveBlending, depthWrite:false, fog:false, toneMapped:false}));
  mesh.renderOrder=-8;
  function tint(palette) {
    const blue = new T.Color(palette[5]), white = new T.Color(palette[6]);
    for (let k=0;k<stops.length;k++) {
      for(let j=0;j<seg;j++) {
        const d = Math.cos(j*tau/seg-phi), light = .028+.972*clamp(d*1.7-.31);
        const b = stops[k][1]*light, w = stops[k][2]*light;
        colors.setXYZ(k*seg+j,blue.r*b + white.r*w,blue.g*b + white.g*w,blue.b*b + white.b*w);
      }
    }
    colors.needsUpdate=true;
  }
  return {mesh,tint};
}

function starLight(phi) {
  const res = 384, map = mapTexture(res), data = map.image.data;
  const random = rand(34342), spikes = Array.from({length:192},()=>random()**3);
  for (let y=0,i=0;y<res;y++) for (let x=0;x<res;x++,i+=4) {
    const u=(x+.5)*2/res-1,v=(y+.5)*2/res-1;
    const r = Math.hypot(u,v);
    if (r>1) { data[i+3]=255; continue; }
    const spoke = 96*(1+Math.atan2(v,u)/Math.PI), s = Math.floor(spoke);
    const burst = (spikes[s%192]*(1-(spoke-s))+spikes[(s+1)%192]*(spoke-s));
    const streak = Math.exp(-Math.abs(v+.039*u)*215)*(1-r)**2;
    const halo = Math.exp(-5*r)*(1-r)*(.65+.35*burst);
    const disk = clamp((.054-r)*440);
    const glow = disk+1.55*streak+1.17*Math.exp(-24*r);
    const a = Math.max(0,halo);
    data[i] = 255*clamp(glow+2.12*a);
    data[i+1] = 255*clamp(glow+1.03*a);
    data[i+2] = 255*clamp(glow+.38*a);
    data[i+3]=255;
  }
  map.needsUpdate=true;
  const sun = new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false}));
  const z = D*radius+6, r = (D-z)*radius/limb;
  sun.position.set(r*1.011*Math.cos(phi),r*1.011*Math.sin(phi),z);
  sun.rotation.z=.37;
  sun.scale.setScalar(726);
  sun.renderOrder=-7;
  return sun;
}

function starfield() {
  const positions=[], colors=[], center = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3();
  const random = rand(4124627);
  for(let i=0;i<5200;i++) {
    const y=random()*2-1, cos = Math.sqrt(1-y*y), angle=random()*tau;
    center.set(cos*Math.sin(angle),y,cos*Math.cos(angle)).multiplyScalar(3550);
    right.set(Math.cos(angle),0,-Math.sin(angle));
    up.crossVectors(center,right).normalize();
    const size = 1.6+3.1*random()**5, brightness = .23+.72*random()**3, warmth = random();
    for(let j=0;j<3;j++) {
      const r=Math.cos(j*tau/3)*size, u=Math.sin(j*tau/3)*size;
      positions.push(center.x+r*right.x+u*up.x,center.y+u*up.y,center.z+r*right.z+u*up.z);
      colors.push(brightness*(.53+warmth*.47),brightness*.85,brightness*(1.21-warmth*.4));
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return new T.Mesh(geo,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true,toneMapped:false,fog:false}));
}

export function createUniverse() {
  const root = new T.Group(), sky = new T.Group(), earth = new T.Group(), satellite = new T.Group();
  root.add(sky,earth,satellite);
  const skyMat = new T.MeshBasicMaterial({side:T.BackSide,toneMapped:false,fog:false});
  if (typeof document !== 'undefined') {
    const texture = new T.TextureLoader().load(new URL('./stars.webp',import.meta.url).href);
    texture.colorSpace=T.SRGBColorSpace;
    skyMat.map=texture;
  } else skyMat.color.set(0x010617);
  sky.add(new T.Mesh(new T.SphereGeometry(3690,64,40),skyMat),starfield());
  const phi=1.24, fields = weather(), map=mapTexture(N), haze=atmosphere(phi);
  const planet = surface(map,radius,phi), sun = starLight(phi);
  earth.add(planet,haze.mesh,sun);
  const moonMap=mapTexture(256), bytes=moonMap.image.data;
  for(let i=0; i<65536; i++) {
    const idx=((i&255)<<2)+((i>>8)<<12), m=fields.land[idx]*.49 + fields.cloud[idx]*.21+93;
    bytes[4*i]=m*.82; bytes[4*i+1]=m*.89; bytes[4*i+2]=m; bytes[4*i+3]=255;
  }
  moonMap.needsUpdate=true;
  const moon=surface(moonMap,.073,2.58,true);
  satellite.add(moon);
  let last = -1;
  const origin=new T.Vector3();
  function sectorChange(s) {
    const palette = palettes[s%5];
    paint(map,fields,palette,s);
    haze.tint(palette);
    sky.rotation.set(.15*Math.sin(s),Math.PI/2+s*1.79,.16*Math.cos(s));
    root.position.set(0,0,0);
    earth.position.set(-.64+.13*Math.sin(2*s),-.74+.073*Math.sin(s*3),-1).setLength(D);
    earth.lookAt(origin);
    earth.rotateZ(.23*Math.sin(1.45*s));
    satellite.position.set(.51+.20*Math.sin(s),.22+.15*Math.sin(4*s),-1).setLength(D);
    satellite.lookAt(origin);
    moon.rotation.z=s*.56;
    moon.material.color.set(s%2===1?0xffb787:0xbad5ff);
    last=s;
  }
  sectorChange(0);
  root.userData.update=(time, cameraPosition, sector=1)=>{
    const s = Math.max(0,Math.floor(sector)-1);
    if (last!==s) sectorChange(s);
    root.position.copy(cameraPosition);
    sun.material.opacity=.94+.026*Math.sin(time*2.2);
    // Drift the weather under the fixed sunlight without touching the vertex data.
    map.center.set(.5,.5);
    map.rotation = .31*s+.00093*time;
  };
  return root;
}
