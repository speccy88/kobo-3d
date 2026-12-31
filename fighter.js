// Local coordinates in metres. Bow is -Z. The meshes share flat-shaded,
// vertex-coloured batches so panel count does not increase GPU submissions.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const pearl = 0xf5f6fa, alloy = 0xabbccd, steel = 0x607486, iron = 0x364557;
const carbon = 0x152031, seam = 0x090f1b, ember = 0xff4815, gold = 0xff9e33;

function hull(name) {
  const group = new T.Group();
  group.name = name;
  const batches = [[], [], []];
  const enamel = new T.MeshStandardMaterial({vertexColors:true, metalness:.34, roughness:.46});
  const light = new T.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  const glass = new T.MeshStandardMaterial({vertexColors:true, metalness:.55, roughness:.13});
  const colours = new Map();
  function add(points, paint, mat) {
    if (!colours.has(paint)) colours.set(paint, new T.Color(paint).toArray());
    const geometry = new T.BufferGeometry();
    const p = [], c = [], rgb = colours.get(paint);
    for (const f of points) {
      for (let i=1; i<f.length-1; i++) {
        p.push(...f[0],...f[i],...f[i+1]);
        c.push(...rgb,...rgb,...rgb);
      }
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(p,3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(c,3));
    batches[mat].push(geometry);
  }
  // Shell sections [z, x, y, half width, half height], from bow to stern.
  function shell(sections, colour, n=8, mat=0, cap=true) {
    const rings = sections.map(([z,x,y,w,h=w])=>Array.from({length:n},(_,i)=>{
      const a = tau*(i+.5)/n;
      return [x+w*Math.cos(a),y+h*Math.sin(a),z];
    }));
    const faces = [];
    if (cap) faces.push(rings[0].slice().reverse(), rings.at(-1));
    for (let r=1; r<rings.length; r++) {
      const a=rings[r-1], b=rings[r];
      for (let i=0; i<n; i++) {
        const j=(i+1)%n;
        faces.push([a[i],a[j],b[j],b[i]]);
      }
    }
    add(faces,colour,mat);
  }
  // Convex armour plate with its finished face pointing away from the hull.
  function plate(verts,depth,colour,mat=0) {
    const dir = new T.Vector3(...depth), [a,b,c] = verts.map(p=>new T.Vector3(...p));
    if (b.sub(a).cross(c.sub(a)).dot(dir)<0) verts.reverse();
    const back = verts.map(v=>v.map((x,i)=>x-depth[i]));
    const faces = [verts, back.slice().reverse()];
    for(let i=0;i<verts.length;i++) {
      const j=(i+1)%verts.length;
      faces.push([verts[i],back[i],back[j],verts[j]]);
    }
    add(faces,colour,mat);
  }
  function panel(coords,topY,colour,d=.04,mat=0) {
    plate(coords.map(([x,z])=>[x,topY(x,z),z]),[0,d,0],colour,mat);
  }
  function block(x,y,z,w,h,l,colour,mat=0) {
    panel([[x-w/2,z-l/2],[x-w/2,z+l/2],[x+w/2,z+l/2],[x+w/2,z-l/2]],()=>y+h/2,colour,h,mat);
  }
  function finish(){
    const materials=[enamel,light,glass];
    for (let i=0; i<batches.length; i++) {
      if (!batches[i].length) continue;
      const merged=mergeGeometries(batches[i],false);
      merged.computeVertexNormals();
      const model=new T.Mesh(merged,materials[i]);
      model.name = ['Plating','Navigation lights','Canopy'][i];
      group.add(model);
      batches[i].forEach(g=>g.dispose());
    }
    return group;
  }
  return {shell,block,panel,plate,finish};
}

function exhaust(ship) {
  // Blue-white cores with nested falloff cones. Vertex colours dim towards the tip.
  const v=[],col=[];
  for (const side of [-1,1]) {
    for (const [radius,length,intensity] of [[.335,2.74,.76],[.225,2.24,.97],[.123,3.84,.65]]) {
      const stations=[[0,1,0xa5ffff],[.21,.87,0x2dbbff],[.59,.44,0x055fb9],[1,.009,0x000000]];
      const ring=(s,i)=>{
        const [t,r,c] = stations[s];
        const a=i*tau/12;
        v.push(side*.98+radius*r*Math.cos(a),radius*r*Math.sin(a),t*length);
        col.push(...new T.Color(c).multiplyScalar(intensity).toArray());
      };
      for (let s=0;s<stations.length-1;s++) for(let i=0;i<12;i++){
        ring(s,i); ring(s,i+1); ring(s+1,i+1);
        ring(s,i); ring(s+1,i+1); ring(s+1,i);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(v,3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col,3));
  const plume=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true, blending:T.AdditiveBlending,
    transparent:true,depthWrite:false,toneMapped:false}));
  plume.position.z=2.285;
  plume.name='Exhaust';
  ship.add(plume);
  const size=64, pixels=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const x=(i%size+.5)/32-1, y=(Math.floor(i/size)+.5)/32-1, d=x*x+y*y;
    const a=.8*Math.exp(-9*d)+.46*Math.exp(-5*x*x-380*y*y)+.52*Math.exp(-28*d);
    pixels.set([36,133,255,Math.min(255,a*255)],4*i);
  }
  const map=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearFilter;
  map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  const flareMaterial=new T.SpriteMaterial({map,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,toneMapped:false});
  const flares=[-1,1].map(side=>{
    const flare=new T.Sprite(flareMaterial);
    flare.name='Ion flare';
    flare.position.set(.98*side,0,2.44);
    ship.add(flare);
    return flare;
  });
  ship.userData.animate=(time,boost=0)=>{
    const ripple=.06*Math.sin(time*51)+.048*Math.sin(time*73);
    const size=2.42+.82*boost+ripple;
    for (const flare of flares) flare.scale.set(size*1.3,size,1);
    plume.scale.z=.88+.43*boost+ripple;
    flareMaterial.opacity=.87+.12*boost+ripple*.5;
  };
  ship.userData.animate(0);
}

