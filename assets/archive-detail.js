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
function renderDetail(p){const {detailAlbum,projectBack,labels,projects,albumWorks,$}=getContext();releaseLocalPlayer();const d=$('#detail-page');d.replaceChildren();const back=make('a','back-link',detailAlbum?'← '+detailAlbum.title:'← Work index');back.href=projectBack;d.append(back);const heading=make('header','project-heading'),title=make('div');title.append(make('span','section-kicker',p.label||p.categories.map(c=>labels[c]).join(' / ')));const h=make('h1','',p.title);h.tabIndex=-1;title.append(h);heading.append(title,make('span','year',p.year||''));d.append(heading);
const media=make('div','detail-media');media.append(cover(p,false));d.append(media);const note=make('div','media-note'),videoId=ytId(p.video),videoUrl=safeUrl(p.video,true);const localVideo=!!p.localVideo;const videoOK=localVideo||(videoId&&p.embeddable!==false)||videoUrl&&/\.(mp4|webm|ogv)(?:[?#]|$)/i.test(videoUrl);const noteText=make('span');if(videoId){media.classList.add('youtube-media');note.classList.add('youtube-note')}else if(localVideo){media.classList.add('local-film-media')}else if(p.kind==='web'){media.classList.add('website-media')}let status='';if(videoOK){const playButton=make('button','media-action','▶  Play video');playButton.type='button';playButton.addEventListener('click',()=>{if(videoId){playYoutube(media,p,noteText);return}if(localVideo){playLocalVideo(media,p,noteText);return}const player=make('video');player.src=videoUrl;player.controls=true;player.autoplay=true;player.playsInline=true;media.replaceChildren(player);player.focus()});media.append(playButton);status=videoId?(/^https?:$/.test(location.protocol)?'YouTube · 클릭하면 웹사이트에서 재생됩니다.':'YouTube 내부 재생은 웹에 배포한 후 이용할 수 있습니다.'):'Video · 클릭하여 재생'}else if(p.kind==='film'&&videoId)status='YouTube에서 영상 보기';noteText.textContent=status;note.append(noteText);const link=safeUrl(p.url)||(videoId?'https://www.youtube.com/watch?v='+videoId:'');if(link){const a=make('a','action-link',(videoId&&!safeUrl(p.url)?'Watch on YouTube ↗':({web:'Visit website ↗',game:'Play game ↗',software:'View application ↗',film:videoId?'Watch on YouTube ↗':'Watch externally ↗'})[p.kind])||'View project ↗');a.href=link;a.target='_blank';a.rel='noopener noreferrer';note.append(a)}d.append(note);
const overview=make('section','detail-overview'),intro=make('div'),facts=make('dl','facts');intro.append(make('h2','','Overview'),make('p','',p.text||''));const f=(k,v)=>{if(!v)return;const row=make('div');row.append(make('dt','',k),make('dd','',v));facts.append(row)};f('Type',p.categories.map(c=>labels[c]||c).join(' / '));f(p.youtube?'Published':'Year',p.published||p.year);f('Duration',p.duration);f('Tools',p.tools);f('Role',p.role);overview.append(intro,facts);d.append(overview);
const lead=make('div','detail-lead'),copy=make('div','detail-copy'),visualCol=make('div','detail-visual-col');
copy.append(heading);
const summary=intro.querySelector('p');summary.classList.add('project-summary');
const primary=note.querySelector('.action-link');if(primary){if(p.kind==='web')primary.classList.add('website-visit-link');copy.append(primary);}
visualCol.append(media,note);lead.append(copy,visualCol);d.insertBefore(lead,overview);if(summary.textContent.trim()){const summarySection=make('section','project-summary-section');if(p.kind==='web')summarySection.append(make('h2','','Overview'));summarySection.append(summary);d.insertBefore(summarySection,overview);}overview.replaceChildren(make('h2','','Project information'),facts);
appendDetailGalleries(p,d,overview);
if(p.kind==='web')d.append(overview);
const list=detailAlbum?albumWorks(detailAlbum):projects,next=list[(list.indexOf(p)+1)%list.length],end=make('div','detail-next');end.append(back.cloneNode(true));if(next&&next!==p){const a=make('a');a.href='#project/'+encodeURIComponent(next.id);a.append(make('small','','NEXT ENTRY'),document.createTextNode(next.title+' ↗'));end.append(a)}d.append(end);return h}
return renderDetail;
};
