const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

test('a new catalog replaces its generated assets without touching its source or the previous good output on failure', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-build-test-'));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  const source = path.join(__dirname,'..');
  for (const name of ['build-pages.sh','build-catalog.cjs','case-studies.js']) {
    fs.copyFileSync(path.join(source,name),path.join(root,name));
  }
  const write = (name, data) => fs.writeFileSync(path.join(root,name),data);
  for (const name of ['ilsan-v113.html','archive-seed.json','admin.html','admin.js','_routes.json','_headers']) write(name,'fixture');
  const images = {
    removed:'data:image/png;base64,YWJj',
    shared:'data:image/png;base64,ZGVm',
    home:'data:image/png;base64,Z2hp',
    added:'data:image/png;base64,amts'
  };
  write('index.html','<img src="'+images.home+'">');
  fs.mkdirSync(path.join(root,'assets'));
  fs.copyFileSync(path.join(source,'assets/archive-catalog.js'),path.join(root,'assets/archive-catalog.js'));
  write('assets/archive-app.js',"fetch('./works.json');");
  write('assets/old-module.js','stale');
  const pdf = 'node_modules/pdfjs-dist/';
  fs.mkdirSync(path.join(root,pdf,'legacy/build'),{recursive:true});
  for (const name of ['legacy/build/pdf.min.mjs','legacy/build/pdf.worker.min.mjs','LICENSE']) write(pdf+name,'fixture');
  const oldWork = {id:'removed',title:'Removed',categories:['3d'],cover:images.removed,descriptionImages:[images.shared]};
  const current = {id:'keep',title:'Keep',categories:['3d'],cover:images.shared};
  const build = () => spawnSync('sh',[path.join(root,'build-pages.sh')],{cwd:os.tmpdir(),encoding:'utf8'});
  const ensureBuilt = () => {const result=build();assert.equal(result.status,0,result.stderr);};
  const output = name => path.join(root,'dist',name);
  const read = name => fs.readFileSync(output(name),'utf8');
  const catalog = () => JSON.parse(read('catalog.json'));
  const exists = name => fs.existsSync(output(name));
  const albumImages = () => fs.readdirSync(output('assets/catalog'));
  write('works.json', JSON.stringify([oldWork,current]));
  ensureBuilt();
  const first = catalog();
  const [removed,shared] = first.projects.map(p=>p.cover);
  assert(exists(removed) && exists(shared));
  assert.equal(albumImages().length,3);
  assert(exists('assets/old-module.js'));
  const homepage = read('index.html');

  const latest = JSON.stringify([{...current,descriptionImages:[images.added]}]);
  write('works.json', latest);
  fs.unlinkSync(path.join(root,'assets/old-module.js'));
  ensureBuilt();
  assert.deepEqual(catalog().projects.map(p=>p.id),['keep']);
  assert(!exists(removed) && exists(shared) && !exists('assets/old-module.js'));
  assert(exists(catalog().projects[0].descriptionImages[0]));
  assert.equal(albumImages().length,3);
  assert.equal(read('index.html'),homepage);
  assert.equal(read('works.json'),latest);
  assert.equal(fs.readFileSync(path.join(root,'works.json'),'utf8'),latest);

  const good = read('catalog.json'), goodImages = albumImages();
  write('works.json','{not valid json');
  assert.notEqual(build().status,0);
  assert.equal(read('catalog.json'),good);
  assert.deepEqual(albumImages(),goodImages);
  assert(!fs.readdirSync(root).some(name=>name.startsWith('.pages-build.')));
});