export function createFighter(){
  const {shell,block,panel,plate,finish}=hull('Interceptor');
  // Tapered forward hull, belly, instrument cowling and smoked canopy.
  shell([[-3.18,0,-.08,.07,.065],[-2.15,0,-.04,.425,.25],[-.8,0,0,.73,.42],
         [.36,0,0,.8,.47],[1.43,0,-.045,.61,.42],[2.04,0,-.05,.45,.275]],carbon);
  shell([[-3.13,0,-.04,.095,.08],[-1.68,0,.065,.49,.3],[-.4,0,.13,.655,.34],
         [.63,0,.1,.65,.39],[1.68,0,.08,.36,.27]],pearl);
  shell([[-2.02,0,.205,.14,.07],[-1.18,0,.33,.43,.36],[-.58,0,.355,.46,.425],
         [.04,0,.32,.435,.31],[.42,0,.32,.34,.16]],seam,10);
  shell([[-1.94,0,.234,.125,.08],[-1.17,0,.352,.396,.365],[-.57,0,.379,.426,.42],
         [.008,0,.375,.386,.3]],0x0b3b51,10,2);
  shell([[-1.27,0,.356,.404,.362],[-1.23,0,.36,.419,.38]],steel,10);
  shell([[-.052,0,.36,.445,.33],[.06,0,.346,.431,.32],[.51,0,.283,.515,.289],
         [.84,0,.286,.401,.25]],alloy);
  // Heat sink between the two engines.
  shell([[.7,0,.283,.37,.256],[1.67,0,.123,.342,.238],[2.21,0,.013,.32,.234]],iron);
  for(let i=0;i<7;i++)block(0,.523-i*.048,.884+i*.158,.478-i*.012,.047,.084,seam);
  block(0,0,2.21,.415,.27,.045,seam);
  for(let i=-1;i<=1;i++)block(0,i*.075,2.239,.334,.022,.024,i===0?0x34fafa:steel,i===0?1:0);

  for(const s of [-1,1]){
    const x=.98*s;
    // Layered, split trailing edge and dark, recessed control surfaces.
    const wing=(points,y,colour,depth=.027,mat=0)=>panel(points.map(([x,z])=>[s*x,z]),
      x=>y-.154*(Math.abs(x)-1),colour,depth,mat);
    wing([[.45,-2.04],[1.14,-1.47],[2.986,1.03],[2.97,1.95],[2.51,1.976],[.49,1.26]],.08,carbon,.245);
    wing([[1.05,-1.526],[2.96,1.045],[2.95,1.22],[1.084,-1.055]],.106,alloy,.104);
    wing([[1.165,-1.268],[2.944,1.091],[2.9,1.244],[2.09,.802],[1.18,-.346]],.131,pearl);
    wing([[1.117,-.361],[2.1,.858],[2.873,1.299],[2.828,1.805],[1.139,1.185]],.123,pearl);
    wing([[1.18,1.212],[2.818,1.834],[2.65,1.953],[1.112,1.478]],.112,steel);
    wing([[2.021,-.121],[2.176,.078],[2.299,1.634],[2.144,1.573]],.147,ember);
    wing([[2.254,.184],[2.409,.399],[2.532,1.719],[2.377,1.663]],.148,ember);
    wing([[1.971,-.029],[1.978,-.029],[2.097,1.536],[2.09,1.536]],.15,steel);
    wing([[1.575,.163],[2.894,1.177],[2.894,1.194],[1.575,.175]],.154,steel);
    wing([[1.55,1.041],[2.63,1.56],[2.63,1.574],[1.55,1.055]],.155,steel);
    wing([[1.45,.19],[1.837,.646],[1.837,1.222],[1.46,1.085]],.155,iron);
    for(let i=0;i<4;i++)wing([[1.53,.432+i*.13],[1.78,.72+i*.13],[1.78,.795+i*.13],[1.53,.507+i*.13]],.17,seam);
    for(let i=0;i<5;i++)block(s*(1.603+i*.214),-.106-i*.032,1.63+i*.07,.13,.131,.054,alloy);
    for(let i=0;i<4;i++)block(s*1.658,-.033-i*.038,1.69,.151,.016,.057,gold,1);
    block(s*2.551,-.285,1.972,.172,.026,.039,0xff3518,1);
    // Wingtip fairing and rail.
    shell([[-.335,2.687*s,-.18,.034],[-.081,2.687*s,-.18,.06],
           [.717,2.687*s,-.18,.06],[1.105,2.69*s,-.18,.132],[1.981,2.692*s,-.18,.116]],iron);
    shell([[.449,2.69*s,-.183,.086],[.86,2.69*s,-.181,.11],[1.676,2.69*s,-.18,.138]],pearl);
    shell([[1.798,2.69*s,-.18,.141],[1.874,2.69*s,-.18,.141]],ember);
    shell([[1.974,2.69*s,-.18,.082],[1.995,2.69*s,-.18,.069]],0x80faff,8,1);
    block(2.943*s,-.259,1.688,.083,.086,.39,s<0?0xff1f13:0x19ffb4,1);

    // Nacelle armour over a graphite sleeve, fuel feed and dorsal vents.
    shell([[-1.721,x,-.056,.198,.229],[-.926,x,0,.466,.453],[.518,x,0,.573,.561],
           [1.625,x,0,.603,.59],[2.031,x,0,.551,.53]],carbon,12);
    shell([[-1.51,x,.027,.299,.221],[-.811,x,.027,.474,.43],[.202,x,.052,.552,.516]],alloy,12);
    shell([[-1.311,x,.039,.384,.306],[-.642,x,.041,.516,.463],[-.153,x,.039,.548,.511]],pearl,12);
    shell([[-.118,x,.024,.554,.537],[.17,x,.031,.582,.543]],ember,12);
    shell([[.215,x,.025,.583,.552],[1.352,x,.03,.617,.573],[1.514,x,.013,.591,.571]],pearl,12);
    shell([[1.545,x,.003,.603,.59],[1.641,x,0,.628,.592]],steel,12);
    shell([[1.668,x,0,.627,.598],[1.824,x,0,.592,.573]],ember,12);
    block(x,.551,.919,.34,.089,.929,carbon);
    for(let i=-1;i<=1;i++){
      block(x+i*.103,.594,.902,.075,.044,.796,iron);
      block(x+i*.103,.619,.975,.032,.019,.537,0xff8a20,1);
    }
    block(x,.587,.324,.262,.029,.05,gold,1);
    for(const edge of [-1,1])block(x+.263*edge,.534,.792,.043,.052,1.015,alloy);
    // Ribbed expansion bells, segmented luminous annulus and hot centre.
    shell([[1.827,x,0,.565],[2.041,x,0,.512],[2.225,x,0,.556]],seam,16);
    for(let i=0;i<4;i++)shell([[1.869+i*.091,x,0,.573-i*.006],[1.905+i*.091,x,0,.574-i*.006]],i%2?steel:iron,16);
    shell([[2.195,x,0,.558],[2.277,x,0,.547]],alloy,16);
    shell([[2.263,x,0,.497],[2.306,x,0,.498]],seam,16);
    shell([[2.302,x,0,.437],[2.31,x,0,.436]],0x0d64fa,16,1);
    shell([[2.31,x,0,.36],[2.317,x,0,.351]],0x3bdfff,16,1);
    shell([[2.317,x,0,.291],[2.324,x,0,.28]],0xe9feff,16,1);
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      const tip=(r,t)=>[x+r*Math.cos(t),r*Math.sin(t),2.331];
      plate([tip(.382,a-.024),tip(.496,a-.048),tip(.496,a+.048),tip(.382,a+.024)],
        [0,0,.044],steel);
    }
    // Outward canted rudders and shorter lower stabilizers.
    const rudder=(coords,offset,col,thick=.04,mat=0)=>plate(coords.map(([y,z])=>
      [s*(1.187+.538*y+offset),y,z]),[s*thick,0,0],col,mat);
    rudder([[.03,.056],[1.25,1.746],[1.25,2.156],[.13,1.649]],0,carbon,.144);
    rudder([[.274,.473],[1.211,1.792],[1.211,2.052],[.311,1.544]],.02,pearl);
    rudder([[.901,1.347],[1.099,1.625],[1.099,2.073],[.901,1.982]],.04,ember);
    rudder([[.39,.625],[.525,.821],[.525,1.57],[.39,1.529]],.042,steel);
    rudder([[.308,.532],[1.162,1.765],[1.162,2.03],[.339,1.604]],-.15,pearl,-.042);
    rudder([[.323,1.096],[.568,1.343],[.568,1.698],[.323,1.57]],-.164,iron,-.024);
    rudder([[.303,1.512],[1.178,1.973],[1.178,2.018],[.303,1.561]],-.167,steel,-.024);
    block(s*1.791,1.225,2.125,.104,.052,.057,0xff3810,1);
    const stab=(coords,offset,col,thick=.045)=>plate(coords.map(([y,z])=>
      [s*(1.361-.804*y+offset),y,z]),[s*thick,0,0],col);
    stab([[-.064,.648],[-.696,1.903],[-.726,2.267],[-.084,1.863]],0,carbon,.11);
    stab([[-.169,.98],[-.672,1.97],[-.698,2.208],[-.173,1.805]],.021,alloy);
    stab([[-.489,1.583],[-.598,1.79],[-.598,2.185],[-.489,2.115]],.047,ember);
  }
  const ship=finish();
  exhaust(ship);
  return ship;
}

