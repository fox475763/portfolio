"use strict";
const $=id=>document.getElementById(id);
const albums=["3d","film","web","popup"];
const names={"3d":"3D Animation",film:"Film & Video",web:"Website",popup:"Pop-up Contents",other:"기타"};
const rawUrl="https://raw.githubusercontent.com/fox475763/portfolio/main/works.json";
let works=[],original=[],base="",current=null,dirty=false,changed=false,loaded=false,source="site";
function youtubeId(value){
  if(typeof value!=="string")return "";
  try{
    const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.port)return "";
    let id="";
    if(["youtu.be","www.youtu.be"].includes(u.hostname))id=u.pathname.split("/")[1];
    else if(["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com","youtube-nocookie.com"].includes(u.hostname))id=u.pathname==="/watch"?u.searchParams.get("v"):u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
    return /^[\w-]{11}$/.test(id||"")?id:"";
  }catch{return "";}
}
function ytLink(id){return id?"https://www.youtube.com/watch?v="+id:"";}
function standardThumb(value){return /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:maxresdefault|hq720|sddefault|hqdefault|mqdefault|default)\.jpg$/i.test(value||"");}
function status(message,error=false){$("status").textContent=message;$("status").classList.toggle("error",error);}
function notice(message){$("notice").textContent=message;}
function category(p){return p.categories.find(c=>albums.includes(c))||"other";}
function safeImage(value){
  if(!value)return "";
  if(/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(value))return value;
  try{const u=new URL(value,location.href);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}
}
function validCatalog(data){
  return Array.isArray(data)&&new Set(data.map(p=>p?.id)).size===data.length&&data.every(p=>p&&typeof p.id==="string"&&typeof p.title==="string"&&Array.isArray(p.categories)&&p.categories.every(c=>typeof c==="string")&&(!p.video||youtubeId(p.video)));
}
async function getCatalog(url){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{const res=await fetch(url,{cache:"no-store",signal:controller.signal});if(!res.ok)throw Error("HTTP "+res.status);const data=await res.json();if(!validCatalog(data))throw Error("Invalid works.json");return data;}finally{clearTimeout(timer);}
}
async function latest(){return getCatalog(rawUrl+"?t="+Date.now());}
function serialize(){return JSON.stringify(works,null,2)+"\n";}
function canLeave(){return !dirty||confirm("현재 작품의 적용하지 않은 수정 사항을 취소할까요?");}
function draw(){
  const list=$("list"),f=$("filter").value;list.replaceChildren();
  const rows=works.filter(p=>!f||(f==="other"?category(p)==="other":p.categories.includes(f)));
  $("count").textContent="("+rows.length+")";
  for(const p of rows){
    const b=document.createElement("button");b.type="button";b.className="entry";b.setAttribute("aria-current",String(current?.id===p.id));
    const title=document.createElement("strong");title.textContent=p.title;const meta=document.createElement("small");meta.textContent=(names[category(p)]||"기타")+(p.year?" · "+p.year:"")+(p.draft?" · 숨김":"");
    b.append(title,meta);b.onclick=()=>{if(canLeave())select(p);};list.append(b);
  }
}
function showPreview(){
  if(!current)return;
  const value=$("video-link").value.trim(),id=youtubeId(value),custom=$("cover-link").value.trim();
  const oldId=youtubeId(current.video),oldCover=current.cover===undefined?original.find(p=>p.id===current.id)?.cover:current.cover;
  const retained=!standardThumb(oldCover)&&(!id||oldId===id)?safeImage(oldCover):"";
  const url=safeImage(custom)||retained||(id?"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg":"");
  const preview=$("preview");preview.hidden=!url;preview.onerror=()=>{preview.hidden=true;};
  if(url){preview.hidden=false;preview.src=url;}else preview.removeAttribute("src");
  $("video-note").textContent=value&&!id?"올바른 YouTube 공유 링크를 입력하세요.":id?"YouTube 연결 · 썸네일 자동 적용":"영상이 없는 작품은 비워 두세요.";
}
function select(p){
  const f=$("filter").value;
  current=p?structuredClone(p):{id:crypto.randomUUID(),title:"",categories:[albums.includes(f)?f:f==="other"?"interactive":"film"],kind:"film",label:"",year:"",text:"",url:"",video:"",cover:"",sections:[],draft:false,collection:"archive"};
  $("editor").hidden=false;$("editor-title").textContent=p?"작품 수정":"새 작품";$("remove").hidden=!p;
  $("title").value=current.title;$("album").value=category(current);$("year").value=current.year||"";$("description").value=current.text||"";
  $("video-link").value=current.video||"";$("link").value=youtubeId(current.url)&&youtubeId(current.url)===youtubeId(current.video)?"":current.url||"";
  $("label").value=current.label||"";$("tools").value=current.tools||"";$("visibility").value=current.draft?"draft":"public";
  $("cover-link").value=/^https:\/\//i.test(current.cover||"")&&!standardThumb(current.cover)?current.cover:"";
  dirty=false;showPreview();status("");draw();if(!p)$("title").focus();
}
function markChanged(){changed=JSON.stringify(works)!==base;$("output").hidden=true;notice(changed?"편집 목록에 반영되었습니다. 위의 작품 데이터 복사 버튼으로 GitHub에 저장하세요.":"현재 목록은 불러온 데이터와 같습니다.");}
async function refresh(){
  $("copy").disabled=true;$("download").disabled=true;notice("최신 작품 불러오는 중…");
  try{
    let data;
    try{data=await latest();source="github";}catch{data=await getCatalog("./works.json");source="site";}
    works=data;base=JSON.stringify(data);loaded=true;dirty=false;changed=false;current=null;
    $("workspace").hidden=false;$("editor").hidden=true;$("editor-title").textContent="작품 선택";$("output").hidden=true;
    try{const r=await fetch("./archive-seed.json");if(r.ok)original=await r.json();}catch{}
    draw();$("copy").disabled=false;$("download").disabled=false;
    notice(source==="github"?"GitHub 최신 작품 "+works.length+"개를 불러왔습니다.":"배포된 사이트에서 작품 "+works.length+"개를 불러왔습니다. GitHub 최신 파일과 다른지 저장 전 확인하세요.");
  }catch(e){notice("작품을 불러오지 못했습니다. Cloudflare 최신 배포를 확인하거나 GitHub 편집을 직접 열어 주세요.");}
}
$("filter").onchange=draw;$("add").onclick=()=>{if(canLeave())select(null);};
$("reload").onclick=()=>{if((dirty||changed)&&!confirm("편집 목록을 버리고 최신 작품을 다시 불러올까요?"))return;refresh();};
$("editor").addEventListener("input",()=>{dirty=true;});
$("video-link").addEventListener("input",showPreview);$("cover-link").addEventListener("input",showPreview);
addEventListener("beforeunload",e=>{if(dirty||changed){e.preventDefault();e.returnValue="";}});
function webLink(v,image=false){
  if(!v||(!image&&v==="ilsan-v113.html"))return v;
  try{const u=new URL(v);if((image?u.protocol==="https:":["https:","http:"].includes(u.protocol))&&!u.username&&!u.password)return u.href;}catch{}
  throw Error(image?"썸네일은 https:// 이미지 주소를 입력하세요.":"웹사이트는 http:// 또는 https:// 주소를 입력하세요.");
}
function apply(){
  if(!current)return true;
  const p=structuredClone(current),oldAlbum=category(p),album=$("album").value,video=$("video-link").value.trim(),id=youtubeId(video),oldId=youtubeId(p.video),existing=works.some(x=>x.id===p.id);
  p.title=$("title").value.trim();p.text=$("description").value;p.year=$("year").value.trim();p.label=$("label").value.trim();p.tools=$("tools").value.trim();p.draft=$("visibility").value==="draft";
  if(!p.title){status("제목을 입력하세요.",true);$("title").focus();return false;}
  if(video&&!id){status("YouTube 공유 링크를 입력하세요.",true);return false;}
  try{
    const external=webLink($("link").value.trim()),custom=webLink($("cover-link").value.trim(),true);
    p.video=ytLink(id);p.url=external||ytLink(id);p.youtube=!!id;
    if(id){
      if(id!==oldId){p.embeddable=true;p.published="";}
      if(!existing||p.kind==="visual")p.kind="film";
      if(custom){p.cover=custom;p.coverSource="Custom thumbnail";}
      else if(id!==oldId||standardThumb(p.cover)||!p.cover){p.cover="https://i.ytimg.com/vi/"+id+"/maxresdefault.jpg";p.coverSource="YouTube thumbnail";}
    }else{
      delete p.embeddable;
      if(custom){p.cover=custom;p.coverSource="Custom thumbnail";}
      else if(standardThumb(p.cover)){p.cover="";p.coverSource="";}
      if(!existing)p.kind=album==="web"?"web":"visual";
    }
    delete p.mediaData;delete p.mediaPath;delete p.localVideo;
    if(album!==oldAlbum){p.categories=p.categories.filter(c=>!albums.includes(c));if(album!=="other")p.categories.unshift(album);if(!p.categories.length)p.categories=["interactive"];}
    if(!p.label)p.label=names[album]||"Work";
    const i=works.findIndex(x=>x.id===p.id);if(i<0)works.push(p);else works[i]=p;
    select(p);markChanged();status("편집 목록에 적용 완료. GitHub에 저장하면 공개됩니다.");return true;
  }catch(e){status(e.message,true);return false;}
}
$("editor").onsubmit=e=>{e.preventDefault();apply();};
$("remove").onclick=()=>{if(!current||!confirm("이 작품을 편집 목록에서 삭제할까요? YouTube 원본은 유지됩니다."))return;works=works.filter(p=>p.id!==current.id);current=null;dirty=false;$("editor").hidden=true;$("editor-title").textContent="작품 삭제됨";draw();markChanged();};
function prepare(){return loaded&&(!dirty||apply());}
$("copy").onclick=async()=>{
  if(!prepare())return;
  const text=serialize();$("output").value=text;$("output").hidden=false;$("output").focus();$("output").select();
  let copied=false;
  try{await navigator.clipboard.writeText(text);copied=true;}catch{try{copied=document.execCommand("copy");}catch{}}
  notice((copied?"복사 완료!":"선택된 데이터를 Ctrl+C로 복사하세요.")+" GitHub 편집 열기 → 편집기 안을 클릭 → Ctrl+A → Ctrl+V → Commit changes. 다른 곳에서 최신 파일을 수정했다면 먼저 목록을 다시 불러오세요.");
};
$("download").onclick=()=>{
  if(!prepare())return;
  const url=URL.createObjectURL(new Blob([serialize()],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="works.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice("works.json을 다운로드했습니다. GitHub에서 기존 works.json을 교체하거나 복사 방식으로 저장하세요.");
};
refresh();
