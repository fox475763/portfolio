"use strict";
const $=id=>document.getElementById(id);
const albums=["3d","film","web","popup"];
const names={"3d":"3D Animation",film:"Film & Video",web:"Website",popup:"Contents",other:"기타"};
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

const MAX_CATALOG_BYTES=20*1024*1024,MAX_CLIPBOARD_BYTES=750*1024,MAX_PHOTO_BYTES=300*1024;
let imageBusy=false,pendingCover;
function imageMessage(message,error=false){$("image-status").textContent=message;$("image-status").classList.toggle("error",error);}
function photoList(){return Array.isArray(current?.descriptionImages)?current.descriptionImages:[];}
function captionList(){
  if(!current)return [];
  const old=Array.isArray(current.descriptionImageCaptions)?current.descriptionImageCaptions:[];
  current.descriptionImageCaptions=photoList().map((_,i)=>typeof old[i]==="string"?old[i]:"");
  return current.descriptionImageCaptions;
}
function renderPhotos(){
  const root=$("description-images"),photos=photoList(),captions=captionList();root.replaceChildren();$("image-count").textContent=photos.length+"장";
  photos.forEach((value,i)=>{
    const card=document.createElement("div");card.className="description-photo";
    const img=document.createElement("img");img.alt="설명 사진 "+(i+1);img.loading="lazy";img.decoding="async";img.src=safeImage(value)||"";
    const controls=document.createElement("div");controls.className="description-photo-controls";
    function control(label,aria,action,disabled=false){const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-label",aria);b.disabled=disabled||imageBusy;b.onclick=()=>{if(!imageBusy&&current){action();dirty=true;renderPhotos();}};controls.append(b);}
    control("←","사진 "+(i+1)+" 앞으로",()=>{[photos[i-1],photos[i]]=[photos[i],photos[i-1]];[captions[i-1],captions[i]]=[captions[i],captions[i-1]];},i===0);
    control("→","사진 "+(i+1)+" 뒤로",()=>{[photos[i+1],photos[i]]=[photos[i],photos[i+1]];[captions[i+1],captions[i]]=[captions[i],captions[i+1]];},i===photos.length-1);
    control("삭제","사진 "+(i+1)+" 삭제",()=>{photos.splice(i,1);captions.splice(i,1);});
    const caption=document.createElement("textarea");caption.className="photo-caption";caption.placeholder="사진 설명 (선택)";caption.setAttribute("aria-label","사진 "+(i+1)+" 설명");caption.maxLength=2000;caption.value=captions[i]||"";caption.oninput=()=>{captions[i]=caption.value;dirty=true;};
    card.append(img,caption,controls);root.append(card);
  });
}
function catalogBytes(list){return new Blob([JSON.stringify(list,null,2)+"\n"]).size;}
function withPhotos(photos){
  const p={...current,descriptionImages:photos};
  return works.some(w=>w.id===p.id)?works.map(w=>w.id===p.id?p:w):[...works,p];
}
function appendPhoto(value){
  if(!current)return;
  const photos=[...photoList(),value];
  if(catalogBytes(withPhotos(photos))>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다. 사진 수를 줄이거나 이미지 주소로 추가해 주세요.");
  const captions=captionList();current.descriptionImages=photos;current.descriptionImageCaptions=[...captions,""];dirty=true;
}
function dataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("사진 읽기 실패"));reader.readAsDataURL(blob);});}
async function optimizePhoto(file){
  if(!/^(image\/jpeg|image\/png|image\/webp)$/.test(file.type)&&!(file.type===""&&/\.(jpe?g|png|webp)$/i.test(file.name)))throw Error("JPG, PNG, WebP 파일만 첨부할 수 있습니다.");
  if(!file.size||file.size>30*1024*1024)throw Error("사진 한 장은 30MiB 이하로 선택하세요.");
  const objectURL=URL.createObjectURL(file),img=new Image();
  try{
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("사진을 열 수 없습니다."));img.src=objectURL;});
    if(!img.naturalWidth||!img.naturalHeight)throw Error("올바르지 않은 사진입니다.");
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    if(!ctx)throw Error("브라우저에서 사진 최적화를 지원하지 않습니다.");
    let scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight));
    for(let step=0;step<7;step++){
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [.88,.78,.68,.58]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",quality));
        if(blob&&blob.size<=MAX_PHOTO_BYTES)return await dataURL(blob);
      }
      scale*=.8;
    }
    throw Error("사진을 충분히 압축하지 못했습니다. 크기를 줄인 후 다시 첨부해 주세요.");
  }finally{URL.revokeObjectURL(objectURL);}
}
$("description-files").addEventListener("change",async()=>{
  const input=$("description-files"),files=Array.from(input.files||[]);if(!files.length||!current||imageBusy)return;
  const originalCurrent=current,errors=[];let added=0;imageBusy=true;
  const states=Array.from(document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#copy,#download")).map(el=>[el,el.disabled]);
  for(const [el] of states)el.disabled=true;
  try{
    for(const file of files){
      imageMessage("사진 최적화 중… "+(added+errors.length+1)+" / "+files.length);
      try{const value=await optimizePhoto(file);if(current!==originalCurrent)throw Error("작품 선택이 변경되었습니다.");appendPhoto(value);added++;}catch(e){errors.push(file.name+": "+e.message);}
    }
  }finally{
    imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;
    input.value="";renderPhotos();imageMessage(added+"장 첨부 완료."+(errors.length?"\n"+errors.join("\n"):" 작품 수정 적용 후 GitHub에 저장하세요."),!!errors.length);
  }
});
$("description-image-add").onclick=()=>{
  if(!current||imageBusy)return;
  try{
    const value=$("description-image-url").value.trim();
    if(!value)throw Error("이미지 주소를 입력하세요.");
    appendPhoto(webLink(value,true));$("description-image-url").value="";renderPhotos();imageMessage("이미지 주소를 추가했습니다.");
  }catch(e){imageMessage(e.message,true);}
};


function renderSections(){
  const root=$("section-list");root.replaceChildren();if(!current)return;
  if(!Array.isArray(current.sections))current.sections=[];
  const sections=current.sections;
  sections.forEach((section,i)=>{
    const card=document.createElement("div");card.className="section-edit-card";
    const controls=document.createElement("div");controls.className="section-controls";
    function button(label,action,disabled=false){const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled||imageBusy;b.onclick=()=>{if(imageBusy)return;action();dirty=true;renderSections();};controls.append(b);}
    button("↑",()=>{[sections[i-1],sections[i]]=[sections[i],sections[i-1]];},i===0);
    button("↓",()=>{[sections[i+1],sections[i]]=[sections[i],sections[i+1]];},i===sections.length-1);
    button("삭제",()=>{if(confirm("이 섹션과 그 안의 사진을 삭제할까요?"))sections.splice(i,1);});
    const titleLabel=document.createElement("label");titleLabel.textContent="소제목";const title=document.createElement("input");title.maxLength=200;title.value=section.title||"";title.oninput=()=>{section.title=title.value;dirty=true;};titleLabel.append(title);
    const textLabel=document.createElement("label");textLabel.textContent="섹션 설명";const area=document.createElement("textarea");area.maxLength=30000;area.value=section.text||"";area.oninput=()=>{section.text=area.value;dirty=true;};textLabel.append(area);
    card.append(controls,titleLabel,textLabel);
    const photoEditor=document.createElement("div");photoEditor.className="section-photo-editor";
    const photoHeading=document.createElement("div");photoHeading.className="image-editor-heading";
    const strong=document.createElement("strong");strong.textContent="이 섹션의 사진";
    const count=document.createElement("span");photoHeading.append(strong,count);
    const fileLabel=document.createElement("label");fileLabel.textContent="사진 첨부 (여러 장 선택 가능)";
    const fileInput=document.createElement("input");fileInput.type="file";fileInput.accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";fileInput.multiple=true;fileInput.setAttribute("aria-label","섹션 "+(i+1)+" 사진 첨부");fileLabel.append(fileInput);
    const urlRow=document.createElement("div");urlRow.className="image-url-row";
    const urlInput=document.createElement("input");urlInput.type="text";urlInput.inputMode="url";urlInput.placeholder="https://… (이미지 주소로 추가)";urlInput.setAttribute("aria-label","섹션 "+(i+1)+" 이미지 주소");
    const urlAdd=document.createElement("button");urlAdd.type="button";urlAdd.textContent="추가";urlRow.append(urlInput,urlAdd);
    const gallery=document.createElement("div");gallery.className="description-images";
    const message=document.createElement("p");message.className="hint section-image-status";message.setAttribute("role","status");message.setAttribute("aria-live","polite");message.textContent="이곳에 첨부한 사진은 해당 섹션의 설명 아래에만 표시됩니다.";
    function say(text,error=false){message.textContent=text;message.classList.toggle("error",error);}
    function getImages(){return Array.isArray(section.images)?section.images:[];}
    function getCaptions(){const old=Array.isArray(section.imageCaptions)?section.imageCaptions:[];return getImages().map((_,k)=>typeof old[k]==="string"?old[k]:"");}
    function setImages(images,captions){section.images=images;section.imageCaptions=captions;dirty=true;}
    function addImage(value){
      const images=[...getImages(),value],captions=[...getCaptions(),""];
      const updated={...current,sections:current.sections.map(item=>item===section?{...section,images,imageCaptions:captions}:item)};
      const next=works.some(w=>w.id===updated.id)?works.map(w=>w.id===updated.id?updated:w):[...works,updated];
      if(catalogBytes(next)>MAX_CATALOG_BYTES)throw Error("전체 작품 데이터가 20MiB를 초과합니다. 사진 수를 줄이거나 이미지 주소를 사용하세요.");
      setImages(images,captions);
    }
    function drawGallery(){
      gallery.replaceChildren();const images=getImages(),captions=getCaptions();count.textContent=images.length+"장";
      images.forEach((url,k)=>{
        const item=document.createElement("div");item.className="description-photo";
        const im=document.createElement("img");im.src=safeImage(url)||"";im.alt="섹션 사진 "+(k+1);im.loading="lazy";im.decoding="async";
        const caption=document.createElement("textarea");caption.className="photo-caption";caption.maxLength=2000;caption.placeholder="사진 설명 (선택)";caption.setAttribute("aria-label","섹션 "+(i+1)+" 사진 "+(k+1)+" 설명");caption.value=captions[k];
        caption.oninput=()=>{const next=getCaptions();next[k]=caption.value;section.imageCaptions=next;dirty=true;};
        const actions=document.createElement("div");actions.className="description-photo-controls";
        function action(label,aria,fn,disabled=false){const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-label",aria);b.disabled=disabled||imageBusy;b.onclick=()=>{if(imageBusy)return;const next=getImages().slice(),notes=getCaptions();fn(next,notes);setImages(next,notes);drawGallery();};actions.append(b);}
        action("←","사진 앞으로 이동",(a,c)=>{[a[k-1],a[k]]=[a[k],a[k-1]];[c[k-1],c[k]]=[c[k],c[k-1]];},k===0);
        action("→","사진 뒤로 이동",(a,c)=>{[a[k+1],a[k]]=[a[k],a[k+1]];[c[k+1],c[k]]=[c[k],c[k+1]];},k===images.length-1);
        action("삭제","사진 삭제",(a,c)=>{a.splice(k,1);c.splice(k,1);});
        item.append(im,caption,actions);gallery.append(item);
      });
    }
    fileInput.addEventListener("change",async()=>{
      const files=Array.from(fileInput.files||[]);if(!files.length||!current||imageBusy)return;
      const owner=current,errors=[];let added=0;imageBusy=true;
      const states=Array.from(document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#copy,#download")).map(el=>[el,el.disabled]);
      for(const [el] of states)el.disabled=true;
      try{
        for(const file of files){
          say("사진 최적화 중… "+(added+errors.length+1)+" / "+files.length);
          try{const value=await optimizePhoto(file);if(current!==owner||!owner.sections.includes(section))throw Error("편집 중인 섹션이 변경되었습니다.");addImage(value);added++;}catch(e){errors.push(file.name+": "+e.message);}
        }
      }finally{
        imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;
        fileInput.value="";drawGallery();say(added+"장 첨부 완료."+(errors.length?"\n"+errors.join("\n"):" 작품 수정 적용 후 GitHub에 저장하세요."),!!errors.length);
      }
    });
    urlAdd.onclick=()=>{
      if(imageBusy||!current)return;
      try{const value=urlInput.value.trim();if(!value)throw Error("이미지 주소를 입력하세요.");addImage(webLink(value,true));urlInput.value="";drawGallery();say("이미지 주소를 추가했습니다.");}catch(e){say(e.message,true);}
    };
    photoEditor.append(photoHeading,fileLabel,urlRow,gallery,message);card.append(photoEditor);drawGallery();
    root.append(card);
  });
}
$("section-add").onclick=()=>{if(!current||imageBusy)return;if(!Array.isArray(current.sections))current.sections=[];current.sections.push({title:"새 섹션",text:"",images:[]});dirty=true;renderSections();};

function validCatalog(data){
  return Array.isArray(data)&&new Set(data.map(p=>p?.id)).size===data.length&&data.every(p=>p&&typeof p.id==="string"&&typeof p.title==="string"&&Array.isArray(p.categories)&&p.categories.every(c=>typeof c==="string")&&(!p.video||youtubeId(p.video)));
}
async function getCatalog(url){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{const res=await fetch(url,{cache:"no-store",signal:controller.signal});if(!res.ok)throw Error("HTTP "+res.status);const data=await res.json();if(!validCatalog(data))throw Error("Invalid works.json");return data;}finally{clearTimeout(timer);}
}
async function latest(){return getCatalog(rawUrl+"?t="+Date.now());}
function serialize(){return JSON.stringify(works,null,2)+"\n";}
function canLeave(){return !imageBusy&&(!dirty||confirm("현재 작품의 적용하지 않은 수정 사항을 취소할까요?"));}
function draw(){
  const list=$("list"),f=$("filter").value;list.replaceChildren();
  const rows=works.filter(p=>!f||(f==="other"?category(p)==="other":p.categories.includes(f)));
  $("count").textContent="("+rows.length+")";
  for(const [rowIndex,p] of rows.entries()){
    const b=document.createElement("button");b.type="button";b.className="entry";b.setAttribute("aria-current",String(current?.id===p.id));
    const title=document.createElement("strong");title.textContent=p.title;const meta=document.createElement("small");meta.textContent=(names[category(p)]||"기타")+(p.year?" · "+p.year:"")+(p.draft?" · 숨김":"");
    b.append(title,meta);b.onclick=()=>{if(canLeave())select(p);};
    const row=document.createElement("div");row.className="entry-row";const order=document.createElement("div");order.className="entry-order";
    function move(delta){const neighbor=rows[rowIndex+delta];if(!neighbor||imageBusy)return;if(dirty&&!apply())return;const i=works.findIndex(x=>x.id===p.id),j=works.findIndex(x=>x.id===neighbor.id);if(i<0||j<0)return;[works[i],works[j]]=[works[j],works[i]];draw();markChanged();}
    for(const delta of [-1,1]){const arrow=document.createElement("button");arrow.type="button";arrow.textContent=delta<0?"↑":"↓";arrow.setAttribute("aria-label",p.title+(delta<0?" 앞으로 이동":" 뒤로 이동"));arrow.disabled=rowIndex+delta<0||rowIndex+delta>=rows.length;arrow.onclick=()=>move(delta);order.append(arrow);}
    row.append(b,order);list.append(row);
  }
}
function showPreview(){
  if(!current)return;
  const value=$("video-link").value.trim(),id=youtubeId(value);
  const oldId=youtubeId(current.video),oldCover=current.cover===undefined?original.find(p=>p.id===current.id)?.cover:current.cover;
  const retained=pendingCover===undefined&&!standardThumb(oldCover)&&(!id||oldId===id)?safeImage(oldCover):"";
  const custom=pendingCover===undefined?retained:safeImage(pendingCover);
  const url=custom||(id?"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg":"");
  $("cover-state").textContent=custom?"사용자 지정 이미지":id?"YouTube 자동 썸네일":"기본 이미지";
  const preview=$("preview");preview.hidden=!url;preview.onerror=()=>{preview.hidden=true;$("cover-status").textContent="미리보기를 불러오지 못했습니다. 이미지 주소나 파일을 확인하세요.";};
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
  pendingCover=undefined;$("cover-file").value="";$("cover-status").textContent="이미지 파일 또는 주소를 선택해 썸네일을 변경하세요.";dirty=false;showPreview();$("description-files").value="";$("description-image-url").value="";renderPhotos();renderSections();imageMessage("사진 설명과 순서를 수정할 수 있습니다. 첨부 사진은 작품 상세 페이지에 표시됩니다.");status("");draw();if(!p)$("title").focus();
}
function markChanged(){changed=JSON.stringify(works)!==base;$("output").hidden=true;notice(changed?"편집 목록에 반영되었습니다. 위의 작품 데이터 복사 버튼으로 GitHub에 저장하세요.":"현재 목록은 불러온 데이터와 같습니다.");}
async function refresh(){
  $("copy").disabled=true;$("download").disabled=true;notice("최신 작품 불러오는 중…");
  try{
    let data;
    try{data=await latest();source="github";}catch{data=await getCatalog("./works.json");source="site";}
    base=JSON.stringify(data);works=(globalThis.archiveCaseStudies||((items)=>items))(data);loaded=true;dirty=false;changed=JSON.stringify(works)!==base;current=null;
    $("workspace").hidden=false;$("editor").hidden=true;$("editor-title").textContent="작품 선택";$("output").hidden=true;
    try{const r=await fetch("./archive-seed.json");if(r.ok)original=await r.json();}catch{}
    draw();$("copy").disabled=false;$("download").disabled=false;
    notice((source==="github"?"GitHub 최신 작품 "+works.length+"개를 불러왔습니다.":"배포된 사이트에서 작품 "+works.length+"개를 불러왔습니다. GitHub 최신 파일과 다른지 저장 전 확인하세요.")+(changed?"\n웹사이트 사례 연구 구성이 업데이트되었습니다. JSON 다운로드로 기존 works.json에 반영할 수 있습니다.":""));
  }catch(e){notice("작품을 불러오지 못했습니다. Cloudflare 최신 배포를 확인하거나 GitHub 편집을 직접 열어 주세요.");}
}
$("filter").onchange=draw;$("add").onclick=()=>{if(canLeave())select(null);};
$("reload").onclick=()=>{if((dirty||changed)&&!confirm("편집 목록을 버리고 최신 작품을 다시 불러올까요?"))return;refresh();};
$("editor").addEventListener("input",()=>{dirty=true;});
$("video-link").addEventListener("input",showPreview);
function coverMessage(message,error=false){$("cover-status").textContent=message;$("cover-status").classList.toggle("error",error);}
$("cover-link").addEventListener("input",()=>{pendingCover=$("cover-link").value.trim();$("cover-file").value="";dirty=true;coverMessage("작품 수정 적용 후 GitHub에 저장하세요.");showPreview();});
$("cover-reset").onclick=()=>{if(!current||imageBusy)return;pendingCover="";$("cover-link").value="";$("cover-file").value="";dirty=true;coverMessage("기본 썸네일 복원 예정. 작품 수정 적용 후 GitHub에 저장하세요.");showPreview();};
$("cover-file").addEventListener("change",async()=>{
 const file=$("cover-file").files?.[0];if(!file||!current||imageBusy)return;
 const owner=current;imageBusy=true;const controls=[...document.querySelectorAll("#editor input,#editor button,#editor textarea,#editor select,#list button,#add,#reload,#copy,#download")];const states=controls.map(el=>[el,el.disabled]);controls.forEach(el=>el.disabled=true);coverMessage("썸네일 이미지 최적화 중…");
 try{const image=await optimizePhoto(file);if(current!==owner)return;const next=works.filter(p=>p.id!==owner.id).concat({...owner,cover:image});if(catalogBytes(next)>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다.");pendingCover=image;$("cover-link").value="";dirty=true;coverMessage("이미지 첨부 완료. 작품 수정 적용 후 GitHub에 저장하세요.");showPreview();}
 catch(e){coverMessage(e.message,true);}
 finally{imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;$("cover-file").value="";}
});
addEventListener("beforeunload",e=>{if(dirty||changed||imageBusy){e.preventDefault();e.returnValue="";}});
function webLink(v,image=false){
  if(!v||(!image&&v==="ilsan-v113.html"))return v;
  try{const u=new URL(v);if((image?u.protocol==="https:":["https:","http:"].includes(u.protocol))&&!u.username&&!u.password)return u.href;}catch{}
  throw Error(image?"썸네일은 https:// 이미지 주소를 입력하세요.":"웹사이트는 http:// 또는 https:// 주소를 입력하세요.");
}
function apply(){
  if(imageBusy)return false;
  if(!current)return true;
  const p=structuredClone(current),oldAlbum=category(p),album=$("album").value,video=$("video-link").value.trim(),id=youtubeId(video),oldId=youtubeId(p.video),existing=works.some(x=>x.id===p.id);
  p.title=$("title").value.trim();p.text=$("description").value;p.year=$("year").value.trim();p.label=$("label").value.trim();p.tools=$("tools").value.trim();p.draft=$("visibility").value==="draft";
  if(!p.title){status("제목을 입력하세요.",true);$("title").focus();return false;}
  if(video&&!id){status("YouTube 공유 링크를 입력하세요.",true);return false;}
  try{
    const external=webLink($("link").value.trim()),custom=pendingCover===undefined?"":/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(pendingCover)?pendingCover:webLink(pendingCover,true);
    p.video=ytLink(id);p.url=external||ytLink(id);p.youtube=!!id;
    if(id){
      if(id!==oldId){p.embeddable=true;p.published="";}
      if(!existing||p.kind==="visual")p.kind="film";
      if(custom){p.cover=custom;p.coverSource="Custom thumbnail";}
      else if(pendingCover===""||id!==oldId||standardThumb(p.cover)||!p.cover){p.cover="https://i.ytimg.com/vi/"+id+"/maxresdefault.jpg";p.coverSource="YouTube thumbnail";}
    }else{
      delete p.embeddable;
      if(custom){p.cover=custom;p.coverSource="Custom thumbnail";}
      else if(pendingCover===""||standardThumb(p.cover)){p.cover="";p.coverSource="";}
      if(!existing)p.kind=album==="web"?"web":"visual";
    }
    if(id!==oldId){delete p.mediaData;delete p.mediaPath;delete p.localVideo;}
    if(album!==oldAlbum){p.categories=p.categories.filter(c=>!albums.includes(c));if(album!=="other")p.categories.unshift(album);if(!p.categories.length)p.categories=["interactive"];}
    if(!p.label)p.label=names[album]||"Work";
    if(Array.isArray(p.sections)&&p.sections.some(section=>!String(section.title||"").trim()))throw Error("상세 설명 섹션의 소제목을 입력하세요.");
    const i=works.findIndex(x=>x.id===p.id);const next=works.slice();if(i<0){next.unshift(p);}else next[i]=p;
    if(catalogBytes(next)>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다.");works=next;
    select(p);markChanged();status("편집 목록에 적용 완료. GitHub에 저장하면 공개됩니다.");return true;
  }catch(e){status(e.message,true);return false;}
}
$("editor").onsubmit=e=>{e.preventDefault();apply();};
$("remove").onclick=()=>{if(!current||!confirm("이 작품을 편집 목록에서 삭제할까요? YouTube 원본은 유지됩니다."))return;works=works.filter(p=>p.id!==current.id);current=null;dirty=false;$("editor").hidden=true;$("editor-title").textContent="작품 삭제됨";draw();markChanged();};
function prepare(){return loaded&&!imageBusy&&(!dirty||apply());}
$("copy").onclick=async()=>{
  if(!prepare())return;
  const text=serialize();if(new Blob([text]).size>MAX_CLIPBOARD_BYTES){notice("사진이 포함되어 파일이 커졌습니다. JSON 다운로드 후 GitHub 파일 업로드에서 works.json을 덮어쓰세요.");return;}$("output").value=text;$("output").hidden=false;$("output").focus();$("output").select();
  let copied=false;
  try{await navigator.clipboard.writeText(text);copied=true;}catch{try{copied=document.execCommand("copy");}catch{}}
  notice((copied?"복사 완료!":"선택된 데이터를 Ctrl+C로 복사하세요.")+" GitHub 편집 열기 → 편집기 안을 클릭 → Ctrl+A → Ctrl+V → Commit changes. 다른 곳에서 최신 파일을 수정했다면 먼저 목록을 다시 불러오세요.");
};
$("download").onclick=()=>{
  if(!prepare())return;
  const url=URL.createObjectURL(new Blob([serialize()],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="works.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  notice("works.json을 다운로드했습니다. GitHub 파일 업로드 열기 → 다운로드한 works.json 선택 → Commit changes로 저장하세요. 파일 이름이 works.json인지 확인하세요.");
};
refresh();
