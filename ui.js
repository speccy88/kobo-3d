import { Sound } from './audio.js';
const $ = id=>document.getElementById(id);
const panel=$('panel'), overlay=$('overlay'), home=$('home'), flight=$('flight'), choices=$('choices');
const sound=new Sound();
let prefs={music:.45,sfx:.7,difficulty:1,graphics:1,assist:true,mute:false,best:0,level:1,score:0};
try { Object.assign(prefs, JSON.parse(localStorage.getItem('kobo.sky.1'))) } catch {}
function save(){try{localStorage.setItem('kobo.sky.1',JSON.stringify(prefs))}catch{}}
function setAudio(){
  sound.setVolume(prefs.mute?0:prefs.music,prefs.mute?0:prefs.sfx);
  const b=document.querySelector('[data-do="sound"]');
  b.querySelector('use').setAttribute('href',prefs.mute?'#i-mute':'#i-sound');
  b.title=b.ariaLabel=prefs.mute?'Unmute sound':'Mute sound';
}
const pad=(n,d=2)=>String(n).padStart(d,'0');
const icon=n=>'<svg class="icon" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
function bar(action,shape,name,main=false){return '<button data-do="'+action+'" class="bar'+(main?' primary':'')+'">'+icon(shape)+name+(main?'<i class="slashes"></i>':'')+'</button>'}
const menuBtn=bar('menu','menu','Main menu'),gearBtn=bar('settings','gear','Settings'), helpBtn=bar('help','help','How to play');
let state='home', game=null, issue=null, returnTo='', resumeLevel=1, stageScore=0;
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
if(touch)document.body.classList.add('touch');
function hidePanel(){overlay.hidden=true;panel.innerHTML=''}
function title(){
  state='home';home.hidden=false;flight.hidden=true;hidePanel();game?.stop();
  $('best').textContent=pad(prefs.best,6);
  choices.innerHTML=(prefs.level>1?bar('continue','play','Continue · '+pad(prefs.level),true)+bar('new','restart','New game'):bar('start','play','Start game',true))+helpBtn+gearBtn;
  sound.mode('menu');
}
function dialog(name,heading,html,close=true,tag=''){
  state=name;overlay.hidden=false;
  panel.innerHTML=(close?'<button class="close" aria-label="Close" data-do="back">'+icon('x')+'</button>':'')+(tag?'<div class="tag">'+tag+'</div>':'')+'<h2 id="heading">'+heading+'</h2>'+html;
  panel.scrollTop=0;
}
function summary(level,points){return '<div class="summary"><span>Sector<strong>'+pad(level)+' / 12</strong></span><span>Score<strong>'+pad(points,6)+'</strong></span></div>'}
function pause(){
  if(!game || !['play','settings','help','paused'].includes(state))return;
  game.pause();sound.mode('paused');flight.hidden=true;
  dialog('paused','Game paused',summary(resumeLevel,game.points)+'<nav>'+bar('resume','play','Resume',true)+bar('retry','restart','Restart sector')+helpBtn+gearBtn+menuBtn+'</nav>',false)
}
function resume(){hidePanel();state='play';flight.hidden=false;game.resume();sound.mode('play')}
function done(win,points){
  const full=win&&resumeLevel===12;
  state='result';flight.hidden=true;record(points);
  if(win){prefs.level=full?1:resumeLevel+1;prefs.score=full?0:points;save()}
  sound.mode('end');sound.fx(win?'win':'lose');
  dialog('result',full?'Campaign complete':win?'Sector clear':'Ship destroyed',summary(resumeLevel,points)+'<nav>'+
  (win?bar(full?'start':'continue','play',full?'Play again':'Next sector',true):bar('retry','restart','Retry sector',true))+menuBtn+'</nav>',false);
}
function record(points){if(points>prefs.best){prefs.best=points;save()}}
function settings(){
  function segment(key,label,options){
    return '<div class="row"><span>'+label+'</span><div role="group" aria-label="'+label+'" class="segments">'+options.map((n,i)=>'<button data-setting="'+key+'" data-v="'+i+'" aria-pressed="'+(i===Number(prefs[key]))+'">'+n+'</button>').join('')+'</div></div>'
  }
  const range=(key,label)=>'<label class="row"><span>'+label+'</span><input type="range" aria-label="'+label+'" min="0" max="100" value="'+Math.round(prefs[key]*100)+'" data-range="'+key+'"></label>';
  dialog('settings','Settings',segment('difficulty','Difficulty',['Easy','Arcade','Expert'])+segment('graphics','Graphics',['Fast','Auto','High'])+segment('assist','Aim assist',['Off','On'])+range('music','Music')+range('sfx','Effects')+'<nav>'+bar('back','play','Done',true)+'</nav>');
}
function help(){
  const rows=touch?[['Steer','Drag on the left'],['Fire','Hold the orange target'],['Boost','Hold the double chevron'],['Pulse','Tap the ringed sphere'],['Pause','Tap the pause symbol']]:[['Steer','Mouse, WASD or arrows'],['Fire','Left click or Space'],['Boost','Hold Shift'],['Pulse','Q or right click'],['Face objective','F'],['Pause','Esc or P']];
  dialog('help','How to play','<p>Destroy the outer nodes, then fire into the exposed core. Clear all fortresses in each of the 12 sectors.</p><p>The ship advances automatically. Steer to dodge incoming fire. A pulse clears nearby shots and damages enemies.</p>'+rows.map(([k,v])=>'<div class="row"><span>'+k+'</span><span>'+v+'</span></div>').join('')+'<nav>'+bar('back','play','Got it',true)+'</nav>');
}
function syncScreen(){
  const open=document.fullscreenElement||document.webkitFullscreenElement,b=$('expand');
  b.hidden=!(document.fullscreenEnabled||document.webkitFullscreenEnabled);
  b.title=b.ariaLabel=open?'Exit fullscreen':'Fullscreen';
  b.querySelector('use').setAttribute('href',open?'#i-exit':'#i-screen')
}
function errorScreen(){
  dialog('error','Graphics unavailable','<p>'+ (issue?.message?.includes('context')?'Enable hardware acceleration or open the game in Safari or Chrome to use WebGPU or WebGL 2.':'The 3D scene could not load. Reload the game to try again.')+'</p><nav>'+bar('reload','restart','Reload',true)+menuBtn+'</nav>',false);
}
function start(level,score){
  if(issue)return errorScreen();
  if(!game){dialog('loading','Loading sector '+pad(level),'<p>Preparing the 3D scene…</p>',false);return}
  resumeLevel=level;stageScore=score;
  prefs.level=level;prefs.score=score;save();
  home.hidden=true;flight.hidden=false;hidePanel();state='play';sound.mode('play');sound.fx('launch');
  try{game.start(level,score)}catch(e){failed(e)}
}
function act(action){
  sound.unlock();if(action!=='sound')sound.fx('select');
  switch(action){
    case 'sound':prefs.mute=!prefs.mute;setAudio();save();if(!prefs.mute)sound.fx('select');break;
    case 'screen':{
      const doc=document,el=doc.documentElement;
      try{const p=(doc.fullscreenElement||doc.webkitFullscreenElement)?(doc.exitFullscreen||doc.webkitExitFullscreen).call(doc):(el.requestFullscreen||el.webkitRequestFullscreen).call(el);p?.catch(()=>{})}catch{} break}
    case 'new':returnTo=state;dialog('confirm','New game','<p>Starting over will replace your sector '+pad(prefs.level)+' checkpoint. Your high score will be kept.</p><nav>'+bar('start','play','Start over',true)+bar('back','x','Cancel')+'</nav>');break;
    case 'start':case 'retry':case 'continue':{
      resumeLevel=action==='start'?1:action==='retry'?resumeLevel:prefs.level;
      stageScore=action==='start'?0:action==='retry'?stageScore:prefs.score;
      start(resumeLevel,stageScore);break}
    case 'settings':returnTo=state;settings();break;
    case 'help':returnTo=state;help();break;
    case 'back':returnTo==='paused'?pause():title();break;
    case 'resume':resume();break;
    case 'pause':pause();break;
    case 'menu':if(game)record(game.points);title();break;
    case 'reload':location.reload();break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b?.dataset.do)act(b.dataset.do);
  else if(b?.dataset.setting){
    const key=b.dataset.setting;
    prefs[key]=key==='assist'?!!Number(b.dataset.v):Number(b.dataset.v);
    for(const child of b.parentNode.children)child.setAttribute('aria-pressed',child===b?'true':'false');
    save();game?.resize();sound.fx('select')
  }else if(e.target===overlay&&panel.querySelector('.close'))act('back')
});
panel.oninput=e=>{
  if(e.target.dataset.range){
    prefs[e.target.dataset.range]=Number(e.target.value)/100;prefs.mute=false;setAudio();save()
  }
};
panel.onchange=e=>{if(e.target.dataset.range==='sfx')sound.fx('select')};
addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  const key=e.code;
  if(key==='Escape'||key==='KeyP'){
    if(state==='play')act('pause');else if(state==='paused')act('resume');else if(panel.querySelector('.close'))act('back');
    e.preventDefault();return
  }
  if(state==='play'||state==='loading')return;
  if(e.target.matches('input'))return;
  const list=[...(state==='home'?choices:panel).querySelectorAll('button:not(.close)')];
  if(key==='ArrowUp'||key==='ArrowDown'){
    e.preventDefault();let i=list.indexOf(document.activeElement);list[i<0?0:(i+(key==='ArrowUp'?-1:1)+list.length)%list.length]?.focus();return
  }
  if((key==='Space'||key==='Enter'||key==='KeyZ')&&!e.target.closest('button')){e.preventDefault();list[0]?.click()}
});
addEventListener('blur',()=>{if(state==='play')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(state==='play')pause();sound.mode('paused')}else if(state==='home')sound.mode('menu')});
document.addEventListener('fullscreenchange',syncScreen);
document.addEventListener('webkitfullscreenchange',syncScreen);
function failed(e){issue=e;console.error(e);game?.stop();if(state==='play'||state==='loading')errorScreen()}
syncScreen();setAudio();title();
import('./game.js').then(m=>m.createGame({prefs,sound,touch,done,record,failed})).then(g=>{
  game=g;$('backend').textContent=g.backend;
  if(state==='loading')start(resumeLevel,stageScore)
}).catch(failed);
