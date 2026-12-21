;(async()=>{
// Personal Archive V0.16 — GitHub works.json is the source of truth; no database or administrator API.
const motion=window.archiveMotion;
const migrateCaseStudies=globalThis.archiveCaseStudies||((items)=>items);
const catalogApi=globalThis.archiveCatalog;
const fallback=catalogApi.read(JSON.parse(document.querySelector('#archive-data').textContent));
const originalProjects=migrateCaseStudies(fallback.projects);
let data=fallback;
let projects=originalProjects.filter(p=>!p.draft).map(p=>['agent','arduino-drum'].includes(p.id)?{...p,categories:['popup',...p.categories.filter(c=>c!=='popup')]}:p);
function archiveStatus(message){
  const box=document.getElementById('archive-status');
  if(!box)return;
  box.querySelector('span').textContent=message;
  box.querySelector('a').href=location.pathname+location.search+location.hash;
  box.querySelector('a').onclick=e=>{e.preventDefault();location.reload()};
  box.hidden=false;
}
if(/^https?:$/.test(location.protocol)){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7500);
  try{
    const response=await fetch('./works.json',{signal:controller.signal,cache:'no-cache'});
    if(!response.ok)throw Error('Catalog unavailable');
    const latest=catalogApi.read(await response.json());
    const originals=new Map(originalProjects.map(p=>[p.id,p]));
    projects=migrateCaseStudies(latest.projects).filter(p=>!p.draft).map(p=>({...p,cover:p.cover===undefined?(originals.get(p.id)?.cover||''):p.cover}));
    data=latest;
  }catch{archiveStatus('최신 작품 목록을 불러오지 못해 기본 목록을 표시합니다.')}
  finally{clearTimeout(timer);}
}
const labels=Object.assign(Object.create(null),{all:'All',ui:'UI/UX',brand:'Visual & Brand',interactive:'Interactive & Game',experiments:'Experiments'},
  Object.fromEntries(data.albums.map(a=>[a.id,a.title])));
const kinds={film:'▶ Film',web:'↗ Website',software:'↗ App',game:'◇ Game',visual:'◫ Visual',experiment:'◌ Experiment'};
const $=s=>document.querySelector(s);const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function safeUrl(s,asset=false){if(typeof s!=='string'||!s.trim())return '';s=s.trim();if(asset&&/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s))return s;try{const u=new URL(s,location.href);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;if(u.protocol==='file:'&&s==='ilsan-v113.html')return u.href;if(asset&&u.protocol==='file:'&& !/^[a-z][a-z0-9+.-]*:/i.test(s)&&!s.startsWith('//'))return u.href}catch{}return ''}
function ytId(s){try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.port)return '';let id='';if(['youtu.be','www.youtu.be'].includes(u.hostname))id=u.pathname.split('/')[1];else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname))id=u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];return /^[\w-]{11}$/.test(id||'')?id:''}catch{return ''}}
// High-resolution first; retain the full thumbnail, including its native aspect ratio.
function youtubeThumbnail(p,el,hero){
 const id=ytId(p.video),im=make('img','cover-image');
 im.alt=p.title+' — 작품 이미지';im.loading='lazy';im.decoding='async';
 const base='https://i.ytimg.com/vi/'+id+'/';
 const original=safeUrl(p.cover,true);
 const custom=original&&!/^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:maxresdefault|hq720|sddefault|hqdefault|mqdefault|default)\.jpg$/i.test(original);
 const options=[...new Set([...(custom?[original]:[]),...(nativeMobile&&!hero?['mqdefault','hqdefault','maxresdefault']:['maxresdefault','hq720','sddefault','hqdefault','mqdefault']).map(x=>base+x+'.jpg')])];
 const pending=make('span','youtube-cover-fallback',p.title);el.append(pending);let i=0;const next=()=>{if(i>=options.length){im.remove();el.classList.remove("awaiting-image");pending.textContent=p.title;return}im.src=options[i++]};
 im.addEventListener('error',next);im.addEventListener('load',()=>{if(im.naturalWidth<200){next();return}im.classList.add('loaded');pending.remove()});el.append(im);motion?.loading(im,true);next();
}
function gamttizIntro(){const el=make('div','visual gamttiz-intro-cover');el.setAttribute('aria-label','GAMTTIZ 인트로 화면 — 원본 코드 기반 재현');const scene=make('div','gamttiz-intro-scene'),lock=make('div','gamttiz-intro-lockup'),letters=make('div','gamttiz-intro-letters');for(const c of 'GAMTTIZ')letters.append(make('span','',c));lock.append(letters,make('div','gamttiz-intro-subtitle','French Fry Lovers'));scene.append(lock);el.append(scene);return el}
function cover(p,badge=true,hero=false){let el;const id=ytId(p.video);if(id){el=make('div','visual generic-cover youtube-cover');youtubeThumbnail(p,el,hero)}else if(safeUrl(p.cover,true)){el=make('div','visual generic-cover'+(p.kind==='web'?' real-site-cover':p.localVideo?' local-film-cover':''));const im=make('img','cover-image');im.src=safeUrl(p.cover,true);im.decoding='async';im.alt=p.title+' — 작품 이미지';im.loading='lazy';im.addEventListener('error',()=>{im.remove();el.append(make('strong','',p.title));el.append(make('span','mock-label','IMAGE UNAVAILABLE'))},{once:true});el.append(im);motion?.loading(im)}else if(p.id==='gamttiz'&&p.mock==='gamttiz-intro'){el=gamttizIntro()}else{const t=document.getElementById('mock-'+p.mock);if(t)el=t.content.firstElementChild.cloneNode(true);else{el=make('div','visual generic-cover');el.append(make('strong','',p.title),make('span','mock-label','COVER TO BE ADDED'))}}el.removeAttribute('aria-hidden');if(badge)el.append(make('span','media-type',kinds[p.kind]||'Work'));return el}
const {releaseLocalPlayer,playYoutube,playLocalVideo}=window.archiveMediaFactory({make,safeUrl,ytId});
const renderDetail=window.archiveDetailFactory({make,safeUrl,ytId,cover,releaseLocalPlayer,playYoutube,playLocalVideo,getContext:()=>({detailAlbum,projectBack,labels,projects,albumWorks,$})});


