"use strict";
const $=id=>document.getElementById(id);
const albums=["3d","film","web","popup"];
const names={"3d":"3D Animation",film:"Film & Video",web:"Website",popup:"Pop-up Contents",other:"기타"};
let token="",projects=[],revision="",current=null,busy=false;
const apiBase="./api/archive/";
function status(message,error=false){$("status").textContent=message;$("status").classList.toggle("error",error);}
async function api(path,{method="GET",body,contentType}={}){
  const headers={Authorization:"Bearer "+token};
  if(contentType)headers["Content-Type"]=contentType;
  const response=await fetch(apiBase+path,{method,headers,body,cache:"no-store",credentials:"same-origin",redirect:"error"});
  let data;
  try{data=await response.json();}catch{throw Error("Cloudflare API에 연결할 수 없습니다. Pages Functions와 R2 설정을 확인하세요.");}
  if(!response.ok)throw Error(data.error||"HTTP "+response.status);
  return data;
}
function jsonRequest(path,method,data){return api(path,{method,body:JSON.stringify(data),contentType:"application/json"});}
function category(p){return p.categories.find(c=>albums.includes(c))||"other";}
function draw(){
  const list=$("list"),f=$("filter").value;
  const rows=projects.filter(p=>!f||(f==="other"?category(p)==="other":p.categories.includes(f)));
  list.replaceChildren();$("count").textContent="("+rows.length+")";
  for(const p of rows){
    const b=document.createElement("button");b.type="button";b.className="entry";b.setAttribute("aria-current",String(current?.id===p.id));
    const title=document.createElement("strong");title.textContent=p.title;const meta=document.createElement("small");meta.textContent=(names[category(p)]||"기타")+(p.year?" · "+p.year:"");
    b.append(title,meta);b.onclick=()=>{if(!busy)select(p);};list.append(b);
  }
}
function setBusy(value){
  busy=value;for(const b of document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#logout"))b.disabled=value;
}
function safeImage(value){
  if(!value)return "";
  if(/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(value))return value;
  try{const u=new URL(value,location.href);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}
}
function select(p){
  current=p?structuredClone(p):{id:crypto.randomUUID(),title:"",categories:[$("filter").value&&albums.includes($("filter").value)?$("filter").value:"film"],kind:"film",label:"",year:"",text:"",url:"",video:"",cover:"",sections:[],draft:false,collection:"archive"};
  $("editor").hidden=false;$("editor-title").textContent=p?"Edit work":"New work";$("remove").hidden=!p;
  $("title").value=current.title;$("album").value=category(current);$("year").value=current.year||"";$("description").value=current.text||"";$("link").value=current.url||"";$("video-link").value=current.video||current.mediaPath||"";
  $("video-file").value="";$("image-file").value="";$("video-note").textContent=current.video||current.mediaPath?"기존 영상: "+(current.video||current.mediaPath):"MP4 또는 영상 링크를 선택하세요.";
  const cover=safeImage(current.cover);$("preview").hidden=!cover;if(cover)$("preview").src=cover;else $("preview").removeAttribute("src");
  $("progress").hidden=true;status("");draw();if(!p)$("title").focus();
}
async function refresh(){
  const result=await api("admin/projects");if(!Array.isArray(result.projects))throw Error("작품 목록을 불러올 수 없습니다.");
  projects=result.projects;revision=result.revision;const existing=projects.find(p=>p.id===current?.id);if(existing)select(existing);else{current=null;$("editor").hidden=true;$("editor-title").textContent="작품 선택";draw();}
}
$("login-form").onsubmit=async e=>{
  e.preventDefault();$("login-status").textContent="연결 중…";
  if(location.protocol!=="https:"||location.hostname.endsWith(".github.io")){$("login-status").textContent="Cloudflare Pages의 HTTPS 관리자 주소에서 로그인하세요. GitHub Pages에서는 인증 토큰을 전송하지 않습니다.";return;}
  token=$("token").value.trim();
  try{await refresh();$("login").hidden=true;$("workspace").hidden=false;$("logout").hidden=false;$("token").value="";$("login-status").textContent="";}
  catch(err){token="";$("login-status").textContent=err.message;}
};
$("logout").onclick=()=>{if(busy)return;token="";projects=[];current=null;revision="";$("workspace").hidden=true;$("logout").hidden=true;$("login").hidden=false;$("editor").hidden=true;$("list").replaceChildren();$("token").value="";};
$("filter").onchange=draw;
$("add").onclick=()=>select(null);
$("reload").onclick=async()=>{if(!confirm("저장하지 않은 수정 사항은 사라집니다. 새로 불러올까요?"))return;setBusy(true);try{await refresh();status("새로 불러왔습니다.");}catch(e){status(e.message,true);}finally{setBusy(false);}};
function progress(percent,message){$("progress").hidden=false;$("progress").value=percent;status(message);}
async function thumb(file){
  const url=URL.createObjectURL(file),v=document.createElement("video");v.preload="metadata";v.muted=true;v.playsInline=true;
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Thumbnail timeout")),12000);
      v.onerror=()=>{clearTimeout(timer);reject(Error("Video decoder unavailable"));};
      v.onloadeddata=()=>{const target=Number.isFinite(v.duration)?Math.min(Math.max(0,v.duration*.12),2):0;if(target>0.05){v.onseeked=()=>{clearTimeout(timer);resolve();};v.currentTime=target;}else{clearTimeout(timer);resolve();}};
      v.preload="auto";v.src=url;
    });
    if(!v.videoWidth||!v.videoHeight)return null;
    const scale=Math.min(1,1920/v.videoWidth,1080/v.videoHeight),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(v.videoWidth*scale));canvas.height=Math.max(1,Math.round(v.videoHeight*scale));canvas.getContext("2d").drawImage(v,0,0,canvas.width,canvas.height);
    return await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
  }catch{return null;}finally{v.pause();v.removeAttribute("src");v.load();URL.revokeObjectURL(url);}
}
async function uploadImage(file){
  if(file.size>10*1024*1024)throw Error("썸네일은 10MiB 이하로 선택하세요.");
  const data=await api("admin/image",{method:"POST",body:file,contentType:file.type});return data.url;
}
async function uploadVideo(file){
  if(!/\.mp4$/i.test(file.name))throw Error("MP4 파일을 선택하세요.");
  const init=await jsonRequest("admin/upload","POST",{size:file.size});
  const base="admin/upload/"+init.name+"?uploadId="+encodeURIComponent(init.uploadId);
  const parts=[];
  try{
    for(let offset=0,n=1;offset<file.size;offset+=init.partSize,n++){
      const chunk=file.slice(offset,Math.min(file.size,offset+init.partSize));
      progress(Math.floor(offset/file.size*100),"영상 업로드 중 · "+Math.floor(offset/file.size*100)+"% ("+(offset/1048576).toFixed(1)+" / "+(file.size/1048576).toFixed(1)+" MiB)");
      let result;
      for(let attempt=0;attempt<3;attempt++){try{result=await api(base+"&partNumber="+n,{method:"PUT",body:chunk,contentType:"application/octet-stream"});break;}catch(e){if(attempt===2)throw e;await new Promise(r=>setTimeout(r,700*(attempt+1)));}}
      parts.push(result);
    }
    progress(99,"원본 영상 파일 저장 중…");const done=await jsonRequest(base,"POST",{parts});
    if(done.size!==file.size)throw Error("원본과 저장된 파일 크기가 다릅니다. 게시를 중단합니다.");
    return done.url;
  }catch(e){try{await api(base,{method:"DELETE"});}catch{}throw e;}
}
function validateLink(value){if(!value)return "";if(/^(?:https?:\/\/|api\/archive\/media\/|assets\/videos\/|ilsan-v113\.html$)/i.test(value))return value;throw Error("링크는 https:// 주소 또는 기존 저장 경로를 입력하세요.");}
async function saveManifest(next){
  const result=await jsonRequest("admin/projects","PUT",{projects:next,revision});projects=next;revision=result.revision;
}
$("video-file").onchange=()=>{const f=$("video-file").files[0];$("video-note").textContent=f?f.name+" · "+(f.size/1048576).toFixed(1)+" MiB":"선택하지 않으면 기존 영상을 유지합니다.";};
$("editor").onsubmit=async e=>{
  e.preventDefault();if(!current||busy)return;
  const p=structuredClone(current),oldAlbum=category(p),album=$("album").value,videoFile=$("video-file").files[0],imageFile=$("image-file").files[0];
  p.title=$("title").value.trim();p.text=$("description").value;p.year=$("year").value.trim();
  if(!p.title){status("작품 제목을 입력하세요.",true);return;}
  try{p.url=validateLink($("link").value.trim());p.video=validateLink($("video-link").value.trim());}catch(err){status(err.message,true);return;}
  if(album!==oldAlbum&&album!=="other"){p.categories=[album,...p.categories.filter(c=>!albums.includes(c))];p.label=names[album];}
  if(!p.label)p.label=names[album]||"Work";
  setBusy(true);status("작품 저장 준비 중…");
  try{
    if(videoFile){
      const autoThumb=imageFile?null:await thumb(videoFile);
      p.video=await uploadVideo(videoFile);p.kind="film";p.localVideo=false;p.youtube=false;delete p.mediaData;delete p.mediaPath;delete p.embeddable;
      if(p.url&&/youtu(?:\.be|be\.com)/i.test(p.url))p.url="";
      if(autoThumb){p.cover=await uploadImage(autoThumb);p.coverSource="Video frame";}
      else if(!imageFile){p.cover="";p.coverSource="";}
    }else if(p.video!==current.video&&p.video!==current.mediaPath){
      p.localVideo=false;delete p.mediaPath;delete p.mediaData;delete p.embeddable;p.youtube=/youtu(?:\.be|be\.com)/i.test(p.video);
      if(p.video)p.kind="film";
    }
    if(!projects.some(x=>x.id===p.id)&&!p.video)p.kind=album==="web"?"web":"visual";
    if(imageFile){status("썸네일 업로드 중…");p.cover=await uploadImage(imageFile);p.coverSource="Custom thumbnail";}
    // Preserve old description, sections, project IDs and all other unchanged fields.
    const i=projects.findIndex(x=>x.id===p.id),next=projects.slice();if(i<0)next.push(p);else next[i]=p;
    await saveManifest(next);select(p);progress(100,"저장 및 게시 완료. 공개 웹사이트를 새로고침하면 확인할 수 있습니다.");
  }catch(err){status("저장하지 못했습니다. "+err.message+" 이미 업로드된 원본은 R2에 보존될 수 있습니다.",true);}finally{setBusy(false);}
};
$("remove").onclick=async()=>{
  if(!current||busy||!confirm("이 작품을 공개 목록에서 삭제할까요? 영상 원본은 삭제하지 않습니다."))return;
  setBusy(true);try{await saveManifest(projects.filter(p=>p.id!==current.id));current=null;$("editor").hidden=true;$("editor-title").textContent="작품이 삭제되었습니다.";draw();}catch(e){status(e.message,true);}finally{setBusy(false);}
};
