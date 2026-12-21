// Shared by the visitor archive, editor and deployment build.
((root) => {
  'use strict';
  const defaults = [
    {id:'3d',title:'3D Animation',desc:'3D 애니메이션과 움직이는 이미지 작업.',art:'film-art'},
    {id:'film',title:'Film & Video',desc:'실사 영상, 촬영과 편집 작업.',art:'film-art'},
    {id:'web',title:'Website',desc:'웹을 매체로 만든 디자인과 디지털 경험.',art:'film-art'},
    {id:'popup',title:'Contents',desc:'다양한 인터랙티브 콘텐츠와 실험적인 작업을 기록하는 앨범.',art:'popup-art'}
  ];
  const reserved = new Set(['all','other','ui','brand','interactive','experiments','constructor','prototype']);
  const maxAlbums = 30;
  const albumId = id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 48 && !reserved.has(id);
  const titleKey = title => title.normalize('NFKC').trim().toLowerCase();
  const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const strings = value => Array.isArray(value) && value.every(x => typeof x === 'string');
  const optionalStrings = value => value === undefined || strings(value);
  const projectText = ['text','year','label','tools','url','video','cover','published','kind','mock','duration','role'];
  const optionalText = (value, fields) => fields.every(field => value[field] === undefined || typeof value[field] === 'string');
  const previewData = /^data:image\/(?:webp|jpeg);base64,[a-z0-9+/]+={0,2}$/i;
  const previewAsset = /^assets\/catalog\/[a-f0-9]{64}\.(?:webp|jpg)$/;
  const previewPage = value => typeof value === 'string' && (previewAsset.test(value) ||
    (value.length <= 327704 && previewData.test(value)));
  const previews = value => value === undefined || (Array.isArray(value) && value.length <= 12 &&
    value.every(item => record(item) && Object.keys(item).length === 2 && ['png','pdf'].includes(item.kind) &&
      Array.isArray(item.pages) && item.pages.length >= 1 && item.pages.length <= (item.kind==='png'?1:24) &&
      item.pages.every(previewPage)));
  function read(data) {
    const legacy = Array.isArray(data);
    if (!legacy && (!record(data) || data.version !== 1)) throw Error('Unsupported archive format');
    const projects = legacy ? data : data.projects;
    const albums = legacy ? defaults : data.albums;
    if (!Array.isArray(albums) || !albums.length || albums.length > maxAlbums ||
        !albums.every(a => record(a) && albumId(a.id) && typeof a.title === 'string' && a.title.trim() &&
          a.title.length <= 60 && typeof a.desc === 'string' && a.desc.length <= 180 &&
          ['film-art','popup-art'].includes(a.art)) ||
        new Set(albums.map(a => a.id)).size !== albums.length ||
        new Set(albums.map(a => titleKey(a.title))).size !== albums.length) throw Error('Invalid albums');
    if (!Array.isArray(projects) || !projects.every(p => record(p) && typeof p.id === 'string' && p.id &&
        typeof p.title === 'string' && strings(p.categories) && optionalText(p,projectText) &&
        previews(p.protectedPreviews) && optionalStrings(p.descriptionImages) && optionalStrings(p.descriptionImageCaptions) &&
        (p.sections === undefined || (Array.isArray(p.sections) && p.sections.every(s =>
          record(s) && typeof s.title === 'string' && optionalText(s,['text']) &&
          optionalStrings(s.images) && optionalStrings(s.imageCaptions))))) ||
        new Set(projects.map(p => p.id)).size !== projects.length) throw Error('Invalid projects');
    return {version:1,albums:albums.map(({id,title,desc,art})=>({id,title,desc,art})),projects};
  }
  function addAlbum(catalog, title, desc, uuid) {
    title = title.trim();
    desc = desc.trim();
    if (!title || title.length > 60 || desc.length > 180) throw Error('앨범 이름과 설명 길이를 확인하세요.');
    if (catalog.albums.length >= maxAlbums) throw Error('앨범은 최대 30개까지 만들 수 있어요.');
    if (catalog.albums.some(a=>titleKey(a.title)===titleKey(title))) throw Error('이미 같은 이름의 앨범이 있어요.');
    const id = 'album-' + uuid;
    return read({...catalog,albums:[...catalog.albums,{id,title,desc,art:'popup-art'}]});
  }
  function removeAlbum(catalog, id, moveTo) {
    const albums = catalog.albums.filter(a=>a.id!==id);
    if (albums.length === catalog.albums.length) throw Error('앨범을 찾을 수 없어요.');
    if (!albums.length) throw Error('앨범은 하나 이상 남겨야 해요.');
    if (catalog.projects.some(p=>p.categories.includes(id)) && !albums.some(a=>a.id===moveTo))
      throw Error('이 앨범의 작품을 옮길 앨범을 선택하세요.');
    const projects = catalog.projects.map(p=>p.categories.includes(id)
      ? {...p,categories:[...new Set(p.categories.map(c=>c===id?moveTo:c))]} : p);
    return read({...catalog,albums,projects});
  }
  const api = {read, addAlbum, removeAlbum, previewPage};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.archiveCatalog = api;
})(globalThis);