const albumMap=new Map(data.albums.map(a=>[a.id,[]]));
projects.forEach(p=>new Set(p.categories).forEach(id=>albumMap.get(id)?.push(p)));
const albums=data.albums;
const albumWorks=a=>albumMap.get(a.id)||[];
const ungrouped=projects.filter(p=>!p.categories.some(id=>albumMap.has(id)));
const otherWorks=()=>ungrouped;
const pad=n=>String(n).padStart(2,'0');const reduced=matchMedia('(prefers-reduced-motion: reduce)');
$('#album-range').textContent=albums.length===1?'01':'01—'+pad(albums.length);
const mobileMedia=matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px), (pointer: coarse) and (max-height: 600px)');let nativeMobile=mobileMedia.matches;document.documentElement.classList.toggle('native-mobile',nativeMobile);
let homeY=0,activeRoute='home',detailAlbum=null,projectBack='#index';
const home=$('#home-page'),albumSection=$('#albums'),stage=$('#album-stage'),rail=$('#album-rail'),zone=$('#dock-zone');
const cards=[],shadows=[],prepareStacks=[],N=albums.length,coarse=matchMedia('(hover: none)');
let phase=0,targetPhase=0,phaseV=0,revealFromDial=false,dockRAF=0,lastT=0,hoverX=null,dockKeyFocus=null,dockInfoIndex=-2,drag=null,suppressUntil=0,wheelAccum=0,wheelTime=0,step=180,zoneW=1000,railW=1000,cardW=150,zoneBounds=null,dockVisible=false,dockReady=false,homeSnapUntil=0,lastDockStep=0;
// Do not churn styles and focus attributes while a spring is settling.
function styleValue(el,name,value){if(el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value)}
function cardVisibility(el,off){
  el.classList.toggle('off',off);
  const tab=off?-1:0;
  if(el.tabIndex!==tab)el.tabIndex=tab;
  if(el.getAttribute('aria-hidden')!==String(off))el.setAttribute('aria-hidden',String(off));
}
const boundAlbum=n=>Math.max(0,Math.min(N-1,n));
// Dragging can preview either adjacent album, never skip or wrap a stop.
const slideAlbum=(start,dx)=>boundAlbum(start+Math.max(-1,Math.min(1,-dx/step)));
const landAlbum=(start,dx,cancelled)=>boundAlbum(start+(cancelled||Math.abs(dx)<Math.min(24,step*.18)?0:-Math.sign(dx)));
function placeholder(a){const el=make('div','visual empty-cover '+a.art),shape=make('div','shape');if(a.art==='film-art')shape.append(make('span','','▷'));el.append(shape,make('small','','ALBUM COVER'));return el}
albums.forEach((a,i)=>{const shadow=make('div','album-shadow');shadow.setAttribute('aria-hidden','true');rail.append(shadow);shadows.push(shadow);const b=make('button','album-card');b.type='button';b.setAttribute('aria-label',a.title+' 앨범');const p=albumWorks(a)[0];b.append(p?cover(p,false):placeholder(a));
  prepareStacks.push(motion?.stack(b,albumWorks(a).slice(1,3),cover));
  b.addEventListener('click',()=>{if(performance.now()>suppressUntil)openAlbum(i)});
  b.addEventListener('focus',()=>{
    if(b.matches(':focus-visible')){
      targetPhase=i;revealFromDial=false;wakeDock();
    }
  });
  b.addEventListener('blur',wakeDock);
  b.addEventListener('keydown',e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
    e.preventDefault();
    const next=boundAlbum((dockKeyFocus?.index??i)+(e.key==='ArrowRight'?1:-1));
    dockKeyFocus={index:next,from:b};
    hoverX=null;revealFromDial=false;targetPhase=next;wakeDock();
  });
  cardVisibility(b,true);shadow.classList.add('off');rail.append(b);cards.push(b);
});
const albumDial=window.archiveDial($('#album-dial'),{
  arc:[-120,120],prefix:'ALBUM',read:painted=>painted?phase:targetPhase,name:i=>albums[i].title,onTurning:wakeDock,
  seek:(position,direct)=>{hoverX=null;revealFromDial=true;targetPhase=boundAlbum(position);
    if(direct){phase=targetPhase;phaseV=0}
    wakeDock()
  }
});
albumDial.reset(N);
$('#album-dial').addEventListener('pointerenter',()=>{hoverX=null;wakeDock()});
const cardMotion=cards.map(()=>({s:1,sv:0,y:0,yv:0,x:0,xv:0}));
let keyboardOpenedAlbum=-1;
function openAlbum(i){
  keyboardOpenedAlbum=cards[i].matches(':focus-visible')?i:-1;
  // Preserve a return point even when the visitor reached the dock by scrolling.
  if(activeRoute==='home'){history.replaceState(history.state,'','#albums');activeRoute='albums'}
  location.hash='album/'+albums[i].id;
}
function measureDock(){if(home.hidden)return;zoneW=zone.clientWidth;railW=rail.clientWidth;cardW=cards[0]?.offsetWidth||150;step=cardW+(nativeMobile?18:cardW*.18);zoneBounds=zone.getBoundingClientRect();wakeDock()}
// Exact damped spring solution; frame-rate independent and stable during slow frames.
function spring(x,v,t,dt,k=260,d=29){const a=d/2,b=Math.sqrt(Math.max(.0001,k-a*a)),u=x-t,c=Math.cos(b*dt),s=Math.sin(b*dt),decay=Math.exp(-a*dt),q=(v+a*u)/b;return [t+decay*(u*c+q*s),decay*((-a*u+b*q)*c+(-a*q-b*u)*s)]}
function wakeDock(){if(!dockRAF&&!home.hidden&&dockVisible&&!document.hidden){lastT=0;dockRAF=requestAnimationFrame(paintDock)}}
function counter(id,prefix,value,suffix,dir) {
  const node=$(id);
  if(motion) motion.number(node,prefix,value,suffix,dir);
  else node.textContent=prefix+value+suffix;
}
function info(i) {
  if(i===dockInfoIndex)return;
  const direction=dockInfoIndex<0?0:Math.sign(i-dockInfoIndex);
  dockInfoIndex=i;
  const a=albums[i],n=albumWorks(a).length;
  $('#dial-album-title').textContent=a.title;
  $('#album-ko').textContent=a.desc;
  counter('#album-count','',String(n),n===1?' work':' works',nativeMobile?0:direction);
  if(direction&&!nativeMobile)motion?.reveal([$('#album-ko')]);
}
function paintDock(t,force=false){
  dockRAF=0;
  if(!N||home.hidden||(!dockVisible&&!force)||document.hidden)return;
  const dt=lastT?Math.min(.05,(t-lastT)/1000):1/60,rm=reduced.matches;
  lastT=t;
  if(rm||drag?.moved){phase=targetPhase;phaseV=0}
  else [phase,phaseV]=spring(phase,phaseV,targetPhase,dt,235,24);
  const bounded=boundAlbum(phase);
  if(phase!==bounded){phase=bounded;phaseV=0}
  let moving=Math.abs(phase-targetPhase)>.001||Math.abs(phaseV)>.008;
  if(!moving){phase=targetPhase;phaseV=0}

  const centered=boundAlbum(Math.round(phase)),touch=nativeMobile||coarse.matches;
  // Render every album once in catalog order. No modulo means neither edge wraps.
  const positions=cards.map((_,i)=>(i-phase)*step);
  const visible=positions.map(x=>Math.abs(x)<railW/2+cardW*.25);
  if(dockKeyFocus&&document.activeElement!==dockKeyFocus.from)dockKeyFocus=null;
  const focused=cards.indexOf(document.activeElement);
  const nearest=hoverX===null||drag?null:boundAlbum(Math.round(phase+hoverX/step));
  const hoverNearCard=nearest!==null&&Math.abs(positions[nearest]-hoverX)<=step*.64;
  const focusEmphasis=focused>=0&&cards[focused].matches(':focus-visible')?focused:-1;
  // When the dial is the input, the moving strip crosses the same
  // magnification curve at its center instead of following the mouse.
  const dockFromDial=revealFromDial&&!hoverNearCard&&focusEmphasis<0&&!drag;
  const dockCenter=drag?null:hoverNearCard?hoverX:focusEmphasis>=0?positions[focusEmphasis]:dockFromDial?0:null;
  const settled=!moving&&!drag?.moved&&Number.isInteger(phase);
  albumDial.render(phase,centered,settled);info(centered);

  for(let i=0;i<N;i++){
    const card=cards[i],shadow=shadows[i],st=cardMotion[i];
    // A continuous distance curve magnifies the nearest cover and lifts its
    // neighbors less. Spread follows the same curve to keep the edges apart.
    const distance=dockCenter===null?0:(positions[i]-dockCenter)/step;
    const weight=rm||!visible[i]||dockCenter===null?0:Math.exp(-1.65*distance*distance);
    const touchSelected=!rm&&touch&&!drag&&dockCenter===null&&i===centered;
    const grow=.235*weight+(touchSelected?.10:0);
    const scale=1+grow;
    const lift=-grow*cardW*.55-weight*8;
    const spread=Math.tanh(distance*1.8)*weight*cardW*.23;
    if(rm||!visible[i]){st.s=1;st.y=st.x=st.sv=st.yv=st.xv=0}
    else {
      [st.s,st.sv]=spring(st.s,st.sv,scale,dt,265,25);
      [st.y,st.yv]=spring(st.y,st.yv,lift,dt,260,25);
      [st.x,st.xv]=spring(st.x,st.xv,spread,dt,245,25);
      if(Math.abs(st.s-scale)<.0008&&Math.abs(st.sv)<.008){st.s=scale;st.sv=0}
      if(Math.abs(st.y-lift)<.06&&Math.abs(st.yv)<.3){st.y=lift;st.yv=0}
      if(Math.abs(st.x-spread)<.06&&Math.abs(st.xv)<.3){st.x=spread;st.xv=0}
      moving||=!!(st.sv||st.yv||st.xv)||Math.abs(st.s-scale)>.0008||Math.abs(st.y-lift)>.06||Math.abs(st.x-spread)>.06;
    }
    const dx=(positions[i]+st.x).toFixed(2)+'px';
    styleValue(card,'--dx',dx);styleValue(card,'--scale',st.s.toFixed(4));
    styleValue(card,'--lift',st.y.toFixed(2)+'px');
    card.classList.toggle('current',i===centered||(hoverNearCard?i===nearest:i===focusEmphasis));
    const reveal=dockFromDial&&i===centered&&Math.abs(phase-centered)<.16&&(!nativeMobile||(settled&&!albumDial.turning()));
    if(reveal&&!card.classList.contains('dial-reveal'))prepareStacks[i]?.();
    card.classList.toggle('dial-reveal',reveal);
    if(visible[i])cardVisibility(card,false);
    styleValue(shadow,'--dx',dx);styleValue(shadow,'--shadow-scale',(1+Math.max(0,-st.y)*.006).toFixed(3));
    styleValue(shadow,'--shadow-alpha',(.82-Math.min(.32,Math.max(0,-st.y)*.007)).toFixed(3));
    shadow.classList.toggle('off',!visible[i]);
  }
  if(dockKeyFocus&&visible[dockKeyFocus.index]){
    const next=dockKeyFocus.index;dockKeyFocus=null;cards[next].focus({preventScroll:true});
  }else if(focused>=0&&!visible[focused]){
    // Do not leave keyboard focus on a card that just moved out of the frame.
    if(cards[focused].matches(':focus-visible'))$('#album-dial .dial-knob').focus({preventScroll:true});
    else cards[focused].blur();
  }
  for(let i=0;i<N;i++)if(!visible[i])cardVisibility(cards[i],true);
  if(moving&&!rm&&!dockRAF)dockRAF=requestAnimationFrame(paintDock);
}
function getBounds(){zoneBounds=zone.getBoundingClientRect();return zoneBounds}
function inCardZone(e){
  if(e.target instanceof Element&&e.target.closest('.album-card'))return true;
  const bounds=zoneBounds||getBounds(), y=e.clientY-bounds.top;
  return y>=bounds.height-cardW-(nativeMobile?57:76)&&y<=bounds.height;
}
zone.addEventListener('pointerenter',getBounds);
zone.addEventListener('pointermove',e=>{
  if(drag&&e.pointerId===drag.id){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.abs(dx)>7&&Math.abs(dx)>Math.abs(dy)){
      drag.moved=true;try{zone.setPointerCapture(e.pointerId)}catch{}
      zone.classList.add('dragging');hoverX=null;
    }
    if(drag.moved){targetPhase=slideAlbum(drag.start,dx);revealFromDial=false;wakeDock();return}
  }
  if(e.pointerType==='mouse'&&!nativeMobile&&!e.target.closest('.archive-dial')){
    const bounds=zoneBounds||getBounds();
    const x=e.clientX-bounds.left-zoneW/2;
    hoverX=inCardZone(e)&&Math.abs(x)<railW/2?x:null;wakeDock();
  }
});
zone.addEventListener('pointerleave',()=>{hoverX=null;wakeDock()});
zone.addEventListener('pointerdown',e=>{
  if(N<2||e.pointerType==='touch'||e.button!==0||e.isPrimary===false||(!e.target.closest('.album-card')&&!inCardZone(e)))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:boundAlbum(Math.round(phase)),moved:false};
});
function endDrag(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.moved){
    suppressUntil=performance.now()+250;
    targetPhase=landAlbum(drag.start,e.clientX-drag.x,e.type!=='pointerup');
    zone.classList.remove('dragging');
  }
  drag=null;wakeDock();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(event,endDrag);
