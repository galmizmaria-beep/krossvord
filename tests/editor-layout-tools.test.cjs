const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {Worker:Thread}=require('node:worker_threads');
const {JSDOM}=require('jsdom');
const E=require('../dist/engine.js');
const dir=path.resolve(__dirname,'../dist');

(async()=>{
 const words=['КОТ','ОСА','САД'].map((answer,i)=>({id:'w'+i,answer,clue:'Вопрос '+i}));
 const fixed=[{id:'w0',r:4,c:5,dir:'h'}];
 for(let seed=1;seed<=30;seed++){
  const layout=E.generate(words,15,seed,fixed),anchor=layout.words.find(w=>w.id==='w0');
  assert.deepEqual([anchor.r,anchor.c,anchor.dir],[4,5,'h']);
  assert(layout.rows>=5&&layout.cols>=8);
  assert.deepEqual(E.validate(words,layout,15).filter(e=>!e.startsWith('Не размещено')),[]);
 }
 assert.equal(E.layoutKey({words:fixed}),E.layoutKey({words:fixed.toReversed()}));
 const two=[...fixed,{id:'w1',r:4,c:6,dir:'v'}];
 assert.equal(E.layoutKey({words:two}),E.layoutKey({words:two.toReversed()}));
 assert.throws(()=>E.generate(words,5,1,fixed),/край/);
 const cat={...words[0],r:1,c:1,dir:'h'};
 const probes=[
  [{...words[1],r:1,c:2,dir:'v'},'',true],
  [{...words[1],r:1,c:1,dir:'v'},'разные буквы',false],
  [{...words[1],r:2,c:1,dir:'h'},'касаются боками',false],
  [{...words[1],r:1,c:4,dir:'h'},'пустая клетка',false],
  [{...words[1],r:7,c:5,dir:'h'},'пересекаться',false],
  [{...words[1],r:0,c:9,dir:'h'},'правый край',false]
 ];
 for(const [word,message,fits] of probes){assert.equal(E.fits(word,[cat],10),fits);assert(E.placementError(word,[cat],10).includes(message));}
 const dom=new JSDOM(fs.readFileSync(dir+'/index.html','utf8'),{url:'https://editor.test/',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,errors=[];
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.fetch=async url=>({ok:true,text:async()=>fs.readFileSync(dir+'/'+url.split('?')[0],'utf8')});
 w.addEventListener('error',e=>errors.push(e.message));
 for(const file of ['i18n.js','fonts.js','engine.js','companions.js','stage.js','keyboard-panel.js','game.js','embed.js','app.js'])w.eval(fs.readFileSync(dir+'/'+file,'utf8')+(file==='app.js'?'\nwindow.toolsTest={state:()=>state,variants:()=>variants,generate:generateVariants,render:()=>{renderPanel();renderGame();},change:changed,bulk:bulkModal,assets:withAssets,build:buildHTML,validate:validateProject};':''));
 const $=s=>w.document.querySelector(s),api=w.toolsTest;
 const positions=()=>JSON.stringify(api.state().layout.words.map(({id,r,c,dir})=>({id,r,c,dir})).sort((a,b)=>a.id.localeCompare(b.id)));
 // The default source used to produce identical layouts in several batches.
 for(let run=0;run<10;run++){await api.generate();const layouts=api.variants();assert.equal(new Set(layouts.map(E.layoutKey)).size,layouts.length);}
 $('[data-mode="manual"]').click();const p=api.state(),original=positions();
 assert.equal(w.document.querySelectorAll('.manual-cell').length,p.size*p.size);
 const size=$('[data-key="size"]'),oldSize=p.size;size.value='5';size.dispatchEvent(new w.Event('change'));
 assert.equal(p.size,oldSize);assert.equal(positions(),original);assert($('#toast').textContent.includes('минимум'));
 $('[data-section="accessibility"]').click();const fold=$('[data-key="foldYo"]');fold.checked=false;fold.dispatchEvent(new w.Event('change'));assert.equal(positions(),original);
 $('[data-section="crossword"]').click();
 // Pin through the UI, then verify both generation paths retain exact coordinates.
 const id=p.layout.words[0].id,lock=[...w.document.querySelectorAll('[data-lock]')].find(el=>el.dataset.lock===id);
 lock.checked=true;lock.dispatchEvent(new w.Event('change'));
 const anchor={...p.layout.words.find(word=>word.id===id)};
 await api.generate();
 for(const layout of api.variants()){const word=layout.words.find(word=>word.id===id);assert.deepEqual([word.r,word.c,word.dir],[anchor.r,anchor.c,anchor.dir]);}
 const row=[...w.document.querySelectorAll('[data-place-id]')].find(el=>el.dataset.placeId===id);
 const beforeMove=positions();row.querySelector('[data-r]').value=anchor.r+2;row.querySelector('[data-place]').click();assert.equal(positions(),beforeMove);assert($('#toast').textContent.includes('закреплено'));
 // A favorite survives subsequent generation and takes current question metadata.
 $('#saveCurrentLayout').click();assert.equal(p.savedLayouts.length,1);
 const favorite=JSON.stringify(p.savedLayouts[0]);await api.generate();assert.equal(JSON.stringify(p.savedLayouts[0]),favorite);
 p.words[0].clue='Актуальный вопрос';$('[data-saved-layout="0"]').click();assert.equal(p.layout.words.find(word=>word.id===p.words[0].id).clue,'Актуальный вопрос');
 p.cat=false;const project=await api.assets(),restored=api.validate(JSON.parse(JSON.stringify(project)));assert.equal(restored.savedLayouts.length,1);assert(restored.words.find(word=>word.id===id).locked);
 const html=await api.build();assert(!html.includes('savedLayouts'));assert(html.includes('Актуальный вопрос'));
 const legacy=JSON.parse(JSON.stringify(project));delete legacy.savedLayouts;assert.doesNotThrow(()=>api.validate(legacy));
 const bad=JSON.parse(JSON.stringify(project));bad.savedLayouts=[null,{words:[null]}];assert.equal(api.validate(bad).savedLayouts.length,0);
 class BrowserWorker{
  constructor(){this.thread=new Thread(`const {parentPort}=require('node:worker_threads');global.self=globalThis;global.postMessage=data=>parentPort.postMessage(data);global.importScripts=file=>require(${JSON.stringify(dir)}+'/'+file.split('?')[0]);require(${JSON.stringify(dir+'/generation-worker.js')});parentPort.on('message',data=>self.onmessage({data}));`,{eval:true});this.thread.on('message',data=>this.onmessage?.({data}));this.thread.on('error',error=>this.onerror?.(error));}
  postMessage(data){assert.equal(data.fixed.length,1);this.thread.postMessage(data);}
  terminate(){this.thread.terminate();}
 }
 w.Worker=BrowserWorker;await api.generate();for(const layout of api.variants()){const word=layout.words.find(word=>word.id===id);assert.deepEqual([word.r,word.c,word.dir],[anchor.r,anchor.c,anchor.dir]);}
 // Import errors identify source lines and do not mutate the existing project.
 api.bulk('КОТ; Вопрос\nКОТ; Повтор');const beforeImport=JSON.stringify(p.words);$('#applyBulk').click();assert.equal(JSON.stringify(p.words),beforeImport);assert($('#bulkErrors').textContent.includes('Строка 2'));
 $('#bulkText').value='НОВОЕ; Новый вопрос';$('#bulkMode').value='append';$('#bulkMode').dispatchEvent(new w.Event('change'));const beforeAppend=positions(),count=p.words.length;$('#applyBulk').click();assert.equal(p.words.length,count+1);assert.equal(positions(),beforeAppend);assert(p.layout.missing.includes(p.words.at(-1).id));
 api.bulk('КОТ; Кот\nОСА; Оса');$('#applyBulk').click();assert.equal(p.words.length,2);assert(p.words.every(word=>['КОТ','ОСА'].includes(word.answer)));
 // Full board remains usable even with no previously placed words.
 p.layout={words:[],rows:10,cols:10,missing:p.words.map(word=>word.id),crossings:0};p.size=10;api.change(true);
 const cell=$('[data-manual-r="1"][data-manual-c="1"]');cell.dispatchEvent(new w.Event('pointerover',{bubbles:true}));assert.equal(w.document.querySelectorAll('.placement-valid').length,3);cell.click();assert.equal(p.layout.words.length,1);assert.deepEqual([p.layout.words[0].r,p.layout.words[0].c],[1,1]);
 $('#manualWordSelect').value=p.words[1].id;$('#manualWordSelect').dispatchEvent(new w.Event('change'));$('#manualDirection').value='v';$('#manualDirection').dispatchEvent(new w.Event('change'));$('[data-manual-r="1"][data-manual-c="2"]').click();assert.equal(p.layout.words.length,2);
 const arrow=$('[data-manual-r="0"][data-manual-c="0"]');arrow.focus();arrow.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.equal(w.document.activeElement.dataset.manualC,'1');
 assert.equal(errors.length,0,errors.join('\n'));w.close();
 console.log('PASS: unique variants, exact pinned positions in fallback and worker, manual grid/ghost/keyboard, specific errors, grid size guard, Ё/Е preservation, favorites/project/HTML, import append/replace/line errors.');
})().catch(error=>{console.error(error);process.exitCode=1;});
