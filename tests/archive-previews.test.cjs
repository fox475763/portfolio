const assert=require('node:assert/strict');
const test=require('node:test');
const {read,previewPage}=require('../assets/archive-catalog.js');

const page='data:image/webp;base64,UklGRg==';
const built='assets/catalog/'+'a'.repeat(64)+'.webp';
const entry={id:'sample',title:'Sample',categories:['3d']};
test('accepts only rendered image data or built preview assets',()=>{
  for(const value of [page,built])assert.equal(previewPage(value),true);
  assert.equal(previewPage('data:image/png;base64,UklGRg=='),false);
  assert.equal(previewPage('data:application/pdf;base64,JVBERg=='),false);
  assert.equal(previewPage('https://example.com/document.pdf'),false);
  assert.equal(previewPage('data:image/jpeg;base64,'+'A'.repeat(327690)),false);
});
test('preserves preview order and the existing catalog format',()=>{
  const protectedPreviews=[{kind:'png',pages:[page]},{kind:'pdf',pages:[page,built]}];
  assert.deepEqual(read([{...entry,protectedPreviews}]).projects[0].protectedPreviews,protectedPreviews);
  assert.equal(read([entry]).projects.length,1);
});
test('rejects original fields and invalid attachment limits',()=>{
  const bad=[
    [{kind:'png',pages:[page],originalUrl:'https://example.com/original.png'}],
    [{kind:'pdf',pages:Array(25).fill(page)}],
    [{kind:'png',pages:[page,page]}],
    Array(13).fill({kind:'png',pages:[page]})
  ];
  for(const protectedPreviews of bad)assert.throws(()=>read([{...entry,protectedPreviews}]),/Invalid projects/);
});