addEventListener('pointerup',endDrag);

function wheelPixels(e,v){return v*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)}
function snapHome(to){homeSnapUntil=performance.now()+720;window.scrollTo({top:to,behavior:reduced.matches?'instant':'smooth'})}
addEventListener('wheel',e=>{if(nativeMobile||e.ctrlKey||e.metaKey||e.defaultPrevented||home.hidden)return;const horizontal=Math.abs(e.deltaX)>Math.abs(e.deltaY),d=wheelPixels(e,horizontal?e.deltaX:e.deltaY),now=performance.now();if(!d)return;const dockTop=albumSection.offsetTop;const atDock=scrollY>=dockTop-12;if(!horizontal&&!e.shiftKey&&now<homeSnapUntil){e.preventDefault();return}if(!atDock&&!horizontal&&!e.shiftKey&&d>3){e.preventDefault();snapHome(albumSection.offsetTop);return}const onDock=zone.contains(e.target)&&inCardZone(e);if(atDock&&scrollY<=dockTop+12&&!horizontal&&!e.shiftKey&&!onDock&&d<-3){e.preventDefault();snapHome(0);return}if(atDock&&(onDock||horizontal||e.shiftKey)){e.preventDefault();if(now-wheelTime>160)wheelAccum=0;wheelTime=now;wheelAccum+=d;if(Math.abs(wheelAccum)>=4&&now-lastDockStep>90){targetPhase=boundAlbum(Math.round(targetPhase)+Math.sign(wheelAccum));revealFromDial=false;lastDockStep=now;wheelAccum=0;hoverX=null;wakeDock()}}},{passive:false});
addEventListener('scroll',()=>{zoneBounds=null},{passive:true});addEventListener('resize',measureDock);if(typeof ResizeObserver==='function')new ResizeObserver(measureDock).observe(zone);if(typeof IntersectionObserver==='function'){new IntersectionObserver(entries=>{dockVisible=entries[0].isIntersecting;if(dockVisible){measureDock();wakeDock()}else if(dockRAF){cancelAnimationFrame(dockRAF);dockRAF=0}},{threshold:.05}).observe(stage)}else dockVisible=true;document.addEventListener('visibilitychange',()=>{if(!document.hidden)wakeDock()});
let currentWorks=[],workCards=[],paintedWorks=new Set(),workIndex=-1,workRAF=0,workSpacing=300,workLayoutWidth=0,workPosition=0,workTarget=0,workLast=0,workV=0;
const workStage=$('#work-stage');const albumPositions=new Map();let currentAlbum=null;
function measureWorks(){
  if(activeRoute!=='album')return;
  const height=workStage.clientHeight,viewport=document.documentElement.clientHeight||innerHeight,width=workStage.clientWidth;
  if(!height||!viewport||!width)return;
  const keepIndex=nativeMobile&&workIndex>=0&&workLayoutWidth>0&&Math.abs(width-workLayoutWidth)>2?workIndex:-1;
  workLayoutWidth=width;
  styleValue(workStage,'--mobile-stick-top',(-Math.max(0,nativeMobile?height-viewport:0))+'px');
  if(nativeMobile){
    const rail=$('#work-rail'),railHeight=rail.clientHeight;
    if(railHeight>0&&rail.clientWidth>0){
      const limit=Math.floor(Math.min(rail.clientWidth*.9,railHeight*.79*16/9));
      const size=Math.max(1,limit)+'px';
      if(rail.style.getPropertyValue('--mobile-fit-width')!==size)rail.style.setProperty('--mobile-fit-width',size);
    }
  }
  workSpacing=workCards.length?(nativeMobile?workCards[0].offsetHeight*.78+Math.max(6,Math.min(14,$('#work-rail').clientHeight*.035)):workCards[0].offsetHeight*.96):300;
  if(keepIndex>=0){const index=Math.max(0,Math.min(currentWorks.length-1,keepIndex));workPosition=index;workV=0;workTarget=index}
  wakeWorks()
}
function gotoWork(i){if(!currentWorks.length)return;workTarget=Math.max(0,Math.min(currentWorks.length-1,i));wakeWorks()}

