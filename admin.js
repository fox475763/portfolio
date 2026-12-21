"use strict";
const $=id=>document.getElementById(id);
const catalogApi=globalThis.archiveCatalog;
let albumList=[],albums=[],names=Object.create(null);
const makeCatalog=(projects=works)=>({version:1,albums:albumList,projects});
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
    function control(label,aria,action,disabled=false){const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-label",aria);b.disabled=disabled||imageBusy;b.onclick=()=>{if(!imageBusy&&current){action();markDirty();renderPhotos();}};controls.append(b);}
    control("←","사진 "+(i+1)+" 앞으로",()=>{[photos[i-1],photos[i]]=[photos[i],photos[i-1]];[captions[i-1],captions[i]]=[captions[i],captions[i-1]];},i===0);
    control("→","사진 "+(i+1)+" 뒤로",()=>{[photos[i+1],photos[i]]=[photos[i],photos[i+1]];[captions[i+1],captions[i]]=[captions[i],captions[i+1]];},i===photos.length-1);
    control("삭제","사진 "+(i+1)+" 삭제",()=>{photos.splice(i,1);captions.splice(i,1);});
    const caption=document.createElement("textarea");caption.className="photo-caption";caption.placeholder="사진 설명 (선택)";caption.setAttribute("aria-label","사진 "+(i+1)+" 설명");caption.maxLength=2000;caption.value=captions[i]||"";caption.oninput=()=>{captions[i]=caption.value;markDirty();};
    card.append(img,caption,controls);root.append(card);
  });
}
function protectedStatus(message,error=false){
  $('protected-status').textContent=message;
  $('protected-status').classList.toggle('error',error);
}
function renderProtected(){
  const root=$('protected-list'),items=current?.protectedPreviews||[];
  root.replaceChildren();
  items.forEach((item,i)=>{
    const row=document.createElement('div');row.className='protected-admin-row';
    const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
    img.src=item.pages[0];img.onerror=()=>img.removeAttribute('src');
    const title=document.createElement('span');
    title.textContent=(i+1)+'. '+item.kind.toUpperCase()+' 미리보기 · '+item.pages.length+'장';
    const remove=document.createElement('button');remove.type='button';remove.textContent='삭제';
    remove.setAttribute('aria-label',(i+1)+'번 미리보기 삭제');
    remove.onclick=()=>{
      if(!current||imageBusy)return;
      current.protectedPreviews=current.protectedPreviews.filter((_,index)=>index!==i);
      markDirty();renderProtected();protectedStatus('미리보기를 목록에서 제거했어요. 목록에 적용한 뒤 사이트에 반영하세요.');
    };
    row.append(img,title,remove);root.append(row);
  });
  $('protected-files').disabled=imageBusy||items.length>=12;
}
$('protected-files').addEventListener('change',async event=>{
  const files=Array.from(event.target.files||[]);event.target.value='';
  if(!files.length||!current||imageBusy)return;
  const owner=current,existing=owner.protectedPreviews||[];
  if(existing.length+files.length>12){protectedStatus('작품 하나에 최대 12파일까지 첨부할 수 있어요.',true);return;}
  imageBusy=true;
  const controls=[...document.querySelectorAll('#editor input,#editor button,#editor textarea,#editor select,#list button,#add,#reload,#manage-albums')];
  const states=controls.map(el=>[el,el.disabled]);
  controls.forEach(el=>el.disabled=true);syncState();
  const next=[...existing],errors=[];
  try{
    const {convertPreview}=await import('./assets/admin-preview.mjs?v=2');
    for(const [i,file] of files.entries()){
      try{
        protectedStatus('파일 '+(i+1)+' / '+files.length+' 변환 중…');
        const item=await convertPreview(file,(page,total)=>protectedStatus('파일 '+(i+1)+' · PDF '+page+' / '+total+'페이지 변환 중…'));
        if(current!==owner)return;
        const candidate={...owner,protectedPreviews:[...next,item]};
        const merged=works.some(w=>w.id===owner.id)?works.map(w=>w.id===owner.id?candidate:w):[...works,candidate];
        if(catalogBytes(merged)>MAX_CATALOG_BYTES)throw Error('작품 데이터 전체가 20MiB를 초과해요.');
        next.push(item);
      }catch(error){errors.push((i+1)+'번 파일: '+(error?.message||'변환하지 못했어요.'));}
    }
    if(next.length>existing.length){owner.protectedPreviews=next;markDirty();}
    protectedStatus((next.length-existing.length)+'개 첨부. 목록에 적용한 뒤 사이트에 반영하세요.'+(errors.length?' '+errors.join(' '):''),!!errors.length);
  }catch{protectedStatus('미리보기 도구를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.',true);}
  finally{
    imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;
    renderProtected();syncState();
  }
});
function catalogBytes(list){return new Blob([JSON.stringify(makeCatalog(list),null,2)+"\n"]).size;}
function withPhotos(photos){
  const p={...current,descriptionImages:photos};
  return works.some(w=>w.id===p.id)?works.map(w=>w.id===p.id?p:w):[...works,p];
}
function appendPhoto(value){
  if(!current)return;
  const photos=[...photoList(),value];
  if(catalogBytes(withPhotos(photos))>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다. 사진 수를 줄이거나 이미지 주소로 추가해 주세요.");
  const captions=captionList();current.descriptionImages=photos;current.descriptionImageCaptions=[...captions,""];markDirty();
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
  const originalCurrent=current,errors=[];let added=0;imageBusy=true;syncState();
  const states=Array.from(document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#copy,#download")).map(el=>[el,el.disabled]);
  for(const [el] of states)el.disabled=true;
  try{
    for(const file of files){
      imageMessage("사진 최적화 중… "+(added+errors.length+1)+" / "+files.length);
      try{const value=await optimizePhoto(file);if(current!==originalCurrent)throw Error("작품 선택이 변경되었습니다.");appendPhoto(value);added++;}catch(e){errors.push(file.name+": "+e.message);}
    }
  }finally{
    imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;syncState();
    input.value="";renderPhotos();imageMessage(added+"장 첨부 완료."+(errors.length?"\n"+errors.join("\n"):" 목록에 적용한 뒤 사이트에 반영하세요."),!!errors.length);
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


function renderSections(active=null){
  const root=$("section-list");root.replaceChildren();if(!current)return;
  if(!Array.isArray(current.sections))current.sections=[];
  const sections=current.sections;
  if(!sections.length){
    const empty=document.createElement("p");empty.className="no-results";empty.textContent="아직 섹션이 없어요. ‘섹션 추가’로 시작하세요.";root.append(empty);
  }
  sections.forEach((section,i)=>{
    const details=document.createElement("details");
    details.className="section-edit-card";details.open=section===active;
    const summary=document.createElement("summary");
    function updateSummary(){summary.textContent=String(i+1).padStart(2,"0")+"　"+(section.title||"소제목 없음")+" · 사진 "+(section.images?.length||0)+"장"}
    updateSummary();
    const card=document.createElement("div");card.className="section-edit-body";
    details.append(summary,card);
    const controls=document.createElement("div");controls.className="section-controls";
    function button(label,action,disabled=false){const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled||imageBusy;b.onclick=()=>{if(imageBusy)return;if(action()===false)return;markDirty();renderSections(section);};controls.append(b);}
    button("↑ 위로",()=>{[sections[i-1],sections[i]]=[sections[i],sections[i-1]];},i===0);
    button("↓ 아래로",()=>{[sections[i+1],sections[i]]=[sections[i],sections[i+1]];},i===sections.length-1);
    button("삭제",()=>{if(!confirm("이 섹션과 그 안의 사진을 삭제할까요?"))return false;sections.splice(i,1);});
    const titleLabel=document.createElement("label");titleLabel.textContent="소제목";const title=document.createElement("input");title.maxLength=200;title.value=section.title||"";title.oninput=()=>{section.title=title.value;updateSummary();markDirty();};titleLabel.append(title);
    const textLabel=document.createElement("label");textLabel.textContent="섹션 설명";const area=document.createElement("textarea");area.maxLength=30000;area.value=section.text||"";area.oninput=()=>{section.text=area.value;markDirty();};textLabel.append(area);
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
    function setImages(images,captions){section.images=images;section.imageCaptions=captions;updateSummary();markDirty();}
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
        caption.oninput=()=>{const next=getCaptions();next[k]=caption.value;section.imageCaptions=next;markDirty();};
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
      const owner=current,errors=[];let added=0;imageBusy=true;syncState();
      const states=Array.from(document.querySelectorAll("#workspace button,#workspace input,#workspace textarea,#workspace select,#copy,#download")).map(el=>[el,el.disabled]);
      for(const [el] of states)el.disabled=true;
      try{
        for(const file of files){
          say("사진 최적화 중… "+(added+errors.length+1)+" / "+files.length);
          try{const value=await optimizePhoto(file);if(current!==owner||!owner.sections.includes(section))throw Error("편집 중인 섹션이 변경되었습니다.");addImage(value);added++;}catch(e){errors.push(file.name+": "+e.message);}
        }
      }finally{
        imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;syncState();
        fileInput.value="";drawGallery();say(added+"장 첨부 완료."+(errors.length?"\n"+errors.join("\n"):" 목록에 적용한 뒤 사이트에 반영하세요."),!!errors.length);
      }
    });
    urlAdd.onclick=()=>{
      if(imageBusy||!current)return;
      try{const value=urlInput.value.trim();if(!value)throw Error("이미지 주소를 입력하세요.");addImage(webLink(value,true));urlInput.value="";drawGallery();say("이미지 주소를 추가했습니다.");}catch(e){say(e.message,true);}
    };
    photoEditor.append(photoHeading,fileLabel,urlRow,gallery,message);card.append(photoEditor);drawGallery();
    root.append(details);
    if(section===active)title.focus();
  });
}
$("section-add").onclick=()=>{if(!current||imageBusy)return;if(!Array.isArray(current.sections))current.sections=[];current.sections.push({title:"새 섹션",text:"",images:[]});markDirty();renderSections(current.sections.at(-1));};

async function getCatalog(url){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const res=await fetch(url,{cache:"no-store",signal:controller.signal});
    if(!res.ok)throw Error("HTTP "+res.status);
    return catalogApi.read(await res.json());
  }finally{clearTimeout(timer);}
}
async function latest(){return getCatalog(rawUrl+"?t="+Date.now());}
function serialize(){return JSON.stringify(makeCatalog(),null,2)+"\n";}
function canLeave(){return !imageBusy&&(!dirty||confirm("현재 작품의 적용하지 않은 수정 사항을 취소할까요?"));}
function showPreview(){
  if(!current)return;
  const value=$("video-link").value.trim(),id=youtubeId(value);
  const oldId=youtubeId(current.video),oldCover=current.cover===undefined?original.find(p=>p.id===current.id)?.cover:current.cover;
  const retained=pendingCover===undefined&&!standardThumb(oldCover)&&(!id||oldId===id)?safeImage(oldCover):"";
  const custom=pendingCover===undefined?retained:safeImage(pendingCover);
  const url=custom||(id?"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg":"");
  $("cover-state").textContent=custom?"사용자 지정 이미지":id?"YouTube 자동 썸네일":"기본 이미지";
  const preview=$("preview");preview.hidden=!url;preview.onerror=()=>{preview.hidden=true;$("cover-status").textContent="미리보기를 불러오지 못했습니다. 이미지 주소나 파일을 확인하세요.";};
  $("preview-empty").textContent=current.mock==="gamttiz-intro"?"GAMTTIZ 인트로 애니메이션":"이미지 미리보기";
  if(url){preview.hidden=false;preview.src=url;}else preview.removeAttribute("src");
  $("video-note").textContent=value&&!id?"올바른 YouTube 공유 링크를 입력하세요.":id?"YouTube 연결 · 썸네일 자동 적용":"영상이 없는 작품은 비워 두세요.";
}
$("video-link").addEventListener("input",showPreview);
function coverMessage(message,error=false){$("cover-status").textContent=message;$("cover-status").classList.toggle("error",error);}
$("cover-link").addEventListener("input",()=>{pendingCover=$("cover-link").value.trim();$("cover-file").value="";markDirty();coverMessage("목록에 적용한 뒤 사이트에 반영하세요.");showPreview();});
$("cover-reset").onclick=()=>{if(!current||imageBusy)return;pendingCover="";$("cover-link").value="";$("cover-file").value="";markDirty();coverMessage("기본 썸네일 복원 예정. 목록에 적용한 뒤 사이트에 반영하세요.");showPreview();};
$("cover-file").addEventListener("change",async()=>{
 const file=$("cover-file").files?.[0];if(!file||!current||imageBusy)return;
 const owner=current;imageBusy=true;syncState();const controls=[...document.querySelectorAll("#editor input,#editor button,#editor textarea,#editor select,#list button,#add,#reload,#copy,#download")];const states=controls.map(el=>[el,el.disabled]);controls.forEach(el=>el.disabled=true);coverMessage("썸네일 이미지 최적화 중…");
 try{const image=await optimizePhoto(file);if(current!==owner)return;const next=works.filter(p=>p.id!==owner.id).concat({...owner,cover:image});if(catalogBytes(next)>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다.");pendingCover=image;$("cover-link").value="";markDirty();coverMessage("이미지 첨부 완료. 목록에 적용한 뒤 사이트에 반영하세요.");showPreview();}
 catch(e){coverMessage(e.message,true);}
 finally{imageBusy=false;for(const [el,disabled] of states)el.disabled=disabled;syncState();$("cover-file").value="";}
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
  if(!p.title){return invalid($("title"),"작품 제목을 입력하세요.");}
  if(video&&!id){return invalid($("video-link"),"올바른 YouTube 공유 링크를 입력하세요.");}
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
    const missing=p.sections.findIndex(section=>!String(section.title||"").trim());
    if(missing>=0)return invalid($("section-list").children[missing].querySelector("input"),"상세 섹션의 소제목을 입력하세요.");
    const i=works.findIndex(x=>x.id===p.id);const next=works.slice();if(i<0){next.unshift(p);}else next[i]=p;
    if(catalogBytes(next)>MAX_CATALOG_BYTES)throw Error("작품 데이터가 20MiB를 초과합니다.");works=next;
    if($("filter").value&&$("filter").value!==album)$("filter").value="";
    $("search").value="";
    ordering=false;
    select(p,{open:false,keepPanel:true});
    markChanged();
    status(changed?"목록에 적용했어요. 편집을 마치면 ‘사이트 반영’을 눌러 주세요.":"불러온 목록과 같아요.");
    return true;
  }catch(e){
    if(e.message.startsWith("웹사이트"))return invalid($("link"),e.message);
    if(e.message.startsWith("썸네일"))return invalid($("cover-link"),e.message);
    status(e.message,true);return false;
  }
}

let ordering=false, refreshing=false;
const narrow=matchMedia('(max-width:800px)');
const tabs=Array.from(document.querySelectorAll('[data-panel]'));
let panel='info';
function showPanel(next,scroll=true){
  panel=next;
  for(const tab of tabs){
    const selected=tab.dataset.panel===next;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex=selected?0:-1;
    $(tab.dataset.panel).hidden=!selected;
  }
  if(scroll)$('detail').scrollTop=0;
}
tabs.forEach((tab,i)=>{
  tab.onclick=()=>showPanel(tab.dataset.panel);
  tab.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
    e.preventDefault();
    const pos=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
    tabs[pos].click();tabs[pos].focus();
  };
});
function syncState(){
  $('state').textContent=refreshing?'불러오는 중':dirty?'편집 중 · 적용 전':changed?'사이트 반영 대기':'변경 사항 없음';
  $('state').classList.toggle('pending',changed||dirty);
  $('publish').classList.toggle('pending',changed||dirty);
  $('publish').disabled=!loaded||imageBusy||refreshing;
  $('manage-albums').disabled=!loaded||imageBusy||refreshing;
  $('save').disabled=imageBusy||(!dirty&&works.some(p=>p.id===current?.id));
  $('reset').disabled=$('save').disabled;
  $('resume').hidden=!dirty;
  $('back').textContent=dirty?'← 목록 · 편집 중':'← 작품 목록';
  $('photo-total').textContent=photoList().length;
  $('gallery-help').textContent=current?.kind==='web'&&current?.sections?.some(s=>s.title==='Output')
    ?'이 작품의 설명 사진은 Output 섹션에 함께 표시돼요.'
    :'작품 설명 아래에 보일 사진이에요. 여러 장을 선택하고 순서와 캡션을 편집할 수 있어요.';
  $('section-total').textContent=current?.sections?.length||0;
  $('length').textContent=$('description').value.length.toLocaleString('ko-KR')+' / 30,000';
  $('edit-album').textContent=names[$('album').value];
  const draft=$('visibility').value==='draft';
  $('badge').textContent=draft?'숨김':'공개';
  $('badge').classList.toggle('draft',draft);
  $('draft-note').hidden=!draft;
}
function markDirty(){
  if(ordering){ordering=false;draw()}
  dirty=true;status('');syncState();
}
function entryImage(p){
  const box=document.createElement('span');
  box.className='thumbnail';box.setAttribute('aria-hidden','true');
  const value=p.cover===undefined?original.find(w=>w.id===p.id)?.cover:p.cover;
  const id=youtubeId(p.video);
  const auto=id?'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg':'';
  const image=safeImage(standardThumb(value)?auto:value)||auto||safeImage(p.descriptionImages?.[0]);
  box.textContent=p.title.slice(0,1);
  if(!value&&p.mock==='gamttiz-intro'){
    box.classList.add('gamttiz');box.textContent='GAMTTIZ';return box;
  }
  if(!id)box.classList.add('pixel');
  if(image){
    const img=document.createElement('img');img.alt='';img.decoding='async';img.loading='lazy';
    img.onerror=()=>{const backup=safeImage(p.descriptionImages?.[0]);if(backup&&backup!==img.src)img.src=backup;else img.remove()};
    img.src=image;box.append(img);
  }
  return box;
}
function clearFilters(){
  $('search').value='';$('filter').value='';draw();
}
function draw(){
  const list=$('list'),f=$('filter').value,q=$('search').value.trim().toLowerCase(),top=list.scrollTop;
  list.replaceChildren();
  const rows=works.filter(p=>(!f||(f==='other'?category(p)==='other':p.categories.includes(f)))&&
    (!q||[p.title,p.year,p.label,p.tools,names[category(p)]].join(' ').toLowerCase().includes(q)));
  $('count').textContent=(f||q?rows.length+' / ':'')+works.length;
  $('order-note').hidden=!ordering;
  $('reorder').setAttribute('aria-pressed',String(ordering));
  $('reorder').lastChild.textContent=ordering?' 변경 완료':' 순서 변경';
  $('search').disabled=ordering;
  if(!rows.length){
    const empty=document.createElement('div');empty.className='no-results';
    empty.textContent=works.length?'일치하는 작품이 없어요.':'첫 작품을 등록해 보세요.';
    if(works.length){
      const clear=document.createElement('button');clear.textContent='전체 보기';clear.onclick=clearFilters;empty.append(clear);
    }
    list.append(empty);
  }
  for(const [index,p] of rows.entries()){
    const row=document.createElement('div');row.className='entry-row';
    const b=document.createElement('button');b.className='entry';b.type='button';
    b.setAttribute('aria-current',String(current?.id===p.id));
    const title=document.createElement('strong');title.textContent=p.title;b.title=p.title;
    const meta=document.createElement('small');
    meta.textContent=[p.draft?'숨김':'',names[category(p)],p.year].filter(Boolean).join(' · ');
    const copy=document.createElement('span');copy.className='entry-copy';copy.append(title,meta);
    b.append(entryImage(p),copy);
    b.onclick=()=>{
      if(imageBusy)return;
      if(current?.id===p.id){openEditor();return;}
      if(canLeave())select(p);
    };
    row.append(b);
    if(ordering){
      const controls=document.createElement('div');controls.className='entry-order';
      for(const delta of [-1,1]){
        const arrow=document.createElement('button'), neighbor=rows[index+delta];
        arrow.type='button';arrow.textContent=delta<0?'↑':'↓';
        arrow.setAttribute('aria-label',p.title+(delta<0?' 앞으로 이동':' 뒤로 이동'));arrow.disabled=!neighbor;
        arrow.onclick=()=>{
          if(!neighbor||imageBusy||dirty)return;
          const i=works.indexOf(p),j=works.indexOf(neighbor);
          if(i<0||j<0)return;
          [works[i],works[j]]=[works[j],works[i]];
          markChanged();draw();
          const next=list.children[index+delta];
          next.scrollIntoView({block:'nearest'});
          const control=next.querySelectorAll('.entry-order button')[delta<0?0:1];
          (control.disabled?next.querySelector('.entry'):control).focus({preventScroll:true});
        };
        controls.append(arrow);
      }
      row.append(controls);
    }
    list.append(row);
  }
  list.scrollTop=top;
}
function openEditor(){
  if(ordering){ordering=false;draw()}
  $('workspace').classList.add('editing');
  if(narrow.matches)$('back').focus({preventScroll:true});
}
function backToList(){
  $('workspace').classList.remove('editing');
  const anchor=$('list').querySelector('[aria-current=true]')||$('add');
  anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'nearest'});
}
$('resume').onclick=openEditor;
$('back').onclick=()=>{if(!imageBusy)backToList()};
$('filter').onchange=()=>{draw();$('list').scrollTop=0};
$('search').oninput=$('filter').onchange;
$('reorder').onclick=()=>{
  if(dirty) {
    if(!confirm('현재 수정 내용을 목록에 적용하고 순서를 바꿀까요?')||!apply())return;
  }
  ordering=!ordering;
  if(ordering)$('search').value='';
  draw();
};
function select(p,{open=true,keepPanel=false}={}){
  const f=$('filter').value;
  current=p?structuredClone(p):{id:crypto.randomUUID(),title:'',categories:[albums.includes(f)?f:f==='other'?'interactive':albums.includes('film')?'film':albums[0]],kind:'film',label:'',year:'',text:'',url:'',video:'',cover:'',sections:[],draft:false,collection:'archive'};
  $('empty').hidden=true;$('editor').hidden=false;$('editor-title').textContent=p?p.title:'새 작품';$('remove').hidden=!p;
  $('title').value=current.title;$('album').value=category(current);$('year').value=current.year||'';$('description').value=current.text||'';
  $('video-link').value=current.video||'';$('link').value=youtubeId(current.url)&&youtubeId(current.url)===youtubeId(current.video)?'':current.url||'';
  $('label').value=current.label||'';$('tools').value=current.tools||'';$('visibility').value=current.draft?'draft':'public';
  $('cover-link').value=/^https:\/\//i.test(current.cover||'')&&!standardThumb(current.cover)?current.cover:'';
  pendingCover=undefined;$('cover-file').value='';coverMessage('JPG, PNG, WebP 파일을 선택하면 자동으로 최적화해요.');
  dirty=false;showPreview();$('description-files').value='';$('description-image-url').value='';
  renderPhotos();renderSections();renderProtected();protectedStatus('');imageMessage('JPG, PNG, WebP · 한 장당 최대 30MB · 업로드 전에 자동 최적화');
  status('');syncState();
  if(!keepPanel)showPanel('info');
  if(open)openEditor();
  if(!p){$('search').value='';$('title').focus()}
  draw();
  if(p&&!narrow.matches)$('list').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
}
function markChanged(){
  changed=JSON.stringify(makeCatalog())!==base;$('output').hidden=true;syncState();
}
function addNew(){
  if(!canLeave())return;
  ordering=false;select(null);
}
$('add').onclick=$('first-add').onclick=addNew;
$('reset').onclick=()=>{
  if(!canLeave())return;
  const item=works.find(p=>p.id===current.id);
  if(item)select(item);
  else {resetSelection();backToList()}
};
function resetSelection(){
  if(works.length)select(works[0],{open:false});
  else{
    current=null;dirty=false;$('editor').hidden=true;$('empty').hidden=false;draw();syncState();
  }
}
async function refresh(){
  if(refreshing||imageBusy)return;
  refreshing=true;$('workspace').inert=true;$('retry').hidden=true;syncState();
  try{
    const seed=fetch('./archive-seed.json',typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(10000)}:{}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    let data;
    try{data=await latest();source='github'}catch{data=await getCatalog('./works.json');source='site'}
    const next=(globalThis.archiveCaseStudies||((items)=>items))(data.projects);
    original=await seed;
    base=JSON.stringify(data);works=next;setAlbums(data.albums);loaded=true;dirty=false;changed=JSON.stringify(makeCatalog())!==base;
    $('search').value='';$('filter').value='';ordering=false;
    $('workspace').hidden=false;$('loading').hidden=true;$('editor').hidden=true;$('output').hidden=true;
    $('source').textContent=source==='github'?'GitHub 최신 목록':'사이트 배포본';
    $('source-note').hidden=source==='github';
    resetSelection();$('workspace').classList.remove('editing');
    $('list').scrollTop=0;
  }catch(e){
    const message='목록을 불러오지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.';
    if(loaded)alert(message);
    else{$('loading').firstElementChild.textContent=message;$('retry').hidden=false}
  }finally{
    refreshing=false;$('workspace').inert=false;syncState();
  }
}
function option(value,label){return new Option(label,value);}
function setAlbums(items){
  albumList=items;
  albums=items.map(a=>a.id);
  names=Object.assign(Object.create(null),{other:'기타'},Object.fromEntries(items.map(a=>[a.id,a.title])));
  for(const [id,all] of [['filter',true],['album',false]]){
    const select=$(id),previous=select.value;
    const choices=items.map(a=>option(a.id,a.title));
    if(all)choices.unshift(option('','전체 앨범'));
    choices.push(option('other','기타'));
    select.replaceChildren(...choices);
    if(choices.some(o=>o.value===previous))select.value=previous;
  }
}
function redrawAlbumManager(preferred,{keepFields=false,deleteId=preferred}={}){
  const picker=$('edit-album-picker');
  picker.replaceChildren(...albumList.map((a,i)=>option(a.id,String(i+1).padStart(2,'0')+' · '+a.title)));
  if(albums.includes(preferred))picker.value=preferred;
  drawAlbumEditor(keepFields);
  $('delete-album').replaceChildren(...albumList.map(a=>option(a.id,a.title)));
  if(albums.includes(deleteId))$('delete-album').value=deleteId;
  drawAlbumRemoval();
}
function drawAlbumEditor(keepFields=false){
  const index=albums.indexOf($('edit-album-picker').value);
  const album=albumList[index];
  if(!album)return;
  if(!keepFields){
    $('edit-album-title').value=album.title;
    $('edit-album-desc').value=album.desc;
  }
  $('album-order-position').textContent=(index+1)+' / '+albums.length;
  $('album-move-up').disabled=index===0;
  $('album-move-down').disabled=index===albums.length-1;
}
function moveManagedAlbum(direction,button){
  const picker=$('edit-album-picker'), id=picker.value;
  try{
    const next=catalogApi.moveAlbum(makeCatalog(),id,direction);
    if(next.albums===albumList)return;
    const deleteId=$('delete-album').value;
    acceptAlbumChange(next);
    redrawAlbumManager(id,{keepFields:true,deleteId});
    if(button.disabled)picker.focus();
    albumMessage('‘'+names[id]+'’ 앨범을 '+(albums.indexOf(id)+1)+'번째로 옮겼어요.');
  }catch(e){albumMessage(e.message,true);}
}
function drawAlbumRemoval(){
  const id=$('delete-album').value;
  const count=works.filter(p=>p.categories.includes(id)).length;
  const last=albums.length===1;
  $('delete-album-info').textContent=last?'앨범은 하나 이상 남겨야 해요.':count?'숨김 작품을 포함해 '+count+'개를 옮깁니다. 작품은 삭제되지 않아요.':'비어 있는 앨범이에요.';
  $('move-album-label').hidden=!count||last;
  $('move-album').replaceChildren(option('','옮길 앨범 선택'),...albumList.filter(a=>a.id!==id).map(a=>option(a.id,a.title)));
  $('confirm-delete-album').disabled=last||count>0;
}
function albumMessage(message,error=false){
  $('album-manager-status').textContent=message;
  $('album-manager-status').classList.toggle('error',error);
}
function acceptAlbumChange(next){
  const active=works.find(p=>p.id===current?.id);
  works=next.projects;
  setAlbums(next.albums);
  if(active)select(works.find(p=>p.id===active.id),{open:false,keepPanel:true});
  else resetSelection();
  ordering=false;
  markChanged();
  draw();
}
$('manage-albums').onclick=()=>{
  if(!loaded||imageBusy||refreshing)return;
  if(dirty){
    if(!confirm('현재 작품을 목록에 적용하고 앨범 관리를 열까요?')||!apply())return;
  }
  albumMessage('');
  redrawAlbumManager($('filter').value);
  $('album-manager').showModal();
};
$('close-album-manager').onclick=()=>$('album-manager').close();
$('edit-album-picker').onchange=()=>{drawAlbumEditor();albumMessage('');};
$('album-move-up').onclick=e=>moveManagedAlbum(-1,e.currentTarget);
$('album-move-down').onclick=e=>moveManagedAlbum(1,e.currentTarget);
$('album-edit-form').onsubmit=e=>{
  e.preventDefault();
  const id=$('edit-album-picker').value;
  try{
    const next=catalogApi.editAlbum(makeCatalog(),id,$('edit-album-title').value,$('edit-album-desc').value);
    acceptAlbumChange(next);
    redrawAlbumManager(id);
    albumMessage('앨범 이름과 설명을 저장했어요. 공개 사이트에는 ‘사이트 반영’ 후 적용돼요.');
  }catch(e){albumMessage(e.message,true);}
};
$('delete-album').onchange=drawAlbumRemoval;
$('move-album').onchange=()=>{$('confirm-delete-album').disabled=!$('move-album').value;};
$('add-album').onclick=()=>{
  try{
    const next=catalogApi.addAlbum(makeCatalog(),$('new-album-title').value,$('new-album-desc').value,crypto.randomUUID());
    acceptAlbumChange(next);
    $('new-album-title').value='';$('new-album-desc').value='';
    redrawAlbumManager(next.albums.at(-1).id);
    albumMessage('앨범을 추가했어요. ‘사이트 반영’으로 변경 목록을 저장하세요.');
  }catch(e){albumMessage(e.message,true);}
};
$('confirm-delete-album').onclick=()=>{
  const id=$('delete-album').value,moveTo=$('move-album').value;
  try{
    const next=catalogApi.removeAlbum(makeCatalog(),id,moveTo);
    if(!confirm('‘'+names[id]+'’ 앨범을 삭제할까요?'+(moveTo?' 작품은 ‘'+names[moveTo]+'’ 앨범으로 이동해요.':'')))return;
    acceptAlbumChange(next);
    redrawAlbumManager(moveTo);
    albumMessage('앨범을 삭제했어요. ‘사이트 반영’으로 변경 목록을 저장하세요.');
  }catch(e){albumMessage(e.message,true);}
};
$('retry').onclick=refresh;
$('reload').onclick=()=>{
  if((dirty||changed)&&!confirm('이 탭에서 편집한 목록을 버리고 최신 작품을 다시 불러올까요?'))return;
  refresh();
};
$('editor').addEventListener('input',e=>{
  if(e.target.type==='file'||e.target.id==='description-image-url'||e.target.closest('.image-url-row'))return;
  markDirty();
});
$('editor').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.closest('.image-url-row')&&e.target.tagName==='INPUT'){
    e.preventDefault();e.target.closest('.image-url-row').querySelector('button').click();
  }
});
function invalid(field,message){
  const section=field.closest('[role=tabpanel]');
  openEditor();
  if(section)showPanel(section.id);
  const details=field.closest('details');if(details)details.open=true;
  status(message,true);field.focus();field.scrollIntoView({block:'center'});return false;
}

