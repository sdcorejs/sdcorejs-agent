import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32 } from 'node:zlib';
import { catalog, loadPattern, createPatternPreview, libraryRevision, loadCatalogV2, validateDesign, DEFAULT_THEME_BY_PROFILE } from '../../_refs/design/visual-library/library.mjs';
import { renderPatternDocument } from '../../_refs/design/visual-library/render-pattern.mjs';
import { createExampleScreen } from '../../_refs/design/visual-library/compose-preview.mjs';
import { renderStaticVisualScreen } from '../../_refs/adlc/static-visual-composer.mjs';
import { resolveThumbnail, resolveDesignThumbnail, resolveScreenThumbnails, THUMBNAIL_V2_INDEX, THUMBNAIL_V2_FOLDER } from '../../_refs/design/visual-library/thumbnails.mjs';
import { catalogDesigns, renderDesignDocument } from '../../_refs/design/visual-library/render-template.mjs';
import { renderDesignGallery, GALLERY_THEME_COMPARISON } from '../../_refs/design/visual-library/gallery.mjs';
import { recommendDesignOptions, toComparisonScreen } from '../../_refs/design/visual-library/advisor.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64');
function fixture(previews){
  const directory=mkdtempSync(join(tmpdir(),'sdcorejs-thumbnails-'));
  const entries=previews.map((p,i)=>{const file=`fixture-${i}.png`;writeFileSync(join(directory,file),png);return {pattern_id:p.pattern_id,variant:p.variant,html_sha256:hash(renderPatternDocument(p)),file,png_sha256:hash(png),width:1,height:1,bytes:png.length};});
  const manifest={schema_version:1,kind:'rendered-html-thumbnails',library_revision:libraryRevision(),capture:{browser:'test fixture',viewport_width:1360,device_scale_factor:0.5,region:'.pp-frame'},entries};
  writeFileSync(join(directory,'index.json'),JSON.stringify(manifest));
  return {directory,manifest,save(){writeFileSync(join(directory,'index.json'),JSON.stringify(manifest));},close(){rmSync(directory,{recursive:true,force:true});}};
}

test('thumbnail resolves exact preview bytes and rejects stale/custom content',()=>{
  const p=createPatternPreview({pattern_id:'op-split'}),f=fixture([p]);
  try{
    const result=resolveThumbnail(p,{directory:f.directory});
    assert.equal(result.status,'available');assert.match(result.data_url,/^data:image\/png;base64,/);
    assert.equal(result.html_sha256,hash(renderPatternDocument(p)));
    assert.equal(resolveThumbnail(createPatternPreview({pattern_id:'op-split',content:{title:'Different project'}}),{directory:f.directory}).status,'unavailable');
    f.manifest.library_revision='sha256:'+'0'.repeat(64);f.save();
    assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'stale');
  }finally{f.close();}
});

test('corrupted images, traversal and missing files cannot be embedded',()=>{
  const p=createPatternPreview({pattern_id:'op-split'}),f=fixture([p]);
  try{
    f.manifest.entries[0].file='../outside.png';f.save();assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'invalid');
    f.manifest.entries[0].file='fixture-0.png';f.save();writeFileSync(join(f.directory,'fixture-0.png'),'<svg onload="bad()"></svg>');
    assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'invalid');
    rmSync(join(f.directory,'fixture-0.png'));assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'invalid');
  }finally{f.close();}
});

test('self-consistent manifests cannot make invalid PNG headers, checksums or pixels available',()=>{
  const p=createPatternPreview({pattern_id:'op-split'}),f=fixture([p]);
  const mutations=[
    bytes=>{bytes[24]=255;bytes[25]=255;bytes.writeUInt32BE(crc32(bytes.subarray(12,29)),29);},
    bytes=>{bytes[12]|=128;bytes.writeUInt32BE(crc32(bytes.subarray(12,29)),29);},
    bytes=>{bytes[29]^=1;},
    bytes=>{bytes.fill(0,41,52);bytes.writeUInt32BE(crc32(bytes.subarray(37,52)),52);},
  ];
  try{
    for(const mutate of mutations){
      const invalid=Buffer.from(png);mutate(invalid);
      writeFileSync(join(f.directory,'fixture-0.png'),invalid);
      f.manifest.entries[0].png_sha256=hash(invalid);f.save();
      assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'invalid');
    }
  }finally{f.close();}
});

