"use strict";
window.archiveMediaFactory=function({make,safeUrl,ytId}){
let localPlayerUrl='',youtubeApiPromise=null;
function youtubeApi(){if(window.YT&&typeof YT.Player==='function')return Promise.resolve(YT);if(youtubeApiPromise)return youtubeApiPromise;youtubeApiPromise=new Promise((resolve,reject)=>{let timer;const cleanup=()=>{clearTimeout(timer);if(window.onYouTubeIframeAPIReady===finish)delete window.onYouTubeIframeAPIReady};const finish=()=>{cleanup();resolve(window.YT)};window.onYouTubeIframeAPIReady=finish;const script=make('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.referrerPolicy='strict-origin-when-cross-origin';script.onerror=()=>{cleanup();script.remove();reject(new Error('YouTube API unavailable'))};timer=setTimeout(()=>{cleanup();script.remove();reject(new Error('YouTube API timeout'))},12000);document.head.append(script)}).catch(e=>{youtubeApiPromise=null;throw e});return youtubeApiPromise}
function showYoutubeMessage(media,p,message){media.classList.remove('is-playing');const box=make('div','youtube-message');box.setAttribute('role','status');box.append(make('span','',message));const link=make('a','','YouTube에서 보기 ↗');link.href='https://www.youtube.com/watch?v='+ytId(p.video);link.target='_blank';link.rel='noopener';box.append(link);media.replaceChildren(box)}
function playYoutube(media,p,note){
 if(!/^https?:$/.test(location.protocol)){note.textContent='YouTube 내부 재생은 웹에 배포된 주소에서 지원됩니다. 현재는 YouTube에서 바로 보기 링크를 이용해 주세요.';return}
 const id=ytId(p.video),player=make('iframe');const u=new URL('https://www.youtube-nocookie.com/embed/'+id);u.search=new URLSearchParams({autoplay:'1',playsinline:'1',rel:'0',enablejsapi:'1',origin:location.origin}).toString();
 player.title=p.title+' video';player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';player.allowFullscreen=true;player.addEventListener('error',()=>{if(player.isConnected)showYoutubeMessage(media,p,'YouTube 재생기를 불러오지 못했습니다.')},{once:true});player.referrerPolicy='strict-origin-when-cross-origin';player.src=u.href;
 media.classList.add('is-playing');media.replaceChildren(player);note.textContent='YouTube · 영상 품질은 플레이어의 설정에서 선택할 수 있습니다.';
 // The iframe works independently if the optional JS API cannot load.
 youtubeApi().then(api=>{if(!player.isConnected||!media.contains(player))return;new api.Player(player,{events:{onError:e=>{if(!player.isConnected)return;const msg=e.data===153?'재생 출처를 확인할 수 없습니다. 웹 주소와 브라우저의 리퍼러 설정을 확인해 주세요.':([101,150].includes(e.data)?'이 영상은 외부 웹사이트 재생이 허용되지 않습니다.':e.data===100?'영상이 비공개이거나 삭제되었습니다.':'현재 영상 재생이 제한되어 있습니다.');showYoutubeMessage(media,p,msg+' (오류 '+e.data+')')},onAutoplayBlocked:()=>{if(player.isConnected)note.textContent='자동 재생이 제한되었습니다. 플레이어의 재생 버튼을 눌러 주세요.'}}})}).catch(()=>{});
}
// V0.13: separate video assets; legacy embedded projects remain readable.

function validMediaPath(s){return typeof s==='string'&&/^assets\/videos\/[a-z0-9-]+\.mp4$/i.test(s)}
function releaseLocalPlayer(){const v=document.querySelector('#detail-page video');if(v){v.pause();v.removeAttribute('src');v.load()}if(localPlayerUrl){URL.revokeObjectURL(localPlayerUrl);localPlayerUrl=''}}
function playLocalVideo(media,p,note){releaseLocalPlayer();let url='';try{
 if(validMediaPath(p.mediaPath)){url=safeUrl(p.mediaPath,true)}
 else if(p.mediaData&&/^data:video\/mp4;base64,[a-z0-9+/=]+$/i.test(p.mediaData)){const raw=p.mediaData.slice(p.mediaData.indexOf(',')+1),chunks=[];for(let start=0;start<raw.length;start+=1048576){const part=atob(raw.slice(start,start+1048576)),arr=new Uint8Array(part.length);for(let i=0;i<part.length;i++)arr[i]=part.charCodeAt(i);chunks.push(arr)}url=URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}));localPlayerUrl=url}
 if(!url)throw new Error('영상 파일을 찾을 수 없습니다. index.html과 assets 폴더를 함께 보관해 주세요.');
 const player=make('video');player.controls=true;player.playsInline=true;player.preload='metadata';player.setAttribute('aria-label',p.title);player.addEventListener('error',()=>{if(!player.isConnected)return;const code=player.error?.code;note.textContent=code===4||code===2?'영상을 불러올 수 없습니다. assets/videos 폴더에 원본 파일이 있는지, 또는 브라우저가 영상 코덱을 지원하는지 확인해 주세요.':'영상 재생 중 오류가 발생했습니다.';});player.addEventListener('loadedmetadata',()=>{if(player.isConnected)note.textContent='MP4 · 원본 화질 및 비율로 재생'});media.replaceChildren(player);media.classList.add('is-playing');note.textContent='MP4 · 영상 불러오는 중…';player.src=url;player.play().catch(()=>{if(player.isConnected&&!player.error)note.textContent='플레이어의 재생 버튼을 눌러 주세요.'});player.focus()
 }catch(e){note.textContent=e.message}}


return {releaseLocalPlayer,playYoutube,playLocalVideo};
};
