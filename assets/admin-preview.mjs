// The original file never leaves the browser. Only flattened previews are exported.
const maxSource = 20 * 1024 * 1024;
const maxPage = 240 * 1024;
const maxSide = 1600;
export const maxPdfPages = 24;
const pngMagic = [137, 80, 78, 71, 13, 10, 26, 10];

function canvasFor(width,height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw Error('지원하지 않는 이미지 크기입니다.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.ceil(width));
  canvas.height = Math.max(1,Math.ceil(height));
  return canvas;
}
function watermark(canvas) {
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const size=Math.max(9,Math.min(34,Math.min(width,height)*.044));
  const step=Math.max(22,size*8), line=Math.max(16,size*5);
  ctx.save();
  ctx.translate(width/2,height/2);
  ctx.rotate(-Math.PI/8);
  ctx.font='600 '+size+'px system-ui,sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.lineWidth=Math.max(1,size*.08);
  ctx.strokeStyle='rgba(0,0,0,.48)';
  ctx.fillStyle='rgba(255,255,255,.62)';
  const range=Math.hypot(width,height)/2;
  for(let y=0,row=0;y<range+line;y+=line,row++){
    for(let x=0;x<range+step;x+=step){
      for(const a of x ? [-x,x] : [0]) for(const b of y ? [-y,y] : [0]){
        const xx=a+(row%2?step/2:0);
        ctx.strokeText('MINSEOK CHAE · PREVIEW',xx,b);
        ctx.fillText('MINSEOK CHAE · PREVIEW',xx,b);
      }
    }
  }
  ctx.restore();
}
function toBlob(canvas,format,quality) {
  return new Promise(resolve=>canvas.toBlob(resolve,format,quality));
}
function dataUrl(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('미리보기를 저장할 수 없습니다.'));
    reader.readAsDataURL(blob);
  });
}
async function encode(canvas) {
  let source=canvas;
  try{
    for(let i=0;i<5;i++){
      for(const format of ['image/webp','image/jpeg']){
        const blob=await toBlob(source,format,i===0?.86:.77);
        if(blob?.type===format&&blob.size<=maxPage)return await dataUrl(blob);
      }
      const next=canvasFor(source.width*.78,source.height*.78);
      next.getContext('2d').drawImage(source,0,0,next.width,next.height);
      if(source!==canvas)source.width=source.height=0;
      source=next;
    }
    throw Error('미리보기 한 장을 240KiB 이하로 줄이지 못했습니다.');
  }finally{
    if(source!==canvas)source.width=source.height=0;
  }
}
async function fromPng(file,header) {
  const width=new DataView(header.buffer,header.byteOffset,header.byteLength).getUint32(16),height=new DataView(header.buffer,header.byteOffset,header.byteLength).getUint32(20);
  if(!width||!height||width>8192||height>8192||width*height>32000000)
    throw Error('PNG는 가로·세로 8,192px, 총 3,200만 픽셀 이하만 첨부할 수 있어요.');
  const longSide=Math.max(width,height);
  const ratio=Math.min(maxSide/longSide,Math.max(1,320/longSide));
  const canvas=canvasFor(width*ratio,height*ratio);
  if(typeof createImageBitmap!=='function')throw Error('최신 Chrome, Edge, Safari에서 다시 시도해 주세요.');
  const bitmap=await createImageBitmap(new Blob([file],{type:'image/png'}),{resizeWidth:canvas.width,resizeHeight:canvas.height,resizeQuality:'high'});
  try{
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    watermark(canvas);
    return {kind:'png',pages:[await encode(canvas)]};
  }finally{
    bitmap.close();canvas.width=canvas.height=0;
  }
}
async function fromPdf(file,progress) {
  let lib;
  try{lib=await import('./pdfjs/pdf.min.mjs');}
  catch{throw Error('PDF 변환 도구를 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.');}
  const assets=new URL('./pdfjs/',import.meta.url);
  lib.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',assets).href;
  const task=lib.getDocument({
    data:new Uint8Array(await file.arrayBuffer()),
    cMapUrl:new URL('cmaps/',assets).href,cMapPacked:true,
    standardFontDataUrl:new URL('standard_fonts/',assets).href,
    iccUrl:new URL('iccs/',assets).href,
    useWasm:false,isEvalSupported:false,enableXfa:false,
    stopAtErrors:true
  });
  task.onPassword=()=>{void task.destroy().catch(()=>{});};
  try{
    const pdf=await task.promise;
    if(pdf.numPages<1||pdf.numPages>maxPdfPages)
      throw Error('PDF는 파일 하나에 '+maxPdfPages+'페이지까지 첨부할 수 있어요.');
    const pages=[];
    for(let n=1;n<=pdf.numPages;n++){
      progress(n,pdf.numPages);
      const page=await pdf.getPage(n),initial=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(3,maxSide/Math.max(initial.width,initial.height))});
      const canvas=canvasFor(viewport.width,viewport.height);
      try{
        await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,background:'#fff'}).promise;
        watermark(canvas);
        pages.push(await encode(canvas));
      }finally{
        canvas.width=canvas.height=0;page.cleanup();
      }
    }
    return {kind:'pdf',pages};
  }catch(error){
    if(error?.name==='PasswordException'||task.destroyed)throw Error('암호가 걸린 PDF는 미리보기로 만들 수 없어요.');
    if(['InvalidPDFException','FormatError'].includes(error?.name))throw Error('손상되었거나 지원되지 않는 PDF입니다.');
    throw error;
  }finally{
    await task.destroy().catch(()=>{});
  }
}
export async function convertPreview(file,progress=()=>{}) {
  if(!file.size||file.size>maxSource)throw Error('빈 파일이거나 파일당 20MiB 제한을 초과했어요.');
  const header=new Uint8Array(await file.slice(0,1024).arrayBuffer());
  // Use file contents as well as the supported extension.
  if(/\.png$/i.test(file.name)&&header.length>=24&&pngMagic.every((byte,i)=>header[i]===byte)&&String.fromCharCode(...header.slice(12,16))==='IHDR')
    return fromPng(file,header);
  if(/\.pdf$/i.test(file.name)&&new TextDecoder().decode(header).includes('%PDF-'))
    return fromPdf(file,progress);
  throw Error('정상적인 PNG 또는 PDF 파일만 첨부할 수 있어요.');
}
