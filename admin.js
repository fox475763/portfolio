"use strict";
const $=id=>document.getElementById(id);
const albums=["3d","film","web","popup"];
const names={"3d":"3D Animation",film:"Film & Video",web:"Website",popup:"Pop-up Contents",other:"기타"};
let token="",projects=[],revision="",current=null,busy=false,dirty=false;
function youtubeId(value){
  if(typeof value!=="string")return "";
  const m=/^https:\/\/(youtu\.be|www\.youtu\.be|youtube\.com|www\.youtube\.com|m\.youtube\.com|www\.youtube-nocookie\.com|youtube-nocookie\.com)(\/[^?#\s]*)(?:\?([^#\s]*))?(?:#[^\s]*)?$/i.exec(value.trim());
  if(!m)return "";
  const host=m[1].toLowerCase(),path=m[2],query=m[3]||"";
  let id="";
  if(host==="youtu.be"||host==="www.youtu.be")id=path.split("/")[1];
  else if(path==="/watch")id=query.match(/(?:^|&)v=([\w-]{11})(?:&|$)/)?.[1];
  else id=path.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1];
  return /^[\w-]{11}$/.test(id||"")?id:"";
}

function status(message,error=false){$("status").textContent=message;$("status").classList.toggle("error",error);}
async function api(path,{method="GET",body,contentType}={}){
  const headers={Authorization:"Bearer "+token};if(contentType)headers["Content-Type"]=contentType;
  const response=await fetch("./api/archive/"+path,{method,headers,body,cache:"no-store",credentials:"same-origin",redirect:"error"});
  let data;try{data=await response.json();}catch{throw Error("Cloudflare 관리자 API에 연결할 수 없습니다. 최신 배포를 확인하세요.");}
  if(!response.ok)throw Error(data.error||"HTTP "+response.status);return data;
}
function category(p){return p.categories.find(c=>albums.includes(c))||"other";}
function draw(){
  const list=$("list"),f=$("filter").value;
  const rows=projects.filter(p=>!f||(f==="other"?category(p)==="other":p.categories.includes(f)));
  list.replaceChildren();$("count").textContent="("+rows.length+")";
  for(const p of rows){
    const b=document.createElement("button");b.type="button";b.className="entry";b.setAttribute("aria-current",String(current?.id===p.id));
    const title=document.createElement("strong");title.textContent=p.title;const meta=document.createElement("small");
    meta.textContent=(names[category(p)]||"기타")+(p.year?" · "+p.year:"")+(p.draft?" · 비공개":"");
    b.append(title,meta);b.onclick=()=>{if(!busy&&canLeave())select(p);};list.append(b);
  }
}
function setBusy(value){busy=value;for(const b of document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#logout"))b.disabled=value;}
function canLeave(){return !dirty||confirm("저장하지 않은 변경 사항을 취소할까요?");}
function safeImage(value){
  if(!value)return "";
  if(/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(value))return value;
  try{const u=new URL(value,location.href);return u.protocol==="https:"?u.href:"";}catch{return "";}
}
function standardThumb(value){return /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:maxresdefault|hq720|sddefault|hqdefault|mqdefault|default)\.jpg$/i.test(value||"");}
function showPreview(){
  if(!current)return;
  const value=$("video-link").value.trim(),id=youtubeId(value),custom=$("cover-link").value.trim();
  const oldId=youtubeId(current.video),oldCover=current.cover||"";
  const preserved=!standardThumb(oldCover)&&(!id||oldId===id||!oldId)?oldCover:"";
  const url=safeImage(custom)||(id?"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg":safeImage(preserved));
  const preview=$("preview");preview.hidden=!url;preview.onerror=()=>{preview.hidden=true;};
  if(url){preview.hidden=false;preview.src=url;}else preview.removeAttribute("src");
  $("video-note").textContent=value&&!id?"유효한 YouTube 공유 링크를 입력하세요.":id?"YouTube 영상 연결 · 썸네일 자동 적용":"영상 없는 작품은 링크를 비워 두세요.";
}
function select(p){
  current=p?structuredClone(p):{id:crypto.randomUUID(),title:"",categories:[$("filter").value&&albums.includes($("filter").value)?$("filter").value:$("filter").value==="other"?"interactive":"film"],kind:"film",label:"",year:"",text:"",url:"",video:"",cover:"",sections:[],draft:false,collection:"archive"};
  $("editor").hidden=false;$("editor-title").textContent=p?"Edit work":"New work";$("remove").hidden=!p;
  $("title").value=current.title;$("album").value=category(current);$("year").value=current.year||"";$("description").value=current.text||"";
  $("video-link").value=current.video||current.mediaPath||"";
  $("link").value=youtubeId(current.url)&&youtubeId(current.url)===youtubeId(current.video)?"":current.url||"";
  $("label").value=current.label||"";$("tools").value=current.tools||"";$("visibility").value=current.draft?"draft":"public";
  $("cover-link").value=/^https:\/\//i.test(current.cover||"")&&!standardThumb(current.cover)?current.cover:"";
  showPreview();dirty=false;status("");draw();if(!p)$("title").focus();
}
async function refresh(){
  const result=await api("admin/projects");if(!Array.isArray(result.projects))throw Error("작품 목록을 불러올 수 없습니다.");
  projects=result.projects;revision=result.revision;
  const existing=projects.find(p=>p.id===current?.id);if(existing)select(existing);else{current=null;dirty=false;$("editor").hidden=true;$("editor-title").textContent="작품 선택";draw();}
}
$("login-form").onsubmit=async e=>{
  e.preventDefault();$("login-status").textContent="연결 중…";
  if(location.protocol!=="https:"||location.hostname.endsWith(".github.io")){$("login-status").textContent="Cloudflare Pages의 HTTPS 관리자 주소에서 로그인하세요.";return;}
  token=$("token").value.trim();
  const button=$("login-form").querySelector("button");button.disabled=true;
  try{await refresh();$("login").hidden=true;$("workspace").hidden=false;$("logout").hidden=false;$("token").value="";$("login-status").textContent="";}
  catch(err){token="";$("login-status").textContent=err.message;}
  finally{button.disabled=false;}
};
$("logout").onclick=()=>{if(busy||!canLeave())return;token="";projects=[];current=null;revision="";dirty=false;$("workspace").hidden=true;$("logout").hidden=true;$("login").hidden=false;$("editor").hidden=true;$("list").replaceChildren();$("token").value="";};
$("filter").onchange=draw;
$("add").onclick=()=>{if(canLeave())select(null);};
$("reload").onclick=async()=>{if(!canLeave())return;setBusy(true);try{await refresh();status("새로 불러왔습니다.");}catch(e){status(e.message,true);}finally{setBusy(false);}};
$("editor").addEventListener("input",()=>{dirty=true;});
$("video-link").addEventListener("input",showPreview);$("cover-link").addEventListener("input",showPreview);
addEventListener("beforeunload",e=>{if(dirty||busy){e.preventDefault();e.returnValue="";}});
function websiteLink(value){if(!value||value==="ilsan-v113.html")return value;try{const u=new URL(value);if(["https:","http:"].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}throw Error("외부 웹사이트 주소는 http:// 또는 https://로 입력하세요.");}
function imageLink(value){if(!value)return "";try{const u=new URL(value);if(u.protocol==="https:"&&!u.username&&!u.password)return u.href;}catch{}throw Error("썸네일 주소는 https://로 입력하세요.");}
async function saveManifest(next){
  const result=await api("admin/projects",{method:"PUT",body:JSON.stringify({projects:next,revision}),contentType:"application/json"});projects=next;revision=result.revision;dirty=false;
}
$("editor").onsubmit=async e=>{
  e.preventDefault();if(!current||busy)return;
  const p=structuredClone(current),oldAlbum=category(p),album=$("album").value,video=$("video-link").value.trim(),id=youtubeId(video),oldId=youtubeId(p.video),existing=projects.some(x=>x.id===p.id);
  p.title=$("title").value.trim();p.text=$("description").value;p.year=$("year").value.trim();p.label=$("label").value.trim();p.tools=$("tools").value.trim();p.draft=$("visibility").value==="draft";
  if(!p.title){status("작품 제목을 입력하세요.",true);return;}
  if(video&&!id){status("YouTube 영상 공유 링크를 입력하세요.",true);return;}
  try{
    const external=websiteLink($("link").value.trim()),custom=imageLink($("cover-link").value.trim());
    p.video=id?"https://www.youtube.com/watch?v="+id:"";
    p.url=external||(id&&(!current.url||youtubeId(current.url)===oldId)?"https://www.youtube.com/watch?v="+id:"");
    p.youtube=!!id;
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
    setBusy(true);status("저장 중…");
    const i=projects.findIndex(x=>x.id===p.id),next=projects.slice();if(i<0)next.push(p);else next[i]=p;
    await saveManifest(next);select(p);status("저장 완료. 공개 웹사이트를 새로고침하면 확인할 수 있습니다.");
  }catch(err){status("저장하지 못했습니다. "+err.message,true);}finally{setBusy(false);}
};
$("remove").onclick=async()=>{
  if(!current||busy||!confirm("이 작품을 포트폴리오 목록에서 삭제할까요? YouTube 원본은 삭제되지 않습니다."))return;
  setBusy(true);try{await saveManifest(projects.filter(p=>p.id!==current.id));current=null;$("editor").hidden=true;$("editor-title").textContent="작품이 삭제되었습니다.";draw();}catch(e){status(e.message,true);}finally{setBusy(false);}
};