function updateWork(i) {
  if(i===workIndex)return;
  const dir=workIndex<0?0:Math.sign(i-workIndex);
  workIndex=i;
  const p=currentWorks[i];
  if(!p)return;
  if(nativeMobile)$('#work-num').textContent='WORK '+pad(i+1)+' / '+pad(currentWorks.length);
  else counter('#work-num','WORK ',pad(i+1),' / '+pad(currentWorks.length),dir);
  $('#work-title').textContent=p.title;
  $('#work-meta').textContent=[p.label,p.year].filter(Boolean).join(' · ');
  $('#work-description').textContent=p.youtube?(p.text||'').slice(0,180):p.text||'';
  $('#open-work').href='#project/'+encodeURIComponent(p.id)+'?album='+currentAlbum.id;
  if(!nativeMobile)motion?.reveal([...$('#work-current').children,$('#open-work')]);

}
function wakeWorks(){if(!workRAF&&activeRoute==='album'&&!document.hidden){workLast=0;workRAF=requestAnimationFrame(paintWorks)}}
function paintWorks(t){
  workRAF=0;
  if(activeRoute!=='album'||!workCards.length||document.hidden)return;
  const target=Math.max(0,Math.min(currentWorks.length-1,workTarget));
  const dt=workLast?Math.min(.048,(t-workLast)/1000):1/60;
  workLast=t;
  if(workDrag?.moved){workPosition=target;workV=0}
  else if(reduced.matches){workPosition=Math.round(target);workV=0}
  else [workPosition,workV]=spring(workPosition,workV,target,dt,245,26);
  const moving=Math.abs(workPosition-target)>.002||Math.abs(workV)>.01;
  if(!moving){workPosition=target;workV=0}
  const i=Math.max(0,Math.min(currentWorks.length-1,Math.round(workPosition)));
  updateWork(i);
  const left=Math.max(0,Math.ceil(workPosition-1.5)),right=Math.min(workCards.length-1,Math.floor(workPosition+1.5));
  for(const j of paintedWorks)if(j<left||j>right){
    const b=workCards[j];b.classList.remove('current');cardVisibility(b,true);paintedWorks.delete(j);
  }
  // Only build and update media around the visible reel, not every work in the album.
  for(let j=left;j<=right;j++){
    const b=workCards[j],d=j-workPosition,ad=Math.abs(d);
    if(!b.firstElementChild)b.append(cover(currentWorks[j],false));
    styleValue(b,'--dy',(d*workSpacing).toFixed(2)+'px');
    styleValue(b,'--scale',(1-.32*Math.min(ad,1)-.12*Math.max(0,ad-1)).toFixed(4));
    styleValue(b,'--alpha',Math.min(1,1-Math.max(0,ad-1)*1.5).toFixed(3));
    b.classList.toggle('current',j===i);cardVisibility(b,false);paintedWorks.add(j);
  }
  if(moving&&!reduced.matches)workRAF=requestAnimationFrame(paintWorks);
}
let workWheelAt=0,workWheelSum=0,workWheelLast=0;
const workRail=$('#work-rail');let workDrag=null,workSuppress=0;
workRail.addEventListener('wheel',e=>{if(activeRoute!=='album'||e.ctrlKey||e.metaKey)return;e.preventDefault();if(!currentWorks.length)return;const d=wheelPixels(e,e.deltaY||e.deltaX);if(!d)return;const now=performance.now();if(now-workWheelLast>120)workWheelSum=0;workWheelLast=now;workWheelSum+=d;if(Math.abs(workWheelSum)>=4&&now-workWheelAt>90){gotoWork(Math.round(workTarget)+Math.sign(workWheelSum)*Math.min(3,Math.max(1,Math.round(Math.abs(workWheelSum)/110))));workWheelAt=now;workWheelSum=0}},{passive:false});
workRail.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button!==0||e.isPrimary===false)return;workDrag={id:e.pointerId,y:e.clientY,start:workTarget,moved:false};});
workRail.addEventListener('pointermove',e=>{if(!workDrag||e.pointerId!==workDrag.id)return;const dy=e.clientY-workDrag.y;if(!workDrag.moved&&Math.abs(dy)>6){workDrag.moved=true;workDrag.start=workPosition;try{workRail.setPointerCapture(e.pointerId)}catch{}}if(workDrag.moved)gotoWork(workDrag.start-dy/Math.max(45,workSpacing*.75));});
function finishWorkDrag(e){if(!workDrag||e.pointerId!==workDrag.id)return;if(workDrag.moved){workSuppress=performance.now()+300;const dy=e.clientY-workDrag.y;const goal=Math.abs(dy)>18&&Math.round(workTarget)===Math.round(workDrag.start)?Math.round(workDrag.start)-Math.sign(dy):Math.round(workTarget);gotoWork(e.type==='pointerup'?goal:Math.round(workTarget))}workDrag=null}
workRail.addEventListener('pointerup',finishWorkDrag);workRail.addEventListener('pointercancel',finishWorkDrag);workRail.addEventListener('lostpointercapture',finishWorkDrag);addEventListener('pointerup',finishWorkDrag);
workStage.addEventListener('click',e=>{if(e.detail&&performance.now()<workSuppress){e.preventDefault();e.stopImmediatePropagation()}},true);
// Native touch events complement mouse/pen Pointer Events. No pointer capture is needed for touch.
function bindSwipe(el,axis,begin,move,end,acceptStart=()=>true){
 let gesture=null;
 const point=(list,id)=>Array.from(list).find(t=>t.identifier===id);
 el.addEventListener('touchstart',e=>{
   if(e.touches.length!==1){if(gesture?.moved)end(gesture,true);gesture=null;return}
   const t=e.changedTouches[0];if(!t||!acceptStart(e.target)){gesture=null;return}
   gesture={id:t.identifier,x:t.clientX,y:t.clientY,last:axis==='x'?t.clientX:t.clientY,time:performance.now(),velocity:0,delta:0,moved:false};
 },{passive:true});
 el.addEventListener('touchmove',e=>{
   if(!gesture||e.touches.length!==1)return;
   const t=point(e.touches,gesture.id);if(!t)return;
   const dx=t.clientX-gesture.x,dy=t.clientY-gesture.y,delta=axis==='x'?dx:dy,cross=axis==='x'?dy:dx;
   if(!gesture.moved){
     if(Math.abs(cross)>8&&Math.abs(cross)>Math.abs(delta)*1.15){gesture=null;return}
     if(Math.abs(delta)<4||Math.abs(delta)<Math.abs(cross))return;
     if(!e.cancelable){gesture=null;return}
     gesture.moved=true;begin(gesture);
   }
   if(e.cancelable)e.preventDefault();
   const now=performance.now(),v=axis==='x'?t.clientX:t.clientY,dt=now-gesture.time;
   if(dt>0)gesture.velocity=.65*gesture.velocity+.35*(v-gesture.last)/dt;
   gesture.time=now;gesture.last=v;gesture.delta=delta;move(gesture);
 },{passive:false});
 function finish(e){if(!gesture||!point(e.changedTouches,gesture.id))return;const g=gesture;gesture=null;if(g.moved){if(e.cancelable)e.preventDefault();end(g,e.type==='touchcancel')}}
 el.addEventListener('touchend',finish,{passive:false});el.addEventListener('touchcancel',finish,{passive:false});
}
bindSwipe(zone,'x',g=>{
  if(home.hidden)return;drag={moved:true,id:-1};
  g.start=boundAlbum(Math.round(phase));phaseV=0;hoverX=null;zone.classList.add('dragging');
},g=>{
  if(!home.hidden&&drag?.id===-1){targetPhase=slideAlbum(g.start,g.delta);revealFromDial=false;wakeDock()}
},(g,cancelled)=>{
  if(drag?.id!==-1)return;
  suppressUntil=performance.now()+350;targetPhase=landAlbum(g.start,g.delta,cancelled);
  drag=null;zone.classList.remove('dragging');wakeDock();
},target=>N>1&&target instanceof Element&&!target.closest('.archive-dial'));
// Let the gallery and its caption area drive the same vertical work carousel.
bindSwipe(workStage,'y',g=>{if(activeRoute!=='album')return;workDrag={moved:true,id:-1};g.start=workPosition;workTarget=workPosition;workV=0;},
 g=>{if(activeRoute==='album'&&workDrag?.id===-1)gotoWork(g.start-g.delta/Math.max(45,workSpacing*.72))},
 (g,cancelled)=>{if(workDrag?.id!==-1)return;workSuppress=performance.now()+350;workDrag=null;const momentum=!cancelled&&performance.now()-g.time<100?Math.max(-1.25,Math.min(1.25,-g.velocity*140/Math.max(45,workSpacing*.72))):0;let next=Math.round(workTarget+momentum);if(!cancelled&&Math.abs(g.delta)>16&&next===Math.round(g.start))next-=Math.sign(g.delta);gotoWork(next)},
 target=>currentWorks.length>1&&target instanceof Element&&(nativeMobile||!!target.closest('#work-rail')));
