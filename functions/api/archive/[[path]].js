// Personal Archive V0.15 — YouTube-only CMS. D1 stores metadata, not video.
const MAX_JSON=1500000;
const MANIFEST="archive/projects.json";
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mediaName=/^[a-f0-9-]{36}\.(mp4|jpg|png|webp)$/i;
const categories = new Set(["3d","film","web","popup","brand","interactive","experiments","ui"]);
const kinds = new Set(["film","web","software","game","visual","experiment"]);
class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
function fail(status,message){throw new HttpError(status,message);}
function json(value,status=200){
  return new Response(JSON.stringify(value),{status,headers:{
    "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"
  }});
}
async function bytes(request,limit){
  const length=request.headers.get("Content-Length");
  if(length!==null && (!/^\d+$/.test(length)||Number(length)>limit))fail(413,"File or request is too large.");
  if(!request.body)fail(400,"Missing request body.");
  const reader=request.body.getReader();let total=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();fail(413,"File or request is too large.");}chunks.push(value);}}finally{reader.releaseLock();}
  const result=new Uint8Array(total);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}
  return result;
}
async function bodyJson(request,limit=MAX_JSON){try{return JSON.parse(new TextDecoder().decode(await bytes(request,limit)));}catch(e){if(e instanceof HttpError)throw e;fail(400,"Invalid JSON.");}}
async function authorized(request,env){
  if(typeof env.ARCHIVE_ADMIN_TOKEN!=="string"||env.ARCHIVE_ADMIN_TOKEN.length<32)fail(503,"Administrator token is not configured.");
  const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)fail(403,"Cross-origin write not allowed.");
  const h=request.headers.get("Authorization")||"";
  if(!h.startsWith("Bearer ")||h.length>1024)fail(401,"Administrator authentication required.");
  const encoder=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(h.slice(7))));
  const b=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(env.ARCHIVE_ADMIN_TOKEN)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  if(diff!==0)fail(401,"Invalid administrator token.");
}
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
function validate(projects){
  if(!Array.isArray(projects)||projects.length>1000)fail(400,"Invalid project list.");
  const ids=new Set();
  for(const p of projects){
    if(!p||typeof p!=="object"||Array.isArray(p)||typeof p.id!=="string"||!/^[a-z0-9_-]{1,100}$/i.test(p.id)||ids.has(p.id))fail(400,"Invalid or duplicate project ID.");
    ids.add(p.id);
    if(typeof p.title!=="string"||!p.title.trim()||p.title.length>200)fail(400,"A valid title is required.");
    if(!Array.isArray(p.categories)||!p.categories.length||p.categories.some(c=>!categories.has(c)))fail(400,"Invalid album.");
    if(!kinds.has(p.kind))fail(400,"Invalid project type.");
    for(const k of ["text","year","label","tools","role","duration","published","url","video","cover","coverSource","mock"]){
      if(p[k]!==undefined && typeof p[k]!=="string")fail(400,"Invalid project field: "+k);
    }
    if((p.text||"").length>30000||(p.year||"").length>40||(p.video||"").length>2048||(p.url||"").length>2048)fail(400,"Project information too long.");
    for(const k of ["url","video"]){if(p[k]&&/^[a-z][a-z0-9+.-]*:/i.test(p[k])&&!/^https?:\/\//i.test(p[k]))fail(400,"Invalid link.");}
    if(p.sections!==undefined&&(!Array.isArray(p.sections)||p.sections.length>100||p.sections.some(s=>!s||typeof s.title!=="string"||(s.text!==undefined&&typeof s.text!=="string")||(s.images!==undefined&&(!Array.isArray(s.images)||s.images.some(i=>typeof i!=="string"))))))fail(400,"Invalid project sections.");
    if(p.video&&!youtubeId(p.video))fail(400,"영상은 YouTube 링크만 등록할 수 있습니다.");
    if(p.mediaData||p.mediaPath||p.localVideo)fail(400,"기존 MP4 작품은 YouTube 링크로 교체해 주세요.");
    if(p.draft!==undefined&&typeof p.draft!=="boolean")fail(400,"Invalid visibility.");
  }
}
function keyOf(name){if(!mediaName.test(name)||!uuid.test(name.split(".")[0]))fail(400,"Invalid media ID.");return "media/"+name.toLowerCase();}
function mime(name){return name.endsWith(".mp4")?"video/mp4":name.endsWith(".jpg")?"image/jpeg":name.endsWith(".png")?"image/png":"image/webp";}
function rangeOf(value,size){
  if(!value)return null;
  const m=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!m||(!m[1]&&!m[2])||!size)return false;
  let start,end;
  if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<=0)return false;start=Math.max(0,size-n);end=size-1;}
  else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return false;
  return {offset:start,length:end-start+1};
}
async function serveMedia(request,bucket,name){
  const key=keyOf(name),head=await bucket.head(key);
  if(!head)fail(404,"Media not found.");
  const headers=new Headers({"Content-Type":mime(name.toLowerCase()),"Accept-Ranges":"bytes","Cache-Control":"public, max-age=86400, immutable","ETag":head.httpEtag,"X-Content-Type-Options":"nosniff"});
  if(request.method==="HEAD"){headers.set("Content-Length",String(head.size));return new Response(null,{headers});}
  if(request.headers.get("If-None-Match")===head.httpEtag&&!request.headers.has("Range"))return new Response(null,{status:304,headers});
  const range=rangeOf(request.headers.get("Range"),head.size);
  if(range===false){headers.set("Content-Range","bytes */"+head.size);return new Response(null,{status:416,headers});}
  const object=await bucket.get(key,range?{range}:undefined);
  if(!object||!object.body)fail(404,"Media not found.");
  headers.set("Content-Length",String(range?range.length:head.size));
  if(range)headers.set("Content-Range","bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+head.size);
  return new Response(object.body,{status:range?206:200,headers});
}

const CREATE_CURRENT="CREATE TABLE IF NOT EXISTS archive_manifest (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, revision TEXT NOT NULL, updated TEXT NOT NULL)";
const CREATE_HISTORY="CREATE TABLE IF NOT EXISTS archive_history (revision TEXT PRIMARY KEY, payload TEXT NOT NULL, updated TEXT NOT NULL)";
const CREATE_TRIGGER="CREATE TRIGGER IF NOT EXISTS archive_backup BEFORE UPDATE ON archive_manifest BEGIN INSERT OR IGNORE INTO archive_history (revision,payload,updated) VALUES (OLD.revision,OLD.payload,OLD.updated); END";
async function init(db){
  await db.batch([db.prepare(CREATE_CURRENT),db.prepare(CREATE_HISTORY),db.prepare(CREATE_TRIGGER)]);
}
async function load(env,request){
  if(env.ARCHIVE_DB){
    try{
      const row=await env.ARCHIVE_DB.prepare("SELECT payload, revision, updated FROM archive_manifest WHERE id=1").first();
      if(row){const projects=JSON.parse(row.payload);if(!Array.isArray(projects))fail(503,"Saved archive is invalid.");return {projects,revision:row.revision,updated:row.updated};}
    }catch(e){if(!/no such table/i.test(String(e?.message||e)))throw e;}
  }
  if(env.ARCHIVE_MEDIA){
    const old=await env.ARCHIVE_MEDIA.get(MANIFEST);
    if(old){const data=await old.json();if(!Array.isArray(data.projects))fail(503,"Legacy archive is invalid.");return {projects:data.projects,revision:"legacy-"+old.etag,updated:data.updated||null};}
  }
  const response=await env.ASSETS.fetch(new URL("/archive-seed.json",request.url));
  if(!response.ok)fail(503,"Original archive data unavailable.");
  const projects=await response.json();
  if(!Array.isArray(projects))fail(503,"Original archive is invalid.");
  return {projects,revision:"seed",updated:null};
}
export async function onRequest({request,env}){
  try{
    const url=new URL(request.url),path=url.pathname.replace(/^\/api\/archive\/?/,"").split("/").filter(Boolean),method=request.method;
    if(path[0]==="projects"&&path.length===1&&method==="GET"){
      const data=await load(env,request);
      return json({projects:data.projects.filter(p=>!p.draft),updated:data.updated});
    }
    // Preserve read access to any previously uploaded files, but no new uploads.
    if(path[0]==="media"&&path.length===2&&["GET","HEAD"].includes(method)&&env.ARCHIVE_MEDIA)return await serveMedia(request,env.ARCHIVE_MEDIA,path[1]);
    if(path[0]!=="admin"||path[1]!=="projects"||path.length!==2)fail(404,"Not found.");
    await authorized(request,env);
    if(!env.ARCHIVE_DB)fail(503,"Cloudflare D1 바인딩 ARCHIVE_DB를 먼저 설정하세요.");
    if(method==="GET"){
      await init(env.ARCHIVE_DB);
      return json(await load(env,request));
    }
    if(method==="PUT"){
      const input=await bodyJson(request);
      if(!input||typeof input.revision!=="string")fail(400,"Invalid revision.");
      validate(input.projects);
      const payload=JSON.stringify(input.projects);
      if(new TextEncoder().encode(payload).length>MAX_JSON)fail(413,"작품 정보 용량 한도를 초과했습니다.");
      await init(env.ARCHIVE_DB);
      const previous=await load(env,request);
      if(previous.revision!==input.revision)fail(409,"다른 변경 사항이 저장되었습니다. 작품을 다시 불러와 주세요.");
      const revision=crypto.randomUUID(),updated=new Date().toISOString();
      let result;
      if(previous.revision==="seed"||previous.revision.startsWith("legacy-")){
        result=await env.ARCHIVE_DB.prepare("INSERT OR IGNORE INTO archive_manifest (id,payload,revision,updated) VALUES (1,?,?,?)").bind(payload,revision,updated).run();
      }else{
        result=await env.ARCHIVE_DB.prepare("UPDATE archive_manifest SET payload=?,revision=?,updated=? WHERE id=1 AND revision=?").bind(payload,revision,updated,previous.revision).run();
      }
      if(result.meta?.changes!==1)fail(409,"다른 변경 사항이 저장되었습니다. 새로 불러와 주세요.");
      return json({revision,updated});
    }
    fail(405,"Method not allowed.");
  }catch(error){
    if(error instanceof HttpError)return json({error:error.message},error.status);
    console.error("Archive API error",error?.name||"Error");
    return json({error:"데이터베이스 연결 또는 저장에 실패했습니다. Cloudflare 설정을 확인해 주세요."},500);
  }
}