export function createDrone(kind=0) {
  const {shell,plate,panel,block,finish}=hull(kind?'Guard drone':'Scout drone');
  const hullPaint=kind?0x713127:0x394254;
  const glow=kind?0xff8a12:0xff2314;
  shell([[-1.126,0,.01,.338,.331],[-.392,0,.045,.738,.633],[.377,0,.073,.597,.538],
         [.995,0,.132,.338,.311]],hullPaint,6);
  shell([[-1.229,0,.009,.244],[-1.116,0,.009,.367]],seam);
  shell([[-1.255,0,.009,.197],[-1.225,0,.009,.226]],glow,8,1);
  shell([[-1.263,0,.009,.116],[-1.253,0,.009,.148]],0xffed94,8,1);
  shell([[.972,0,.132,.318],[1.065,0,.132,.242]],glow,8,1);
  for(const s of [-1,1]){
    const p=(coords,y,c,m=0)=>panel(coords.map(([x,z])=>[x*s,z]),()=>y,c,.108,m);
    p([[.345,-.609],[1.23,-.421],[1.387,.283],[.393,.658]],.058,carbon);
    p([[.421,-.505],[1.261,-.383],[1.218,-.138],[.426,.215]],.125,hullPaint);
    block(s*.818,-.011,-.508,.689,.088,.124,glow,1);
    shell([[-1.262,s*1.278,0,.061],[-.336,s*1.223,0,.298],[.429,s*1.208,0,.212]],iron,6);
    shell([[-.961,s*1.268,0,.151],[-.794,s*1.255,0,.184]],glow,6,1);
    for (const d of kind?[-1,1]:[1]) {
      const vane=(coords,j,c,m=0)=>plate(coords.map(([x,z])=>
        [s*x,d*(x-1.14)*1.113+d*j,z]),[0,d*.134,0],c,m);
      vane([[1.034,-.398],[1.976,-1.264],[1.895,-.082],[1.286,.573]],0,hullPaint);
      vane([[1.142,-.408],[1.903,-1.119],[1.782,-.595],[1.246,-.107]],.034,glow,1);
      vane([[1.282,.095],[1.812,-.471],[1.756,-.094],[1.336,.38]],.038,steel);
    }
    if(!kind)plate([[s*1.14,.06,.42],[s*1.86,-.581,-.778],[s*1.76,-.48,.133]],
      [0,-.1,0],carbon);
  }
  return finish();
}