zone.addEventListener('dragstart',e=>e.preventDefault());workRail.addEventListener('dragstart',e=>e.preventDefault());
let pageScrollFrame=0,pageScrollTarget=0,pageScrollTime=0;
function cancelPageScroll(){if(pageScrollFrame)cancelAnimationFrame(pageScrollFrame);pageScrollFrame=0;pageScrollTime=0}
function smoothDesktopScroll(delta){
 const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);
 if(reduced.matches){cancelPageScroll();window.scrollBy({top:delta,behavior:'instant'});return}
 pageScrollTarget=Math.max(0,Math.min(max,(pageScrollFrame?pageScrollTarget:scrollY)+delta));
 if(pageScrollFrame)return;
 pageScrollTime=0;pageScrollFrame=requestAnimationFrame(tickPageScroll);
}
function tickPageScroll(t){
 if(nativeMobile||document.hidden||['home','albums','album'].includes(activeRoute)){cancelPageScroll();return}
 const dt=pageScrollTime?Math.min(.05,(t-pageScrollTime)/1000):1/60;pageScrollTime=t;
 const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);pageScrollTarget=Math.min(max,pageScrollTarget);
 const distance=pageScrollTarget-scrollY;
 if(Math.abs(distance)<1.5){window.scrollTo({top:pageScrollTarget,behavior:'instant'});cancelPageScroll();return}
 const movement=distance*(1-Math.exp(-16*dt));
 window.scrollTo({top:scrollY+Math.sign(movement)*Math.max(1,Math.abs(movement)),behavior:'instant'});
 pageScrollFrame=requestAnimationFrame(tickPageScroll);
}
addEventListener('pointerdown',cancelPageScroll,{passive:true});addEventListener('keydown',cancelPageScroll);addEventListener('hashchange',cancelPageScroll);
addEventListener('wheel',e=>{if(nativeMobile||reduced.matches||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||['home','albums','album'].includes(activeRoute)||Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.target.closest?.('video,iframe,input,textarea,select,[contenteditable]'))return;const d=wheelPixels(e,e.deltaY);if(!d)return;e.preventDefault();smoothDesktopScroll(d*2.2)},{passive:false});
 addEventListener('resize',measureWorks);document.addEventListener('visibilitychange',()=>{if(document.hidden){if(workRAF){cancelAnimationFrame(workRAF);workRAF=0}}else wakeWorks()});if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(nativeMobile&&activeRoute==='album'&&!workDrag?.moved)measureWorks()}).observe($('#work-rail'));addEventListener('keydown',e=>{if(activeRoute==='album'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&['ArrowDown','ArrowUp'].includes(e.key)&&!e.target.matches('input,textarea,select')){e.preventDefault();gotoWork(Math.round(workTarget)+(e.key==='ArrowDown'?1:-1))}});