$('editor').onsubmit=e=>{e.preventDefault();if(!imageBusy)apply()};
$('remove').onclick=()=>{
  if(!current||imageBusy||!confirm('“'+current.title+'” 작품과 편집 중인 내용을 목록에서 삭제할까요? YouTube 원본은 유지돼요.'))return;
  works=works.filter(p=>p.id!==current.id);
  $('search').value='';$('filter').value='';ordering=false;
  resetSelection();markChanged();backToList();
};
$('publish').onclick=()=>{
  if(!loaded||imageBusy||refreshing)return;
  if(dirty){
    if(!confirm('현재 작품의 수정 내용을 목록에 적용하고 사이트 반영 방법을 열까요?'))return;
    if(!apply())return;
  }
  const bytes=catalogBytes(works);
  $('export-summary').textContent='전체 '+works.length+'개 · 숨김 '+works.filter(w=>w.draft).length+'개 · 앨범 '+albums.length+'개 · '+(bytes/1048576).toFixed(2)+' MB';
  $('copy-option').hidden=bytes>MAX_CLIPBOARD_BYTES;
  $('copy-option').open=false;
  $('output').hidden=true;
  notice(source==='site'?'배포본에서 불러왔어요. 최신 GitHub 파일을 확인한 후 반영하세요.':changed?'아직 사이트에 반영되지 않은 편집 목록이에요.':'변경 사항이 없어요. 현재 목록을 백업할 수 있어요.');
  $('export').showModal();
};
$('close').onclick=()=>$('export').close();
$('download').onclick=()=>{
  const url=URL.createObjectURL(new Blob([serialize()],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='works.json';$('export').append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  notice('다운로드한 파일을 확인하고 2단계에서 GitHub에 저장하세요.');
};
$('copy').onclick=async()=>{
  const text=serialize();
  if(new Blob([text]).size>MAX_CLIPBOARD_BYTES){notice('파일 크기가 커서 다운로드로 저장해야 해요.');return}
  $('output').value=text;$('output').hidden=false;$('output').focus();$('output').select();
  let copied=false;
  try{await navigator.clipboard.writeText(text);copied=true}catch{try{copied=document.execCommand('copy')}catch{}}
  $('output').hidden=copied;
  notice(copied?'복사했어요. GitHub 편집 화면에서 전체 선택 후 붙여넣으세요.':'선택된 내용을 복사한 뒤 GitHub 편집 화면에 붙여넣으세요.');
};
refresh();
