// Limit browser image commands to artwork; keep text, links and controls native.
const artworkImageSelector='img.cover-image, #detail-page .description-photo-figure img, #detail-page img.png-attachment';
function blockArtworkImageMenu(event){
  if(event.target instanceof Element&&event.target.matches(artworkImageSelector))event.preventDefault();
}
document.addEventListener('contextmenu',blockArtworkImageMenu,true);
document.addEventListener('dragstart',blockArtworkImageMenu,true);

window.archiveDetailFactory = function({make,safeUrl,ytId,cover,releaseLocalPlayer,playYoutube,playLocalVideo,getContext}) {
function appendDetailGalleries(p,d,overview){
// Description attachments are separate from cover images, video and existing project sections.
const descriptionPhotos=Array.isArray(p.descriptionImages)?p.descriptionImages.map((value,i)=>({url:safeUrl(value,true),caption:Array.isArray(p.descriptionImageCaptions)?p.descriptionImageCaptions[i]||'':''})).filter(photo=>photo.url):[];
let outputGallery=null;
if(descriptionPhotos.length){
  const gallery=make('section','description-photo-gallery');gallery.setAttribute('aria-label','작품 설명 사진');
  descriptionPhotos.forEach(({url,caption},i)=>{
    const figure=make('figure','description-photo-figure'),im=make('img');
    im.alt=p.title+' — 설명 사진 '+(i+1);im.loading='lazy';im.decoding='async';
    im.addEventListener('error',()=>figure.replaceChildren(make('p','description-photo-error','이미지를 불러올 수 없습니다.')),{once:true});
    im.src=url;figure.append(im);if(typeof caption==='string'&&caption.trim())figure.append(make('figcaption','photo-caption',caption));gallery.append(figure);
  });
  if(p.kind==='web'&&(p.sections||[]).some(s=>s.title==='Output'))outputGallery=gallery;else d.insertBefore(gallery,overview);
}
for(const section of p.sections||[]){
  if(!section||typeof section.title!=='string')continue;
  const sectionEl=make('section','detail-section');sectionEl.append(make('h2','',section.title));
  if(typeof section.text==='string'&&section.text.trim())sectionEl.append(make('p','section-description',section.text));
  const imgs=(Array.isArray(section.images)?section.images:[]).map((x,i)=>({url:safeUrl(x,true),caption:Array.isArray(section.imageCaptions)?section.imageCaptions[i]||'':''})).filter(x=>x.url);
  if(imgs.length){
    const gallery=make('div','detail-gallery');
    imgs.forEach(({url,caption},i)=>{const figure=make('figure','description-photo-figure'),im=make('img');im.src=url;im.loading='lazy';im.decoding='async';im.alt=section.title+' '+(i+1);im.addEventListener('error',()=>im.replaceWith(make('div','gallery-empty','이미지를 불러올 수 없습니다.')),{once:true});figure.append(im);if(typeof caption==='string'&&caption.trim())figure.append(make('figcaption','photo-caption',caption));gallery.append(figure)});
    sectionEl.append(gallery);
  }
  if(outputGallery&&section.title==='Output'){sectionEl.append(outputGallery);outputGallery=null;}
  d.append(sectionEl);
}
if(outputGallery)d.append(outputGallery);

}
function appendProtectedPreviews(p,root) {
  if(!p.protectedPreviews?.length)return;
  const gallery=make('section','protected-gallery');
  gallery.setAttribute('aria-label','첨부 미리보기');
  gallery.append(make('h2','','첨부 미디어'));
  if(p.protectedPreviews.some(preview=>preview.kind==='pdf'))
    gallery.append(make('p','protected-note','PDF는 원본 대신 워터마크가 적용된 미리보기로 표시됩니다.'));
  for(const [i,preview] of p.protectedPreviews.entries()){
    const pdf=preview.kind==='pdf';
    const box=make('figure',pdf?'protected-entry pdf-preview':'protected-entry');
    const frame=make('div','protected-frame');
    const image=make('img',pdf?'protected-image':'protected-image png-attachment');
    image.loading='lazy';image.decoding='async';image.draggable=false;
    const error=make('p','protected-error','미리보기를 불러오지 못했습니다.');
    error.hidden=true;error.setAttribute('role','status');
    if(pdf){
      frame.addEventListener('contextmenu',event=>event.preventDefault());
      frame.addEventListener('dragstart',event=>event.preventDefault());
      frame.addEventListener('copy',event=>event.preventDefault());
    }
    frame.append(image,error);
    const controls=make('figcaption','protected-controls');
    const name=(pdf?'PDF 미리보기 ':'PNG 이미지 ')+(i+1);
    const title=make('span','',name);
    controls.append(title);
    let page=0;
    const previous=make('button','','← 이전'),next=make('button','','다음 →');
    previous.type=next.type='button';
    previous.setAttribute('aria-label',name+' 이전 페이지');
    next.setAttribute('aria-label',name+' 다음 페이지');
    const count=make('span','protected-count');
    count.setAttribute('role','status');count.setAttribute('aria-live','polite');
    function showPage(target){
      page=Math.max(0,Math.min(preview.pages.length-1,target));
      const src=preview.pages[page];
      image.alt=p.title+' · '+name+(preview.kind==='pdf'?' · '+(page+1)+' 페이지':'');
      image.hidden=false;error.hidden=true;
      if(globalThis.archiveCatalog.previewPage(src))image.src=src;
      else{image.hidden=true;error.hidden=false;image.removeAttribute('src');}
      count.textContent=(page+1)+' / '+preview.pages.length;
      previous.disabled=page===0;next.disabled=page===preview.pages.length-1;
    }
    image.addEventListener('error',()=>{image.hidden=true;error.hidden=false;});
    previous.onclick=()=>showPage(page-1);next.onclick=()=>showPage(page+1);
    if(preview.pages.length>1){
      const paging=make('div','protected-paging');
      paging.append(previous,count,next);controls.append(paging);
    }
    showPage(0);
    box.append(frame,controls);gallery.append(box);
  }
  root.append(gallery);
}
function renderDetail(p){const {detailAlbum,projectBack,labels,projects,albumWorks,$}=getContext();releaseLocalPlayer();const d=$('#detail-page');d.replaceChildren();const back=make('a','back-link',detailAlbum?'← '+detailAlbum.title:'← Work index');back.href=projectBack;d.append(back);const heading=make('header','project-heading'),title=make('div');title.append(make('span','section-kicker',p.label||p.categories.map(c=>labels[c]).join(' / ')));const h=make('h1','',p.title);h.tabIndex=-1;title.append(h);heading.append(title,make('span','year',p.year||''));d.append(heading);
const media=make('div','detail-media');media.append(cover(p,false,true));d.append(media);const note=make('div','media-note'),videoId=ytId(p.video),videoUrl=safeUrl(p.video,true);const localVideo=!!p.localVideo;const videoOK=localVideo||(videoId&&p.embeddable!==false)||videoUrl&&/\.(mp4|webm|ogv)(?:[?#]|$)/i.test(videoUrl);const noteText=make('span');if(videoId){media.classList.add('youtube-media');note.classList.add('youtube-note')}else if(localVideo){media.classList.add('local-film-media')}else if(p.kind==='web'){media.classList.add('website-media')}let status='';if(videoOK){const playButton=make('button','media-action','▶  Play video');playButton.type='button';playButton.addEventListener('click',()=>{if(videoId){playYoutube(media,p,noteText);return}if(localVideo){playLocalVideo(media,p,noteText);return}const player=make('video');player.src=videoUrl;player.controls=true;player.autoplay=true;player.playsInline=true;media.replaceChildren(player);player.focus()});media.append(playButton);status=videoId?(/^https?:$/.test(location.protocol)?'YouTube · 클릭하면 웹사이트에서 재생됩니다.':'YouTube 내부 재생은 웹에 배포한 후 이용할 수 있습니다.'):'Video · 클릭하여 재생'}else if(p.kind==='film'&&videoId)status='YouTube에서 영상 보기';noteText.textContent=status;note.append(noteText);const link=safeUrl(p.url)||(videoId?'https://www.youtube.com/watch?v='+videoId:'');if(link){const a=make('a','action-link',(videoId&&!safeUrl(p.url)?'Watch on YouTube ↗':({web:'Visit website ↗',game:'Play game ↗',software:'View application ↗',film:videoId?'Watch on YouTube ↗':'Watch externally ↗'})[p.kind])||'View project ↗');a.href=link;a.target='_blank';a.rel='noopener noreferrer';note.append(a)}d.append(note);
const overview=make('section','detail-overview'),intro=make('div'),facts=make('dl','facts');intro.append(make('h2','','Overview'),make('p','',p.text||''));const f=(k,v)=>{if(!v)return;const row=make('div');row.append(make('dt','',k),make('dd','',v));facts.append(row)};f('Type',p.categories.map(c=>labels[c]||c).join(' / '));f(p.youtube?'Published':'Year',p.published||p.year);f('Duration',p.duration);f('Tools',p.tools);f('Role',p.role);overview.append(intro,facts);d.append(overview);
const lead=make('div','detail-lead'),copy=make('div','detail-copy'),visualCol=make('div','detail-visual-col');
copy.append(heading);
const summary=intro.querySelector('p');summary.classList.add('project-summary');
const primary=note.querySelector('.action-link');if(primary){if(p.kind==='web')primary.classList.add('website-visit-link');copy.append(primary);}
visualCol.append(media,note);lead.append(copy,visualCol);d.insertBefore(lead,overview);if(summary.textContent.trim()){const summarySection=make('section','project-summary-section');if(p.kind==='web')summarySection.append(make('h2','','Overview'));summarySection.append(summary);d.insertBefore(summarySection,overview);}overview.replaceChildren(make('h2','','Project information'),facts);
appendDetailGalleries(p,d,overview);
appendProtectedPreviews(p,d);
if(p.kind==='web')d.append(overview);
const list=detailAlbum?albumWorks(detailAlbum):projects,next=list[(list.indexOf(p)+1)%list.length],end=make('div','detail-next');end.append(back.cloneNode(true));if(next&&next!==p){const a=make('a');a.href='#project/'+encodeURIComponent(next.id);a.append(make('small','','NEXT ENTRY'),document.createTextNode(next.title+' ↗'));end.append(a)}d.append(end);return h}
return renderDetail;
};
