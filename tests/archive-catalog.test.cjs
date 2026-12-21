const test=require('node:test');
const assert=require('node:assert/strict');
const {read,addAlbum,editAlbum,moveAlbum,removeAlbum}=require('../assets/archive-catalog.js');
const source=require('../works.json');
const projects=Array.isArray(source)?source:source.projects;
const catalog=read(source);
const uuid='aaaa1111-1111-4111-8111-111111111111';

test('reads source and legacy snapshots without rewriting projects',()=>{
  assert.strictEqual(catalog.projects,projects);
  assert.deepEqual(read(require('../archive-seed.json')).albums.map(a=>a.id),['3d','film','web','popup']);
  assert.deepEqual(read(JSON.parse(JSON.stringify(catalog))),catalog);
});
test('adds a Korean title with a stable route and rejects duplicate names',()=>{
  const next=addAlbum(catalog,'  사진  ',' 기록 ',uuid);
  assert.deepEqual(next.albums.at(-1),{id:'album-'+uuid,title:'사진',desc:'기록',art:'popup-art'});
  assert.strictEqual(next.projects,projects);
  assert.throws(()=>addAlbum(next,'사진','',uuid),/이미/);
  assert.throws(()=>read({...catalog,albums:[]}),/albums/);
});
test('deleting an occupied album requires a destination and preserves work order and fields',()=>{
  const current=read([{id:'one',title:'One',draft:true,categories:['3d','web','brand','film'],descriptionImages:['https://example.com/a.png']},{id:'two',title:'Two',categories:['film']}]);
  assert.throws(()=>removeAlbum(current,'3d'),/옮길/);
  const next=removeAlbum(current,'3d','web');
  assert.deepEqual(next.projects,[{...current.projects[0],categories:['web','brand','film']},current.projects[1]]);
  assert.deepEqual(current.projects[0].categories,['3d','web','brand','film']);
  assert.equal(removeAlbum(next,'popup').projects.length,2);
  assert.throws(()=>removeAlbum({...next,albums:[next.albums[0]]},next.albums[0].id),/하나 이상/);
});
test('rejects ambiguous project IDs and malformed gallery data',()=>{
  const data=[{id:'one',title:'One',categories:['3d']}];
  assert.throws(()=>read([...data,...data]),/projects/);
  assert.throws(()=>read([{...data[0],sections:[{title:'Output',images:[null]}]}]),/projects/);
});

test('editing an album keeps its URL, cover style, and project assignments',()=>{
  const a=catalog.albums[0], b=catalog.albums[1];
  const next=editAlbum(catalog,a.id,'  애니메이션  ','  작업 노트 ');
  assert.deepEqual(next.albums[0],{...a,title:'애니메이션',desc:'작업 노트'});
  assert.deepEqual(next.albums.slice(1),catalog.albums.slice(1));
  assert.strictEqual(next.projects,catalog.projects);
  assert.deepEqual(editAlbum(catalog,a.id,a.title,a.desc),catalog);
  assert.throws(()=>editAlbum(catalog,a.id,b.title.toUpperCase(),' '),/이미/);
  assert.throws(()=>editAlbum(catalog,a.id,'  ',' '),/이름/);
  assert.throws(()=>editAlbum(catalog,'missing','new name',' '),/찾을 수/);
});
test('reordering swaps neighboring albums without changing work data',()=>{
  const ids=catalog.albums.map(a=>a.id),[a,b,...rest]=ids;
  const next=moveAlbum(catalog,b,-1);
  assert.deepEqual(next.albums.map(a=>a.id),[b,a,...rest]);
  assert.strictEqual(next.projects,catalog.projects);
  assert.deepEqual(moveAlbum(next,b,1),catalog);
  assert.strictEqual(moveAlbum(catalog,a,-1),catalog);
  assert.strictEqual(moveAlbum(catalog,ids.at(-1),1),catalog);
  assert.throws(()=>moveAlbum(catalog,a,0),/이동 방향/);
});
