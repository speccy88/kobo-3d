import {Vector3} from 'three';
const V=new Vector3(),pad=(n,d=2)=>String(n).padStart(d,'0');
const white='#f7fbff',ice='#62e5ff',orange='#ff743b',red='#ff5341',pale='#b2ccde',ink='rgba(3,13,27,.76)',tau=Math.PI*2;
export function makeHUD(touch){
  const canvas=document.getElementById('hud'),ctx=canvas.getContext('2d');
  const pause=document.getElementById('pause'),pulse=document.getElementById('pulse'),cool=pulse.querySelector('span');
  const boost=document.getElementById('boost');
  let w=0,h=0,top=0,left=0,right=0,tiny=false,portrait=false,vignette,feedback;
  function resize(width,height){
    w=width;h=height;
    const d=Math.min(devicePixelRatio||1,2);
    canvas.width=w*d;canvas.height=h*d;
    ctx.setTransform(d,0,0,d,0,0);
    const s=getComputedStyle(pause);
    top=parseFloat(s.top)||14;left=parseFloat(s.right)||15;right=w-left-56;
    portrait=h>w;tiny=h<560||w<730;
    vignette=ctx.createLinearGradient(0,0,0,tiny?95:145);
    vignette.addColorStop(0,'#000918eb');vignette.addColorStop(1,'#020e1a00');
    feedback=ctx.createRadialGradient(w/2,h/2,h*.2,w/2,h/2,Math.max(w,h)*.57);
    feedback.addColorStop(0,'#ff300000');feedback.addColorStop(1,'#ff2600cd');
  }
  function text(str,x,y,size,col=white,align='left',font='Raj'){
    ctx.font='700 '+size+'px '+font+', sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=col;ctx.fillText(str,x,y)
  }
  function line(x1,y1,x2,y2,color,width=1){
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function arc(x,y,r,c,a=0,b=tau,width=1){
    ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke()
  }
  function rect(x,y,width,height,c){ctx.fillStyle=c;ctx.fillRect(x,y,width,height)}
  function poly(coords,fill){
    ctx.beginPath();for(let i=0;i<coords.length;i+=2)ctx.lineTo(coords[i],coords[i+1]);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill()
  }
  function strip(x,y,len,ht,frac,c){
    const slant=ht*.31;
    poly([x+slant,y,x+len+slant,y,x+len,y+ht,x,y+ht],ink);
    if(frac>0)poly([x+slant+2,y+2,x+len*frac+slant,y+2,x+len*frac,y+ht-2,x+2,y+ht-2],c);
    for(let i=1;i<10;i++){const u=x+len*i/10;line(u+slant,y+1,u,y+ht-1,'#020a1494',1)}
  }
  function instrument(x,y,kind,v,l,c){
    if(kind===0){
      poly([x,y-5,x+7,y-7,x+14,y-5,x+13,y+2,x+7,y+7,x+1,y+2],c);
      poly([x+2,y-3,x+7,y-5,x+12,y-3,x+11,y+1,x+7,y+4,x+3,y+1],ink)
    }else poly([x+7,y-7,x+14,y+6,x+7,y+3,x,y+6],c);
    strip(x+20,y-6,l,12,v/100,c);
    text(Math.ceil(v),x+l+28,y+1,tiny?14:17,white);
  }
  function radar(g){
    const r=tiny?30:52,x=left+r+4,y=touch?top+60+r:h-r-29;
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fillStyle=ink;ctx.fill();
    arc(0,0,r,'#97dbff77');arc(0,0,r*.56,'#9edfff44');
    line(-r,0,r,0,'#9edfff35');line(0,-r,0,r,'#9edfff35');
    poly([0,0,.67*r,-r*.73,-.67*r,-r*.73],'#7fdcff17');
    for(const t of [...g.cores,...g.station.nodes,...g.drones]){
      if(t.dead)continue;
      V.subVectors(t.p,g.p);
      const dx=V.dot(g.right),dz=-V.dot(g.front);
      const f=(r-5)/Math.max(150,Math.hypot(dx,dz));
      if(t.type==='core')arc(dx*f,dz*f,4,orange,0,tau,2);
      else rect(dx*f-1.5,dz*f-1.5,3,3,t.type==='drone'?red:'#ffa664')
    }
    poly([0,-6,4,4,0,2,-4,4],ice);ctx.restore()
  }
  function project(p,cam){V.copy(p).project(cam);return [w*(V.x+1)*.5,h*(1-V.y)*.5,V.z<1&&V.z>0]}
  function marks(g,cam,a){
    const scale=h*.5/Math.tan(cam.fov*Math.PI/360);
    const targets=g.threats;
    for(const o of targets){
      if(o.dead)continue;
      const locked=o===g.lock;
      const [x,y,visible]=project(o.p,cam);
      const core=o.type==='core',enemy=o.type==='drone';
      const d=cam.position.distanceTo(o.p),r=Math.max(10,o.r*scale/d+6);
      if(!visible||x<0||x>w||y<top+40||y>h-16){
        if((o===g.focus&&!g.lock)||(!g.focus&&core)){
          const off=V.subVectors(o.p,g.p);
          const ax=off.dot(g.right),ay=-off.dot(g.up),angle=Math.atan2(ay,ax);
          ctx.save();ctx.translate(w/2+Math.cos(angle)*w*.355,h/2+Math.sin(angle)*h*.30);ctx.rotate(angle);
          poly([11,0,-5,-8,-2,0,-5,8],orange);ctx.restore()
        }
        continue;
      }
      if(core&&!o.open){
        if(!tiny&&d>50)text('SHIELDED',x,y+r+9,13,'#ffaf81','center');
        continue;
      }
      const col=locked?ice:enemy?'#ff765c':'#ff9c58';
      if(!locked&&enemy){poly([x-5,y-r-3,x,y-r+2,x+5,y-r-3],red);continue}
      ctx.save();ctx.translate(x,y);
      if(!locked)ctx.globalAlpha=.84;
      const s=locked?2:1.35;
      for(let i=0;i<4;i++){
        const l=Math.min(11,r*.54);
        ctx.beginPath();ctx.moveTo(-r,-r+l);ctx.lineTo(-r,-r);ctx.lineTo(-r+l,-r);
        ctx.strokeStyle=col;ctx.lineWidth=s;ctx.stroke();ctx.rotate(Math.PI/2)
      }
      if(locked||o.hp<o.max){
        rect(-r,-r-8,r*2,4,ink);rect(-r,-r-8,r*2*(o.hp/o.max),3,col)
      }
      if(locked&&!tiny)text(Math.round(g.p.distanceTo(o.p))+' m',0,r+13,14,white,'center');
      ctx.restore()
    }
    if(g.end)return;
    const [x,y]=a.mouse?[a.mx,a.my]:project(V.copy(g.front).multiplyScalar(120).add(g.p),cam);
    const color=g.t-g.lastHit<.1?'#ffdb81':white;
    const radius=tiny?11:15;
    for(let i=0;i<4;i++){
      const t=i*Math.PI*.5;
      arc(x,y,radius,color,t+.27,t+1.30,1.6);
      line(x+Math.cos(t)*(radius-3),y+Math.sin(t)*(radius-3),x+Math.cos(t)*(radius+4),y+Math.sin(t)*(radius+4),color,1.5)
    }
    rect(x-1.5,y-1.5,3,3,color)
  }
  function draw(g,cam,a){
    ctx.clearRect(0,0,w,h);
    rect(0,0,w,tiny?95:145,vignette);
    if(g.t-g.hitTime<.55){
      ctx.globalAlpha=.78*(1-(g.t-g.hitTime)/.55);
      rect(0,0,w,h,feedback);ctx.globalAlpha=1
    }
    ctx.shadowColor='#020710';ctx.shadowBlur=4;
    marks(g,cam,a);
    for(const tag of g.scored){
      const [x,y,vis]=project(tag.p,cam);
      if(vis){ctx.globalAlpha=Math.min(1,(1.15-g.t+tag.t)*2);text('+'+tag.value,x,y-34*(g.t-tag.t)-18,20,'#ffda96','center');ctx.globalAlpha=1}
    }
    const len=portrait?Math.min(105,w*.21):tiny?96:Math.min(182,w*.17);
    instrument(left+2,top+10,0,g.shield,len,ice);
    instrument(left+2,top+31,1,g.hp,len,g.hp<30?red:'#ff824a');
    text('SCORE',right,top+8,tiny?13:15,pale,'right');
    text(pad(g.score,6),right,top+29,tiny?16:21,white,'right','Orbit');
    const base=top+(portrait?66:10);
    const c=g.station,nodes=c.nodes.filter(n=>!n.dead).length;
    text('SECTOR '+pad(g.level)+(g.total>1?'   /   '+(g.active+1)+' OF '+g.total:''),w/2,base,tiny?13:16,white,'center','Orbit');
    text(c.dead?'FORTRESS CLEARED':c.open?'DESTROY THE CORE':'DESTROY NODES   '+(c.nodes.length-nodes)+' / '+c.nodes.length,w/2,base+22,tiny?14:17,c.open?ice:'#ff9b5d','center');
    if(g.t<4.6&&!g.end&&g.level===1&&!a.fire){
      text(touch?'Drag to steer. Hold the orange target to fire.':'Steer with the mouse or WASD. Hold click or Space to fire.',w/2,h*(touch?.64:.915),tiny?14:18,white,'center')
    }
    if(g.toastUntil>g.t){
      const msg=g.toast.toUpperCase(),y=base+(tiny?51:69);
      ctx.globalAlpha=Math.min(1,(g.toastUntil-g.t)*3);
      text(msg,w/2,y,tiny?16:22,'#ffe9cb','center');ctx.globalAlpha=1
    }
    ctx.shadowBlur=0;
    radar(g);
    if(touch){
      const t=g.pulse>0?String(Math.ceil(g.pulse)):'';
      if(cool.textContent!==t){pulse.classList.toggle('cooling',!!t);cool.textContent=t}
      boost.style.opacity=g.exhausted?'.42':'1';
      if(g.energy<.995)strip(w/2-42,h*.905,84,9,g.energy,ice)
    }else{
      const x=w-left-158,y=h-64;
      rect(x-12,y-16,181,60,ink);
      text('SHIFT   BOOST',x,y,15,white);strip(x+95,y-6,60,12,g.energy,ice);
      text('Q   PULSE',x,y+27,15,white);
      text(g.pulse>0?g.pulse.toFixed(1)+' s':'READY',x+154,y+27,15,g.pulse>0?pale:ice,'right')
    }
  }
  return {resize,draw}
}
