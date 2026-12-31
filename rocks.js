import * as T from 'three';

const TAU = Math.PI * 2;
function generator(seed) {
  let s = seed | 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223 | 0;
    return (s >>> 0) / 4294967296;
  };
}

// Bake relief and ambient occlusion once. All sizes use the same pair of
// mipmapped textures, so very small rocks do not shimmer in the distance.
function surface() {
  const w = 512, h = 256, size = w*h, random = generator(341);
  const height = new Float32Array(size), dust = new Float32Array(size);
  const shade = new Uint8ClampedArray(size*4), normal = new Uint8ClampedArray(size*4);
  for (let step=32; step>=1; step/=2) {
    const width=w/step, rows=h/step, field=Float32Array.from({length:width*rows},()=>random()-.5);
    for (let y=0; y<h; y++) {
      const v=(y%step)/step, row=(y/step|0)*width, next=(row+width)%field.length;
      for (let x=0; x<w; x++) {
        const u=(x%step)/step, a=x/step|0, b=(a+1)%width;
        const n=(1-v)*((1-u)*field[row+a]+u*field[row+b])+v*((1-u)*field[next+a]+u*field[next+b]);
        const i=y*w+x;
        height[i]+=(.29+.17*step)*(n-.65*Math.abs(n));
        dust[i]+=n*(step===1?33:26);
      }
    }
  }
  for (let n=0;n<385;n++) {
    const x0=random()*w, y0=(.5+Math.asin(random()*2-1)/Math.PI)*h;
    const r=1.1+random()**3*(n<30?23:n<115?10:4.5), aspect=Math.max(.24,Math.sin(y0*Math.PI/h));
    const rx=r*1.45/aspect, ry=1.45*r;
    for (let y=Math.max(0,Math.floor(y0-ry)); y<=Math.min(h-1,y0+ry); y++) {
      for (let x=Math.floor(x0-rx);x<=x0+rx;x++) {
        const i=y*w+(x&(w-1)), dx=(x-x0)*aspect, dy=y-y0;
        const t=Math.sqrt(dx*dx+dy*dy)/r+dust[i]*.0018;
        if (t>=1.4) continue;
        const pit=Math.max(0,1-t*t), lip=Math.max(0,1-Math.abs(t-1.04)*3.4);
        height[i]+=r*(.11*lip*lip-.4*pit);
        dust[i]+=lip*23-pit*90;
      }
    }
  }
  for (let y=0;y<h;y++) {
    const up=((y+1)%h)*w, down=((y+h-1)%h)*w;
    for(let x=0;x<w;x++) {
      const i=y*w+x, j=i*4;
      const left=height[y*w+((x+w-1)%w)], right=height[y*w+((x+1)%w)];
      const dx=(left-right)*.62, dy=(height[down+x]-height[up+x])*.62;
      const f=127/Math.sqrt(dx*dx+dy*dy+1);
      normal[j]=128+f*dx; normal[j+1]=128+f*dy; normal[j+2]=128+f; normal[j+3]=255;
      const edge=4*height[i]-left-right-height[down+x]-height[up+x];
      const v=186+dust[i]+14*edge;
      shade[j]=v; shade[j+1]=v*.986; shade[j+2]=v*.972; shade[j+3]=255;
    }
  }
  function map(data,srgb) {
    const tex = new T.DataTexture(new Uint8Array(data.buffer), w,h);
    if(srgb) tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=T.RepeatWrapping;
    tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipmapLinearFilter;
    tex.generateMipmaps=tex.needsUpdate=true;
    return tex;
  }
  return new T.MeshStandardMaterial({
    map:map(shade,true), normalMap:map(normal,false), vertexColors:true,
    roughness:.9, metalness:.018
  });
}

function boulder(detail,seed) {
  const random=generator(seed), g=new T.IcosahedronGeometry(1,detail);
  const {position, normal}=g.attributes, colors=[], keys=[], smooth=new Map();
  const v=new T.Vector3(), f=new T.Vector3();
  const cuts=Array.from({length:8},()=>{
    const z=2*random()-1, a=TAU*random(), r=Math.sqrt(1-z*z);
    return [r*Math.cos(a),r*Math.sin(a),z,.69+random()*.21];
  });
  // All copies of a shared vertex get exactly the same displacement.
  const phase=random()*TAU;
  for(let i=0;i<position.count;i++) {
    v.fromBufferAttribute(position,i);
    const {x,y,z}=v;
    let radius=1+.086*Math.sin(5*x-2.5*y+phase)*Math.cos(4*z+phase)
        +.061*Math.sin(8*y-4*z-phase)*Math.cos(5*x+phase)
        +.049*Math.sin(21*x+13*y+22*z+phase);
    for(const [a,b,c,d] of cuts) {
      const dot=a*x+b*y+c*z;
      if(dot>d) radius=Math.min(radius,d/dot+.026*Math.sin(y*22+z*12+phase));
    }
    const value=Math.min(1,.82+(radius-.95)*1.3+.1*Math.sin(35*x+6*y+phase));
    colors.push(value,value,value);
    const key=[x,y,z].map(c=>Math.round(c*1e5)).join(',');
    keys.push(key);
    if(!smooth.has(key))smooth.set(key,new T.Vector3());
    v.multiplyScalar(radius);
    position.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeVertexNormals();
  for(let i=0;i<normal.count;i++) smooth.get(keys[i]).add(f.fromBufferAttribute(normal,i));
  for(let i=0;i<normal.count;i++) {
    f.fromBufferAttribute(normal,i).lerp(smooth.get(keys[i]).normalize(),.76).normalize();
    normal.setXYZ(i,f.x,f.y,f.z);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeBoundingSphere();
  return g;
}

export function createRocks() {
  const field = new T.Group(), material=surface();
  field.name='Asteroid field';
  // Three sizes, each with three silhouettes. The largest 60 may use
  // 720 triangles. Worst case for 220 asteroids is 94,400 triangles.
  const batches=Array.from({length:9},(_,k)=>{
    const mesh=new T.InstancedMesh(boulder([1,3,5][Math.floor(k/3)],1633+k*17),material,220);
    mesh.count=0;
    mesh.visible=false;
    field.add(mesh);
    return mesh;
  });
  const transform=new T.Object3D(), color=new T.Color();
  field.userData.reset=(seedNumber,positions)=>{
    const random=generator(seedNumber);
    for(const mesh of batches) mesh.count=0;
    const rocks=positions.slice(0,220).sort((a,b)=>b.r-a.r);
    rocks.forEach(({x,y,z,r},i)=>{
      const batch=r<3?0:r>=5 && i<60?6:3;
      const mesh=batches[batch+Math.floor(3*random())], index=mesh.count++;
      transform.position.set(x,y,z);
      transform.rotation.set(random()*TAU,random()*TAU,random()*TAU);
      transform.scale.set(r*(.96+random()*.1),r*(.62+random()*.38),r*(.72+random()*.26));
      transform.updateMatrix();
      mesh.setMatrixAt(index,transform.matrix);
      const value=.59+random()*.56, iron=random()-.56;
      mesh.setColorAt(index,color.setRGB(value*(1+.22*iron),value,value*(1-.2*iron)));
    });
    for (const mesh of batches) {
      mesh.visible=mesh.count>0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  };
  return field;
}