function projectCard(p,from){const a=make('a','index-item');a.href='#project/'+encodeURIComponent(p.id)+(from?'?album='+encodeURIComponent(from):'');a.append(cover(p,false));const cap=make('div','index-caption');cap.append(make('span','',p.title),make('span','',p.year||''));a.append(cap);const meta=[p.label,p.tools].filter(Boolean).join(' · ');if(meta)a.append(make('p','index-meta',meta));if(p.text)a.append(make('p','index-description',p.text));return a}
function youtubeLink(){const a=make('a','youtube-link','YouTube · @cracker_zzz ↗');a.href='https://www.youtube.com/@cracker_zzz/videos';a.target='_blank';a.rel='noopener noreferrer';return a}
function drawAlbum(a,restore=0){
  const rebuild=currentAlbum!==a;
  currentAlbum=a;workDrag=null;workSuppress=0;
  workStage.classList.toggle('youtube-album',a.id==='3d');
  workStage.classList.toggle('film-album',a.id==='film');
  workStage.classList.toggle('website-album',a.id==='web');
  workWheelAt=workWheelLast=workWheelSum=0;workIndex=-1;workV=0;
  if(rebuild){
    currentWorks=albumWorks(a);workCards=[];paintedWorks.clear();
    $('#album-page-title').textContent=a.title;
    const empty=$('#work-empty');
    empty.hidden=!!currentWorks.length;
    $('#work-current').hidden=$('#open-work').hidden=!currentWorks.length;
    $('#work-scroll-label').hidden=currentWorks.length<2;
    if(!currentWorks.length){
      empty.replaceChildren(make('strong','',a.id==='3d'?'YouTube archive':'An album in the making.'),make('span','',a.id==='3d'?'채널의 영상 목록을 연결하면 이곳에서 작품을 감상할 수 있습니다.':'아직 등록된 작품이 없습니다. 새로운 작업을 기록할 공간입니다.'));
      if(a.id==='3d')empty.append(youtubeLink());
    }
    const buttons=document.createDocumentFragment();
    currentWorks.forEach((p,j)=>{
      const b=make('button','work-card');b.type='button';b.setAttribute('aria-label',p.title);cardVisibility(b,true);
      b.onclick=()=>{if(j!==workIndex)gotoWork(j);else location.hash='project/'+encodeURIComponent(p.id)+'?album='+a.id};
      buttons.append(b);workCards.push(b);
    });
    workRail.replaceChildren(buttons);
  }
  workPosition=workTarget=Math.max(0,Math.min(currentWorks.length-1,restore));
  measureWorks();
  if(currentWorks.length)updateWork(Math.round(workPosition));
  wakeWorks();
}
function drawIndex(){const root=$('#all-index');if(root.childElementCount)return;$('#index-total').textContent=projects.length+' projects';for(const a of [...albums,{id:'other',title:'Other projects'}]){const group=make('section','index-group');group.append(make('h2','',a.title));const g=make('div','index-grid'),works=a.id==='other'?otherWorks():albumWorks(a);g.append(...(works.length?works.map(p=>projectCard(p,a.id)):[make('p','album-placeholder',a.id==='3d'?'YouTube 영상 목록 연결 전':'No works added yet.')]));group.append(g);if(a.id==='3d')group.append(youtubeLink());root.append(group)}}
function enter(el){el.classList.remove('page-enter');if(!reduced.matches){el.getBoundingClientRect();el.classList.add('page-enter');el.addEventListener('animationend',()=>el.classList.remove('page-enter'),{once:true})}}
function renderRoute({sharedFlow=false}={}){const hash=location.hash.slice(1)||'home';let type=hash.split('/')[0],id=hash.split('/')[1]||'';const [pid,query='']=id.split('?');const requestedAlbum=new URLSearchParams(query).get('album');let decoded=pid;try{decoded=decodeURIComponent(pid)}catch{}
let a=albums.find(a=>a.id===id),p=projects.find(p=>p.id===decoded);
const missing=(type==='album'&&!a)||(type==='project'&&!p)||!['home','albums','album','project','index','about'].includes(type);
const routeStatus=$('#route-status');routeStatus.hidden=!missing;
routeStatus.textContent=missing?'페이지를 찾을 수 없어 전체 작품 목록을 표시합니다.':'';
if(missing)type='index';motion?.watchSections();const previous=activeRoute,isHome=['home','albums'].includes(type);if(!home.hidden&&!isHome)homeY=scrollY;if(previous==='album'&&currentAlbum){albumPositions.set(currentAlbum.id,Math.round(workTarget));if(workRAF){cancelAnimationFrame(workRAF);workRAF=0}}if(!isHome){hoverX=null;drag=null;zone.classList.remove('dragging');if(dockRAF){cancelAnimationFrame(dockRAF);dockRAF=0}}home.hidden=!isHome;$('#album-page').hidden=type!=='album';$('#index-page').hidden=type!=='index';$('#about-page').hidden=type!=='about';$('#detail-page').hidden=type!=='project';document.body.classList.toggle('detail-mode',type==='project');document.documentElement.classList.toggle('album-locked',type==='album');activeRoute=type;document.title=(type==='album'?a.title+' — ':type==='project'?p.title+' — ':'')+'Minseok Chae — Personal Archive';if(type!=='project'){releaseLocalPlayer();$('#detail-page').replaceChildren();}if(isHome){if(type==='home')window.scrollTo({top:0,behavior:'instant'});else window.scrollTo({top:Math.max(0,albumSection.offsetTop-(nativeMobile?68:0),homeY),behavior:nativeMobile?'auto':'instant'});measureDock();if(!sharedFlow&&previous!=='home'&&previous!=='albums')enter(type==='albums'?stage:$('.intro-inner'));return}window.scrollTo({top:0,behavior:'instant'});if(type==='album'){const restore=previous==='project'?albumPositions.get(a.id)||0:0;drawAlbum(a,restore);if(!sharedFlow){enter($('.album-context'));enter($('#work-rail'))}}else if(type==='index'){drawIndex();motion?.page(type,$('#index-page'));motion?.watchSections($('#index-page'));enter($('#index-page'))}else if(type==='about'){motion?.page(type,$('#about-page'));enter($('#about-page'))}else if(type==='project'){detailAlbum=albums.find(a=>a.id===requestedAlbum&&p.categories.includes(a.id))||albums.find(a=>p.categories.includes(a.id))||null;projectBack=detailAlbum?'#album/'+detailAlbum.id:'#index';renderDetail(p);motion?.watchSections($('#detail-page'));if(!sharedFlow)motion?.page(type,$('#detail-page'));const media=$('.detail-media');const next=$('.detail-next a:last-child');if(next&&next.href.includes('#project/')&&detailAlbum)next.href+='?album='+detailAlbum.id;if(!sharedFlow)enter(media)}}
// The dock, work reel and detail view share one canvas. Keep stable hash
// links while giving the cover a continuous path between related views.
let archiveTransition=null, flowVersion=0, fallbackMotion=[], projectReturnFocus=null;
function flushFlowLayout(view){
  if(view==='dock'){
    if(dockRAF)cancelAnimationFrame(dockRAF);
    lastT=0;paintDock(performance.now(),true);
  }else if(view==='reel'){
    if(workRAF)cancelAnimationFrame(workRAF);
    workLast=0;paintWorks(performance.now());
  }
}
function visibleArtwork(el){
  if(!el)return false;
  const r=el.getBoundingClientRect();
  return r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight;
}
function flowFallback(art,sourceRect,view){
  const options={duration:500,easing:'cubic-bezier(.22,.77,.21,1)'};
  if(visibleArtwork(art)&&sourceRect&&art.animate){
    const dest=art.getBoundingClientRect();
    fallbackMotion.push(art.animate([
      {transformOrigin:'0 0',transform:'translate('+ (sourceRect.left-dest.left)+'px,'+(sourceRect.top-dest.top)+'px) scale('+(sourceRect.width/dest.width)+','+(sourceRect.height/dest.height)+')'},
      {transformOrigin:'0 0',transform:'none'}
    ],options));
  }
  const others=view==='dock'
    ? stage.querySelectorAll('.dock-heading,#dock-info,#album-dial,.album-footer,.album-card:not(.current),.album-shadow,.album-leaf')
    : view==='reel'
    ? workStage.querySelectorAll('.album-context,.work-info,.work-scroll-label,.work-empty,.work-card:not(.current)')
    : $('#detail-page').querySelectorAll(':scope > .back-link,.detail-copy,.media-action,.media-note,.project-summary-section,.detail-overview');
  for(const el of others)if(el.animate&&!el.hidden)
    fallbackMotion.push(el.animate([{opacity:0},{opacity:getComputedStyle(el).opacity}],{duration:310,delay:100,fill:'backwards',easing:'ease-out'}));
}
function handleRoute(){
  autoplay.stop();
  const token=++flowVersion;
  archiveTransition?.skipTransition();
  archiveTransition=null;
  const root=document.documentElement;
  root.classList.remove('album-flow');
  document.querySelectorAll('.album-flow-art').forEach(el=>el.classList.remove('album-flow-art'));
  for(const animation of fallbackMotion)animation.cancel();
  fallbackMotion=[];
  const hash=location.hash;
  const toDock=activeRoute==='album'&&hash==='#albums';
  const fromDock=!home.hidden?albums.findIndex(a=>hash==='#album/'+a.id):-1;
  const toReel=activeRoute==='project'&&detailAlbum&&hash==='#album/'+detailAlbum.id;
  const projectPath=hash.split('?')[0];
  const toProject=activeRoute==='album'&&currentWorks[workIndex]&&projectPath==='#project/'+encodeURIComponent(currentWorks[workIndex].id);
  const index=toDock?albums.indexOf(currentAlbum):fromDock;
  if(index<0&&!toReel&&!toProject){route();return}
  const card=cards[index], active=document.activeElement;
  const dockFocus=toDock&&(keyboardOpenedAlbum===index||active?.matches('.work-back:focus-visible'));
  const view=toDock?'dock':toProject?'detail':'reel';
  const from=toDock?(workIndex===0?workCards[0]?.firstElementChild:null)
    : fromDock>=0?(albumWorks(albums[index]).length?card.querySelector('.album-front'):null)
    : toProject?workCards[workIndex]?.firstElementChild
    : $('.detail-media > .visual');
  const sourceRect=visibleArtwork(from)?from.getBoundingClientRect():null;
  if(toProject){
    projectReturnFocus=active?.matches(':focus-visible')&&{album:currentAlbum.id,index:workIndex,card:active===workCards[workIndex]};
    // Use the work actually opened, not a pending wheel target.
    workTarget=workIndex;
  }
  function update(){
    if(token!==flowVersion||location.hash!==hash)return null;
    if(toDock){
      phase=targetPhase=index;phaseV=0;revealFromDial=false;dockKeyFocus=null;
    }
    route({sharedFlow:true});
    flushFlowLayout(view);
    if(dockFocus)card.focus({preventScroll:true});
    if(fromDock>=0)$('#album-page-title').focus({preventScroll:true});
    if(toProject)$('.project-heading h1')?.focus({preventScroll:true});
    if(toReel){
      const focus=projectReturnFocus;
      (focus?.album===currentAlbum.id&&focus.index===workIndex
        ? (focus.card?workCards[workIndex]:$('#open-work')) : $('#album-page-title'))?.focus({preventScroll:true});
      projectReturnFocus=null;
    }
    return view==='dock'?card.querySelector('.album-front')
      : view==='detail'?$('.detail-media > .visual'):workCards[workIndex]?.firstElementChild;
  }
  if(reduced.matches||document.hidden){update();return}
  if(typeof document.startViewTransition!=='function'){
    flowFallback(update(),sourceRect,view);
    return;
  }
  root.classList.add('album-flow');
  if(sourceRect)from.classList.add('album-flow-art');
  let to=null;
  const transition=archiveTransition=document.startViewTransition(()=>{
    if(token!==flowVersion)return;
    to=update();
    from?.classList.remove('album-flow-art');
    if(sourceRect&&visibleArtwork(to))to.classList.add('album-flow-art');
  });
  transition.ready.catch(()=>{
    if(token===flowVersion)flowFallback(to,sourceRect,view);
  });
  transition.finished.finally(()=>{
    if(archiveTransition!==transition)return;
    to?.classList.remove('album-flow-art');
    from?.classList.remove('album-flow-art');
    archiveTransition=null;root.classList.remove('album-flow');
  }).catch(()=>{});
}
// Auto-advance only the current, visible surface. Direct input always gets priority.
const firstTips=new Set();
let shownTip=null,tipTimer=0;
function rememberTip(key){
  if(firstTips.has(key))return false;
  firstTips.add(key);
  try{
    const storageKey='archive-first-tip-'+key;
    if(localStorage.getItem(storageKey))return false;
    localStorage.setItem(storageKey,'1');
  }catch{} // Private browsing still gets a once-per-page hint.
  return true;
}
function hideTip(){
  clearTimeout(tipTimer);
  if(shownTip)shownTip.hidden=true;
  shownTip=null;
}
function showTip(key,selector){
  if(!rememberTip(key))return;
  hideTip();
  shownTip=$(selector);
  shownTip.hidden=false;
  tipTimer=setTimeout(hideTip,6400);
}
const playButtons={dock:$('#album-autoplay'),work:$('#work-autoplay')};
for(const button of Object.values(playButtons))button.lang='ko';
const playOverrides={dock:null,work:null};
const heldPointer=new Set();
let heldTouch=false;
function playSurface(){
  if(activeRoute==='album'&&currentWorks.length>1)return 'work';
  if(!home.hidden&&dockReady&&N>1)return 'dock';
  return null;
}
const enabled=surface=>playOverrides[surface]??!reduced.matches;
function isKeyboardReading(){
  const active=document.activeElement;
  return active?.matches(':focus-visible:not(.archive-autoplay-toggle)')&&
    !!active.closest('.album-card,.dial-knob,.work-card,.work-actions');
}
const autoplay=window.archiveAutoplay.create({
  delay:()=>playSurface()==='dock'?2000:5000,
  allowed:()=>{
    const surface=playSurface();
    return !!surface&&!document.hidden&&enabled(surface)&&!heldPointer.size&&!heldTouch&&!isKeyboardReading();
  },
  busy:()=>document.documentElement.classList.contains('album-flow')||
    (playSurface()==='dock'
      ? !!drag||albumDial.turning()||Math.abs(phase-targetPhase)>.001
      : !!workDrag||Math.abs(workPosition-workTarget)>.002),
  advance:()=>{
    if(playSurface()==='dock'){
      const n=window.archiveAutoplay.next(Math.round(targetPhase),N,true);
      if(n===null)return false;
      hoverX=null;revealFromDial=true;targetPhase=n;
      if(n===0){
        // Keep one card per album: reset to the first stop without sweeping through every album.
        phase=0;phaseV=0;
        if(!reduced.matches)rail.animate?.([{opacity:.58},{opacity:1}],{duration:230,easing:'ease-out'});
      }
      wakeDock();
      return true;
    }
    const n=window.archiveAutoplay.next(Math.round(workTarget),currentWorks.length,false);
    if(n===null)return false;
    gotoWork(n);
    return n<currentWorks.length-1;
  }
});
function syncAutoplay(){
  const surface=playSurface();
  // Show the controls as soon as their respective reel is available.
  playButtons.dock.hidden=N<2;
  playButtons.work.hidden=activeRoute!=='album'||currentWorks.length<2;
  for(const [name,button] of Object.entries(playButtons)){
    button.textContent=enabled(name)?'자동 넘김 끄기':'자동 넘김 켜기';
  }
  if(!document.hidden){
    if(surface==='dock')showTip('dial','#first-dial-tip');
    else if(surface==='work'&&nativeMobile)showTip('work-mobile','#first-work-tip');
  }
  autoplay.restart();
}
for(const [name,button] of Object.entries(playButtons)){
  button.addEventListener('click',()=>{
    playOverrides[name]=!enabled(name);
    syncAutoplay();
  });
}
if(typeof IntersectionObserver==='function'){
  new IntersectionObserver(([entry])=>{
    dockReady=entry.isIntersecting&&entry.intersectionRatio>=.65;
    if(!dockReady&&shownTip===$('#first-dial-tip'))hideTip();
    syncAutoplay();
  },{threshold:[0,.65]}).observe($('#album-dial'));
}else dockReady=true;
const passiveCapture={capture:true,passive:true};
const activeInput=()=>{if(playSurface())autoplay.restart()};
addEventListener('pointerdown',e=>{if(playSurface()&&e.button===0){heldPointer.add(e.pointerId);autoplay.stop()}},passiveCapture);
for(const type of ['pointerup','pointercancel']){
  addEventListener(type,e=>{if(heldPointer.delete(e.pointerId))activeInput()},passiveCapture);
}
addEventListener('touchstart',()=>{if(playSurface()){heldTouch=true;autoplay.stop()}},passiveCapture);
for(const type of ['touchend','touchcancel']){
  addEventListener(type,e=>{if(!e.touches.length&&heldTouch){heldTouch=false;activeInput()}},passiveCapture);
}
addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&e.target.closest?.('#dock-zone,#album-dial,#work-stage'))activeInput();
},passiveCapture);
for(const type of ['wheel','keydown','scroll'])addEventListener(type,activeInput,passiveCapture);
document.addEventListener('focusin',activeInput);
document.addEventListener('focusout',()=>queueMicrotask(activeInput));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){heldPointer.clear();heldTouch=false;hideTip()}
  syncAutoplay();
});
addEventListener('blur',()=>{heldPointer.clear();heldTouch=false;autoplay.stop()});
addEventListener('focus',syncAutoplay);
function onReducedChange(){
  playOverrides.dock=playOverrides.work=null;
  syncAutoplay();
}
if(reduced.addEventListener)reduced.addEventListener('change',onReducedChange);
else if(reduced.addListener)reduced.addListener(onReducedChange);
function route(options){
  hideTip();
  renderRoute(options);
  syncAutoplay();
}
$('.intro-link').addEventListener('click',e=>{e.preventDefault();history.pushState(null,'','#albums');activeRoute='albums';snapHome(Math.max(0,albumSection.offsetTop-(nativeMobile?68:0)))});
addEventListener('keydown',e=>{if(e.key==='Escape'&&home.hidden&&!e.defaultPrevented)location.hash=activeRoute==='project'?projectBack.slice(1):'albums'});addEventListener('hashchange',handleRoute);route();
// Type only while the landing title is visible; leave a stable accessible heading.
(function initTitleTypewriter(){
 const title=$('.type-title'),node=$('#type-title-text'),size=$('.type-title-size'),intro=$('#intro');
 const phrases=["Things I've made.","Chae Min Seok"];
 let phrase=0,count=0,mode='type',timer=0,visible=false;
 function stop(){clearTimeout(timer);timer=0;title.classList.remove('is-active','is-holding')}
 function allowed(){return visible&&!home.hidden&&!document.hidden&&!reduced.matches}
 function schedule(ms){timer=setTimeout(tick,ms)}
 function paint(){if(size.textContent!==phrases[phrase])size.textContent=phrases[phrase];node.textContent=phrases[phrase].slice(0,count);title.classList.toggle('is-holding',mode==='hold')}
 function tick(){
  timer=0;if(!allowed()){stop();return}
  if(mode==='type'){
   count++;if(count>=phrases[phrase].length){count=phrases[phrase].length;mode='hold';paint();schedule(3000);return}
   paint();schedule(80);return;
  }
  if(mode==='hold')mode='erase';
  if(mode==='erase'){
   count=Math.max(0,count-1);paint();
   if(count===0){phrase=(phrase+1)%phrases.length;mode='type';schedule(180)}else schedule(45);
  }
 }
 function sync(){
  intro.classList.toggle('is-explore-visible',allowed());
  if(reduced.matches){stop();size.textContent=phrases[0];node.textContent=phrases[0];phrase=0;count=0;mode='type';return}
  if(!allowed()){stop();return}
  if(timer)return;
  title.classList.add('is-active');paint();schedule(mode==='hold'?3000:mode==='erase'?45:100);
 }
 if(typeof IntersectionObserver==='function'){
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()},{threshold:.15}).observe(intro);
 }else{visible=true;sync()}
 document.addEventListener('visibilitychange',sync);addEventListener('hashchange',sync);
 if(reduced.addEventListener)reduced.addEventListener('change',sync);else if(reduced.addListener)reduced.addListener(sync);
})();