test('thumbnail intake requires the fixed browser capture contract',()=>{
  const p=createPatternPreview({pattern_id:'op-split'}),f=fixture([p]),capture=structuredClone(f.manifest.capture);
  try{
    for(const invalid of [undefined,{}, {...capture,viewport_width:1},{...capture,device_scale_factor:-4},{...capture,region:'body'}]){
      f.manifest.capture=invalid;f.save();
      assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'invalid');
    }
    f.manifest.capture=capture;f.save();assert.equal(resolveThumbnail(p,{directory:f.directory}).status,'available');
  }finally{f.close();}
});

test('compact choices carry real images, separate disclosure from selection and fall back as a whole',()=>{
  const s=createExampleScreen('queue-context'),f=fixture(s.options.map(o=>o.preview));
  try{
    const html=renderStaticVisualScreen(s,{pattern_view:'thumbnails',thumbnail_directory:f.directory});
    assert.equal((html.match(/class="vc-thumbnail"/g)||[]).length,2);
    assert.equal((html.match(/data-thumbnail-detail/g)||[]).length,2);
    assert.match(html,/img-src data:/);assert.match(html,/data-screen-digest="sha256:/);
    assert.ok(html.indexOf('</button>')<html.indexOf('data-thumbnail-detail'));
    s.options[0].preview=createPatternPreview({pattern_id:'op-drawer',content:{title:'Custom'}});
    const fallback=renderStaticVisualScreen(s,{pattern_view:'thumbnails',thumbnail_directory:f.directory});
    assert.doesNotMatch(fallback,/class="vc-thumbnail"/);assert.match(fallback,/data-pattern-id="op-drawer"/);
  }finally{f.close();}
});

test('full-preview mode remains available and invalid presentation is rejected',()=>{
  assert.doesNotMatch(renderStaticVisualScreen(createExampleScreen('queue-context'),{pattern_view:'full'}),/data-thumbnail-detail/);
  assert.throws(()=>renderStaticVisualScreen(createExampleScreen('queue-context'),{pattern_view:'remote'}),/pattern_view/);
});

test('every shipped default variant has a current verified PNG; theme changes cannot reuse it',()=>{
  for(const entry of catalog.patterns)for(const variant of loadPattern(entry.id).variants){
    const p=createPatternPreview({pattern_id:entry.id,variant:variant.id});
    assert.equal(resolveThumbnail(p).status,'available',entry.id+'/'+variant.id);
    assert.equal(resolveThumbnail(createPatternPreview({pattern_id:entry.id,variant:variant.id,theme_id:'ocean-depths'})).status,'unavailable');
  }
});

test('every catalog v2 template and variant has a current verified PNG at the library revision (AC-013)',()=>{
  const entries=catalogDesigns();
  assert.ok(entries.length>=53);
  for(const {template,variant,design} of entries){
    const image=resolveDesignThumbnail(design);
    assert.equal(image.status,'available',template.id+'/'+variant.id);
  }
  const index=JSON.parse(readFileSync(new URL('../../_refs/design/visual-library/thumbnails/'+THUMBNAIL_V2_INDEX,import.meta.url),'utf8'));
  assert.equal(index.library_revision,libraryRevision(),'the v2 index matches the current library revision');
  assert.equal(index.entries.length,entries.length,'no stale v2 entries');
});

test('chat asset lookup rejects malformed screen identities before returning images',()=>{
  const directory=mkdtempSync(join(tmpdir(),'sdcorejs-thumbnail-cli-'));
  const cli=fileURLToPath(new URL('../../_refs/design/visual-library/compose-preview.mjs',import.meta.url));
  const mutations=[
    screen=>{screen.options=[];},
    screen=>{screen.options[1].id=screen.options[0].id;},
    screen=>{delete screen.options[0].id;},
    screen=>{delete screen.screen_id;},
    screen=>{screen.unknown=true;},
  ];
  try{
    for(const mutate of mutations){
      const screen=createExampleScreen('queue-context');mutate(screen);
      const input=join(directory,'screen.json');writeFileSync(input,JSON.stringify(screen));
      const result=spawnSync(process.execPath,[cli,'--input',input,'--thumbnail-assets'],{encoding:'utf8'});
      assert.equal(result.status,1,result.stdout);assert.equal(result.stdout,'');
      assert.match(result.stderr,/screen|option|key/i);
    }
  }finally{rmSync(directory,{recursive:true,force:true});}
});

function assertStandaloneRendering(prefix) {
  const directory=mkdtempSync(join(tmpdir(),prefix));
  try{
    const loader=join(directory,'zlib-exports.mjs');
    writeFileSync(loader,`export async function load(url,context,nextLoad){
      if(url==='node:zlib')return {format:'module',shortCircuit:true,source:
        "import {createRequire} from 'node:module'; const {inflateSync}=createRequire(process.execPath)('node:zlib'); export {inflateSync};"};
      return nextLoad(url,context);
    }`);
    const composer=new URL('../../_refs/adlc/static-visual-composer.mjs',import.meta.url).href;
    const examples=new URL('../../_refs/design/visual-library/compose-preview.mjs',import.meta.url).href;
    const script=`import {renderStaticVisualScreen} from ${JSON.stringify(composer)};
      import {createExampleScreen} from ${JSON.stringify(examples)};
      if(!renderStaticVisualScreen(createExampleScreen('queue-context')).includes('data-pattern-id'))throw new Error('Preview missing');`;
    const result=spawnSync(process.execPath,['--experimental-loader',pathToFileURL(loader).href,'--input-type=module','--eval',script],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
  }finally{rmSync(directory,{recursive:true,force:true});}
}

test('standalone rendering imports with the Node 18 zlib export subset', () => {
  assertStandaloneRendering('sdcorejs-thumbnail-compat-');
});

test('standalone rendering resolves a loader under a path with spaces and URL fragments', () => {
  assertStandaloneRendering('sdcorejs thumbnail #\u03bb-');
});

// Thumbnails v2 (PC-013) and the design gallery (TASK-013).
function fixtureV2(designs){
  const directory=mkdtempSync(join(tmpdir(),'sdcorejs-thumbnails-v2-'));
  mkdirSync(join(directory,THUMBNAIL_V2_FOLDER));
  const entries=designs.map((design,i)=>{const file=`fixture-${i}.png`;writeFileSync(join(directory,THUMBNAIL_V2_FOLDER,file),png);
    return {template_id:design.template.id,variant:design.template.variant,theme_id:design.theme.id??null,html_sha256:hash(renderDesignDocument(design)),png_sha256:hash(png),bytes:png.length,width:1,height:1,file};});
  const manifest={schema_version:2,kind:'rendered-design-thumbnails',library_revision:libraryRevision(),capture:{browser:'test fixture',viewport_width:1360,device_scale_factor:0.5,region:'.pp-frame'},entries};
  const save=()=>writeFileSync(join(directory,THUMBNAIL_V2_INDEX),JSON.stringify(manifest));
  save();
  return {directory,manifest,save,close(){rmSync(directory,{recursive:true,force:true});}};
}

test('catalog designs list every non-legacy template variant exactly once',()=>{
  const designs=catalogDesigns();
  const v2=loadCatalogV2();
  const expected=v2.templates.filter(t=>!t.legacy_pattern).flatMap(t=>t.variants.map(v=>`${t.id}/${v.id}`)).sort();
  const actual=designs.map(({design})=>`${design.template.id}/${design.template.variant}`).sort();
  assert.deepEqual(actual,expected);
  assert.equal(new Set(actual).size,actual.length);
  for(const {template,design} of designs){
    assert.deepEqual(validateDesign(design,{catalog:v2}),[],`${template.id} design validates`);
    assert.equal(design.theme.id,DEFAULT_THEME_BY_PROFILE[template.profile],`${template.id} uses its profile default theme`);
  }
});

test('a design thumbnail binds the exact rendered design, its theme and the current revision',()=>{
  const designs=catalogDesigns();
  const [first,second]=designs.map(d=>d.design),f=fixtureV2([first]);
  try{
    const result=resolveDesignThumbnail(first,{directory:f.directory});
    assert.equal(result.status,'available');assert.match(result.data_url,/^data:image\/png;base64,/);
    assert.equal(result.html_sha256,hash(renderDesignDocument(first)));
    const switcher={...first,switch_themes:['dark']};
    assert.equal(resolveDesignThumbnail(switcher,{directory:f.directory}).png_sha256,result.png_sha256);
    assert.equal(resolveDesignThumbnail({...switcher,labels:{state_empty_title:'Different copy'}},{directory:f.directory}).status,'unavailable');
    assert.equal(resolveDesignThumbnail({...first,switch_themes:['no-such-theme']},{directory:f.directory}).status,'invalid');
    assert.equal(resolveDesignThumbnail(second,{directory:f.directory}).status,'unavailable');
    assert.equal(resolveDesignThumbnail({...first,theme:{id:'dark'},mode:'dark'},{directory:f.directory}).status,'unavailable','another theme is another capture');
    f.manifest.entries[0].theme_id='dark';f.save();
    assert.equal(resolveDesignThumbnail(first,{directory:f.directory}).status,'invalid','theme identity must match');
    f.manifest.entries[0].theme_id=first.theme.id;f.manifest.entries[0].file='../outside.png';f.save();
    assert.equal(resolveDesignThumbnail(first,{directory:f.directory}).status,'invalid','no traversal');
    f.manifest.entries[0].file='fixture-0.png';f.manifest.entries.push({...f.manifest.entries[0]});f.save();
    assert.equal(resolveDesignThumbnail(first,{directory:f.directory}).status,'invalid','ambiguous identity');
    f.manifest.entries.pop();f.manifest.entries[0].png_sha256='0'.repeat(64);f.save();
    assert.equal(resolveDesignThumbnail(first,{directory:f.directory}).status,'invalid','bytes must match the manifest');
    f.manifest.entries[0].png_sha256=hash(png);f.manifest.library_revision='sha256:'+'0'.repeat(64);f.save();
    assert.equal(resolveDesignThumbnail(first,{directory:f.directory}).status,'stale');
    assert.equal(resolveDesignThumbnail(first,{directory:join(f.directory,'missing')}).status,'unavailable');
  }finally{f.close();}
});

test('a comparison screen with design previews falls back per option',()=>{
  const screen=toComparisonScreen(recommendDesignOptions({profile:'dashboard',jobs:['monitor-kpis'],domain:'sales'}));
  const [first]=screen.options.map(o=>o.preview.design),f=fixtureV2([first]);
  try{
    assert.equal(resolveScreenThumbnails(screen,{thumbnail_directory:f.directory}),null,'full view by default');
    const images=resolveScreenThumbnails(screen,{pattern_view:'thumbnails',thumbnail_directory:f.directory});
    assert.equal(images.length,screen.options.length);
    assert.equal(images[0].status,'available');
    assert.ok(images.slice(1).every(image=>image===null),'options without a capture keep their live preview');
    f.manifest.entries=[{...f.manifest.entries[0],html_sha256:'0'.repeat(64)}];f.save();
    assert.equal(resolveScreenThumbnails(screen,{pattern_view:'thumbnails',thumbnail_directory:f.directory}),null);
  }finally{f.close();}
});

test('the design gallery shows every catalog design, current thumbnails and a same-layout theme comparison',()=>{
  const designs=catalogDesigns();
  const f=fixtureV2([designs[0].design]);
  try{
    const html=renderDesignGallery({thumbnail_directory:f.directory});
    assert.equal(html.match(/data-gallery-card /g).length,designs.length);
    for(const {design} of designs)assert.ok(html.includes(`data-template="${design.template.id}" data-variant="${design.template.variant}"`),`${design.template.id}/${design.template.variant} has a card`);
    assert.equal(html.match(/<img class="vg-thumb" src="data:image\/png;base64,/g).length,1);
    assert.equal(html.match(/Thumbnail unavailable/g).length,designs.length-1);
    const compared={};let row=null;
    for(const m of html.matchAll(/data-compare-profile="([a-z]+)"|data-compare-theme="([a-z0-9-]+)"/g)){if(m[1]){row=m[1];compared[row]=[];}else compared[row].push(m[2]);}
    assert.deepEqual(compared,Object.fromEntries(Object.entries(GALLERY_THEME_COMPARISON).map(([profile,{themes}])=>[profile,themes])),'each profile compares its themes on one layout');
    const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
    assert.equal(scripts.length,1);
    assert.ok(html.includes(`script-src 'sha256-${createHash('sha256').update(scripts[0]).digest('base64')}'`),'CSP pins the inline script');
    assert.doesNotMatch(html,/(?:src|href|action)="(?:https?:)?\/\//,'no remote resources');
    const scopes=[...html.matchAll(/ data-vc-option="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(scopes).size,scopes.length,'scopes are unique');
    assert.match(html,/choosing here approves nothing/);
    // Comparison previews are pictures: inert, so their landmarks and headings stay out of the gallery outline.
    const frames=[...html.matchAll(/<div class="vg-frame" data-vc-option="[^"]+" tabindex="0" role="group" aria-label="[^"]+ preview, not interactive"><div inert>/g)];
    assert.equal(frames.length,Object.values(GALLERY_THEME_COMPARISON).reduce((n,{themes})=>n+themes.length,0),'every comparison preview is inert inside a scrollable frame');
    // The theme filter restyles the cards only; the comparison rows keep one theme per column.
    const swaps=[...html.matchAll(/\[data-design-gallery\]\[data-gallery-theme="[a-z0-9-]+"\]([^{,]*)\{/g)].map(m=>m[1].trim());
    assert.ok(swaps.length>0&&swaps.every(sel=>sel.startsWith('[data-gallery-card] .pp-frame')),`theme swap selectors stay inside cards: ${[...new Set(swaps)].join(' | ')}`);
  }finally{f.close();}
});

test('the CLI writes the design gallery and keeps one gallery mode per call', () => {
  const cli = fileURLToPath(new URL('../../_refs/design/visual-library/compose-preview.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [cli, '--design-gallery'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, renderDesignGallery({}));
  assert.equal((result.stdout.match(/<li class="vg-card"/g) ?? []).length, catalogDesigns().length);
  for (const extra of [['--gallery'], ['--example', 'queue-context'], ['--thumbnail-assets']]) {
    const refused = spawnSync(process.execPath, [cli, '--design-gallery', ...extra], { encoding: 'utf8' });
    assert.equal(refused.status, 1, extra.join(' '));
    assert.equal(refused.stdout, '');
  }
});

test('the design gallery keeps one main landmark; each embedded preview content area is a named region', () => {
  const html = renderDesignGallery({});
  assert.equal((html.match(/<main[\s>]/g) || []).length, 1, 're-review VIS-22: an open preview adds no second main');
  const regions = html.match(/<div class="pp-content" role="region" aria-label="[^"]+ preview content">/g) || [];
  assert.ok(regions.length >= 53, 'every live and comparison preview keeps its content area as a named region');
});
