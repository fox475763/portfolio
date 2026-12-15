// Personal Archive CMS — Cloudflare Pages Functions + private R2.
// No credentials are stored in this repository.
const MANIFEST = "archive/projects.json";
const CHUNK = 16 * 1024 * 1024;
const MAX_JSON = 4 * 1024 * 1024;
const MAX_IMAGE = 10 * 1024 * 1024;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mediaName = /^[a-f0-9-]{36}\.(mp4|jpg|png|webp)$/i;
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
async function load(env,request){
  const object=await env.ARCHIVE_MEDIA.get(MANIFEST);
  if(object){const value=await object.json();return {projects:value.projects,revision:object.etag,updated:value.updated};}
  const response=await env.ASSETS.fetch(new URL("/archive-seed.json",request.url));
  if(!response.ok)fail(503,"Original archive data unavailable.");
  const projects=await response.json();
  if(!Array.isArray(projects))fail(503,"Invalid original archive.");
  return {projects,revision:"seed",updated:null};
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
    if(p.mediaData)fail(400,"Embedded video data is not supported. Upload the original file instead.");
  }
}
function keyOf(name){if(!mediaName.test(name)||!uuid.test(name.split(".")[0]))fail(400,"Invalid media ID.");return "media/"+name.toLowerCase();}
function uploadId(url){const id=url.searchParams.get("uploadId");if(!id||id.length>2048)fail(400,"Invalid upload ID.");return id;}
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
export async function onRequest({request,env}){
  try{
    const url=new URL(request.url),path=url.pathname.replace(/^\/api\/archive\/?/,"").split("/").filter(Boolean),method=request.method;
    if(!env.ARCHIVE_MEDIA)fail(503,"R2 bucket binding ARCHIVE_MEDIA is not configured.");
    const bucket=env.ARCHIVE_MEDIA;
    if(path[0]==="projects"&&path.length===1&&method==="GET"){
      const data=await load(env,request);
      return json({projects:data.projects.filter(p=>!p.draft),updated:data.updated});
    }
    if(path[0]==="media"&&path.length===2&&["GET","HEAD"].includes(method))return await serveMedia(request,bucket,path[1]);
    if(path[0]!=="admin")fail(404,"Not found.");
    await authorized(request,env);
    if(path[1]==="projects"&&path.length===2&&method==="GET")return json(await load(env,request));
    if(path[1]==="projects"&&path.length===2&&method==="PUT"){
      const input=await bodyJson(request);validate(input.projects);
      const previous=await load(env,request);
      if(input.revision!==previous.revision)fail(409,"Another change was saved. Reload the project list before saving again.");
      const updated=new Date().toISOString();
      // Preserve prior manifest, and reject concurrent writes atomically.
      if(previous.revision!=="seed")await bucket.put("archive/history/"+Date.now()+"-"+crypto.randomUUID()+".json",JSON.stringify(previous),{httpMetadata:{contentType:"application/json"}});
      const options={httpMetadata:{contentType:"application/json"},onlyIf:previous.revision==="seed"?{etagDoesNotMatch:"*"}:{etagMatches:previous.revision}};
      const saved=await bucket.put(MANIFEST,JSON.stringify({projects:input.projects,updated}),options);
      if(!saved)fail(409,"Another change was saved. Reload before trying again.");
      return json({revision:saved.etag,updated});
    }
    if(path[1]==="image"&&path.length===2&&method==="POST"){
      const types={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"},type=request.headers.get("Content-Type"),ext=types[type];
      if(!ext)fail(415,"JPEG, PNG or WebP required.");
      const data=await bytes(request,MAX_IMAGE);
      if(!data.length)fail(400,"Empty image.");
      // Reject obvious mismatches; only image MIME types are ever served.
      const ok=ext==="jpg"?data[0]===255&&data[1]===216:ext==="png"?data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71:data[0]===82&&data[1]===73&&data[2]===70&&data[3]===70&&data[8]===87&&data[9]===69&&data[10]===66&&data[11]===80;
      if(!ok)fail(415,"Invalid image file.");
      const name=crypto.randomUUID()+"."+ext;
      await bucket.put(keyOf(name),data,{httpMetadata:{contentType:type}});
      return json({url:"api/archive/media/"+name},201);
    }
    if(path[1]==="upload"&&path.length===2&&method==="POST"){
      const input=await bodyJson(request,4096);
      if(!Number.isSafeInteger(input.size)||input.size<=0||input.size>CHUNK*10000)fail(413,"Unsupported video size.");
      const name=crypto.randomUUID()+".mp4";
      const upload=await bucket.createMultipartUpload(keyOf(name),{httpMetadata:{contentType:"video/mp4"}});
      return json({name,uploadId:upload.uploadId,partSize:CHUNK},201);
    }
    if(path[1]==="upload"&&path.length===3){
      const name=path[2];if(!name.endsWith(".mp4"))fail(400,"Invalid video ID.");
      const upload=bucket.resumeMultipartUpload(keyOf(name),uploadId(url));
      if(method==="PUT"){
        const n=Number(url.searchParams.get("partNumber"));
        if(!Number.isInteger(n)||n<1||n>10000)fail(400,"Invalid part number.");
        const data=await bytes(request,CHUNK);
        if(!data.length)fail(400,"Empty video part.");
        return json(await upload.uploadPart(n,data));
      }
      if(method==="POST"){
        const input=await bodyJson(request,2*1024*1024),parts=input.parts;
        if(!Array.isArray(parts)||!parts.length||parts.length>10000||parts.some((p,i)=>!p||p.partNumber!==i+1||typeof p.etag!=="string"||p.etag.length>256))fail(400,"Invalid upload parts.");
        const object=await upload.complete(parts);
        return json({url:"api/archive/media/"+name,size:object.size},201);
      }
      if(method==="DELETE"){await upload.abort();return json({aborted:true});}
    }
    fail(404,"Not found.");
  }catch(error){
    if(error instanceof HttpError)return json({error:error.message},error.status);
    console.error("Archive API request failed",error?.name||"Error");
    return json({error:"Cloudflare storage request failed. Please check configuration or retry."},500);
  }
}