const scrollRail=$('#scroll-rail');document.documentElement.classList.toggle('has-scroll-rail',!nativeMobile);let railFrame=0,railTimer=0,scrollDrag=null;
function updateRail(){railFrame=0;if(nativeMobile||activeRoute==='album'){scrollRail.hidden=true;return}const doc=document.documentElement,max=Math.max(0,doc.scrollHeight-innerHeight);scrollRail.hidden=max<3;if(max<3)return;const h=scrollRail.clientHeight,thumb=Math.min(h,Math.max(24,Math.min(50,h*innerHeight/doc.scrollHeight))),y=Math.max(0,Math.min(h-thumb,scrollY/max*(h-thumb)));scrollRail.style.setProperty('--thumb-h',thumb+'px');scrollRail.style.setProperty('--thumb-y',y+'px');scrollRail.setAttribute('aria-valuenow',Math.round(scrollY/max*100));scrollRail.setAttribute('aria-controls',activeRoute==='album'?'album-page':activeRoute==='project'?'detail-page':activeRoute==='index'?'index-page':activeRoute==='about'?'about-page':'home-page')}
function scheduleRail(){if(nativeMobile){scrollRail.hidden=true;return}if(!railFrame)railFrame=requestAnimationFrame(updateRail)}
addEventListener('scroll',()=>{if(nativeMobile)return;scheduleRail();scrollRail.classList.add('scrolling');clearTimeout(railTimer);railTimer=setTimeout(()=>scrollRail.classList.remove('scrolling'),450)},{passive:true});addEventListener('resize',scheduleRail);addEventListener('hashchange',scheduleRail);if(typeof ResizeObserver==='function')new ResizeObserver(scheduleRail).observe(document.body);
function railMove(e){const rect=scrollRail.getBoundingClientRect(),thumb=scrollRail.querySelector('.scroll-thumb').offsetHeight,max=document.documentElement.scrollHeight-innerHeight;window.scrollTo({top:Math.max(0,Math.min(1,(e.clientY-rect.top-thumb/2)/Math.max(1,rect.height-thumb)))*max,behavior:'instant'})}
scrollRail.addEventListener('pointerdown',e=>{if(nativeMobile||e.button!==0)return;scrollDrag=e.pointerId;scrollRail.setPointerCapture(e.pointerId);railMove(e);e.preventDefault()});scrollRail.addEventListener('pointermove',e=>{if(scrollDrag===e.pointerId)railMove(e)});scrollRail.addEventListener('lostpointercapture',()=>scrollDrag=null);scrollRail.addEventListener('keydown',e=>{let dest;switch(e.key){case 'ArrowUp':dest=scrollY-80;break;case 'ArrowDown':dest=scrollY+80;break;case 'PageUp':dest=scrollY-innerHeight;break;case 'PageDown':dest=scrollY+innerHeight;break;case 'Home':dest=0;break;case 'End':dest=document.documentElement.scrollHeight;break;default:return}e.preventDefault();window.scrollTo({top:dest,behavior:reduced.matches?'instant':'smooth'})});scheduleRail();
function syncMobileMode(){
  const next=mobileMedia.matches;if(next===nativeMobile)return;
  nativeMobile=next;document.documentElement.classList.toggle('native-mobile',nativeMobile);document.documentElement.classList.toggle('has-scroll-rail',!nativeMobile);
  drag=null;hoverX=null;zone.classList.remove('dragging');suppressUntil=0;homeSnapUntil=0;scrollDrag=null;
  if(dockRAF){cancelAnimationFrame(dockRAF);dockRAF=0}if(workRAF){cancelAnimationFrame(workRAF);workRAF=0}
  phase=targetPhase=boundAlbum(Math.round(phase));phaseV=0;dockInfoIndex=-2;if(nativeMobile)scrollRail.hidden=true;measureDock();wakeDock();
  if(activeRoute==='album'&&currentAlbum){const index=Math.max(0,workIndex);drawAlbum(currentAlbum,index)}
  else if(activeRoute==='albums'){window.scrollTo({top:Math.max(0,albumSection.offsetTop-(nativeMobile?68:0)),behavior:'auto'});}
  scheduleRail();syncAutoplay();
}
if(typeof mobileMedia.addEventListener==='function')mobileMedia.addEventListener('change',syncMobileMode);else if(typeof mobileMedia.addListener==='function')mobileMedia.addListener(syncMobileMode);

})().catch(error=>{
  console.error('Archive startup failed',error);
  const box=document.getElementById('archive-status');
  if(box){box.querySelector('span').textContent='페이지를 시작하지 못했습니다. 다시 불러와 주세요.';box.hidden=false;}
});
