const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const E=require('../dist/engine.js');
const dir=path.resolve(__dirname,'../dist');
function open(){
 const dom=new JSDOM(fs.readFileSync(dir+'/index.html','utf8'),{url:'https://editor.test/',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,errors=[];
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.addEventListener('error',e=>errors.push(e.message));
 for(const name of ['i18n.js','fonts.js','engine.js','companions.js','stage.js','keyboard-panel.js','game.js','embed.js','app.js'])w.eval(fs.readFileSync(dir+'/'+name,'utf8')+(name==='app.js'?'\nwindow.audit={state:()=>state,generate:generateVariants,job:()=>generationJob,render:()=>{renderPanel();renderGame();},dirty:()=>dirty,persist,assets:withAssets,save:saveProject,validate:validateProject,setDB:value=>db=value,setWriter:fn=>writeDraft=fn,setAssetBuilder:fn=>withAssets=fn,setDownload:fn=>download=fn};':''));
 return {dom,w,api:w.audit,$:s=>w.document.querySelector(s),errors,close:()=>dom.window.close()};
}
const editTitle=(h,value)=>{const input=h.$('[data-key="title"]');input.value=value;input.dispatchEvent(new h.w.Event('input'));};
class ControlledWorker{
 constructor(){ControlledWorker.last=this;}
 postMessage(data){this.data=data;}
 terminate(){this.stopped=true;}
 complete(){this.onmessage({data:{layout:E.generate(this.data.words,this.data.size,this.data.seed+1,this.data.fixed),completed:100}});this.onmessage({data:{done:true}});}
}
async function testSaves(){
 const h=open(),{api,$}=h;api.setDB({});let release;api.setWriter(()=>new Promise(resolve=>release=resolve));
 editTitle(h,'Первое изменение');const saving=api.persist();editTitle(h,'Второе изменение');release();await saving;
 assert(api.dirty());assert.equal($('#saveStatus').textContent,'Сохраняем черновик…');
 const latest=api.persist();release();await latest;assert(!api.dirty());assert.equal($('#saveStatus').textContent,'Черновик сохранён в браузере');
 let saved;api.setDownload((name,text)=>saved=JSON.parse(text));api.setAssetBuilder(()=>{const snapshot=structuredClone(api.state());return new Promise(resolve=>release=()=>resolve(snapshot));});
 editTitle(h,'Снимок в файле');const downloading=api.save();editTitle(h,'Изменение во время скачивания');release();await downloading;
 assert.equal(saved.title,'Снимок в файле');assert(api.dirty());
 assert.equal(h.errors.length,0);h.close();
}
async function testGeneration(){
 const h=open(),{w,api,$}=h;w.Worker=ControlledWorker;$('[data-mode="manual"]').click();
 const running=api.generate(),pending=ControlledWorker.last;let moved=false;
 outer:for(const word of api.state().layout.words){const other=api.state().layout.words.filter(x=>x.id!==word.id);for(let r=0;r<20;r++)for(let c=0;c<20;c++)for(const dir of ['h','v'])if((r!==word.r||c!==word.c||dir!==word.dir)&&E.fits({...word,r,c,dir},other,22)){
  const row=[...w.document.querySelectorAll('[data-place-id]')].find(x=>x.dataset.placeId===word.id);row.querySelector('[data-r]').value=r+1;row.querySelector('[data-c]').value=c+1;row.querySelector('[data-dir]').value=dir;row.querySelector('[data-place]').click();moved=true;break outer;
 }}
 assert(moved);const manual=E.layoutKey(api.state().layout);assert.equal(api.job(),null);assert(pending.stopped);pending.complete();await running;assert.equal(E.layoutKey(api.state().layout),manual);
 for(const action of ['[data-mode="auto"]','#undoBtn','#redoBtn']){const run=api.generate(),worker=ControlledWorker.last;$(action).click();assert.equal(api.job(),null);worker.complete();await run;}
 // Importing the same words while generation is running still invalidates the old job.
 const run=api.generate(),worker=ControlledWorker.last,p=structuredClone(api.state());p.title='Импортированный проект';const input=$('#projectFile'),json=JSON.stringify(p);Object.defineProperty(input,'files',{value:[{size:json.length,text:async()=>json}],configurable:true});await input.onchange({target:input});assert.equal(api.job(),null);worker.complete();await run;assert.equal(api.state().title,p.title);
 assert.equal(h.errors.length,0);h.close();
}
async function testValidationAndFonts(){
 const h=open(),{w,api,$}=h;api.state().cat=false;api.state().gridFont='Embedded test';const embedded=[{data:'data:font/woff2;base64,d09GMg==',weight:'400',style:'normal'}];api.state().fontAssets={'Embedded test':embedded};const saved=await api.assets();assert.deepEqual(JSON.parse(JSON.stringify(saved.fontAssets['Embedded test'])),embedded);
 const packed=await w.CrosswordEmbed.prepare(api.state()),unpacked=await w.CrosswordEmbed.decode(new URL(packed.url).hash.slice(1));assert.deepEqual(JSON.parse(JSON.stringify(unpacked.fontAssets['Embedded test'])),embedded);
 const source=structuredClone(api.state());
 for(const mutate of [p=>p.size=1000000,p=>p.size=2,p=>p.lives=1000000,p=>p.hintLimit=-5,p=>p.buttonStyles={check:null},p=>p.layout.missing=Array(p.words.length).fill(p.words[0].id),p=>p.layout.missing='wrong',p=>{p.layout.words=[p.layout.words[0],p.layout.words[0]];p.layout.missing=p.words.slice(2).map(w=>w.id);},p=>p.words[0]=null]){const p=structuredClone(source);mutate(p);assert.throws(()=>api.validate(p));}
 const legacy=structuredClone(source);delete legacy.size;delete legacy.layout.missing;assert.doesNotThrow(()=>api.validate(legacy));assert(legacy.size>=22);
 const p=api.state();Object.assign(p,{foldYo:false,gridFont:'Arial',fontAssets:{},mode:'auto',words:[{id:'one',answer:'ВСЕ',clue:'Все люди'},{id:'two',answer:'ВСЁ',clue:'Всё готово'}],layout:{words:[],missing:['one','two'],rows:10,cols:10,crossings:0}});
 assert.doesNotThrow(()=>api.validate(structuredClone(p)));api.render();await api.generate();assert.equal(api.state().layout.words.length,2);assert.doesNotThrow(()=>api.validate(structuredClone(api.state())));
 $('[data-section="accessibility"]').click();const fold=$('[data-key="foldYo"]');fold.checked=true;fold.dispatchEvent(new w.Event('change'));assert.equal(api.state().foldYo,false);assert($('#toast').textContent.includes('одинаковые ответы'));
 assert.equal(E.validate(p.words,p.layout,22,false).length,0);assert(E.validate(p.words,p.layout,22,true).some(error=>error.includes('Повторяется')));
 // Boot the actual versioned player used by new Genially exports.
 const exported=await w.CrosswordEmbed.prepare(p),url=exported.url;
 const runtime=new JSDOM(fs.readFileSync(dir+'/releases/1.15.2/player.html','utf8'),{url,runScripts:'outside-only',pretendToBeVisual:true});
 Object.assign(runtime.window,{TextEncoder,TextDecoder,Blob,Response,CompressionStream,DecompressionStream});
 for(const tag of runtime.window.document.querySelectorAll('script[src]')){const name=new URL(tag.src).pathname.split('/dist/')[1];if(/font-files|comic-fonts/.test(name))continue;runtime.window.eval(fs.readFileSync(dir+'/'+name,'utf8'));}
 for(let i=0;i<100&&!runtime.window.document.querySelector('.cw-grid')&&!runtime.window.document.querySelector('[role=alert]');i++)await new Promise(r=>setTimeout(r,10));
 assert(runtime.window.document.querySelector('.cw-grid'),runtime.window.document.body.textContent);runtime.window.close();
 assert.equal(h.errors.length,0);h.close();
}
async function testSettings(){
 const h=open(),{w,api,$}=h;let controls=0;
 for(const section of ['project','crossword','questions','design','fonts','cat','hints','rules','final','sounds','accessibility']){
  $('[data-section="'+section+'"]').click();
  const keys=[...w.document.querySelectorAll('[data-key]')].map(e=>e.dataset.key);
  for(const key of keys){let input=$('[data-key="'+key+'"]');if(!input)continue;
   if(input.type==='checkbox')input.checked=!input.checked;
   else if(input.type==='color')input.value='#345678';
   else if(input.tagName==='SELECT'){if(input.options.length<2)continue;input.value=input.options[input.options.length-1].value;}
   else if(input.type==='range'||input.type==='number')input.value=input.max||input.value;
   else input.value='Проверка настроек';
   input.dispatchEvent(new w.Event(input.dataset.live==='1'?'input':'change'));controls++;
   assert(api.state().layout.words.length>0);assert.equal(h.errors.length,0,h.errors.join('\n'));
  }
 }
 assert(controls>=50);h.close();return controls;
}
(async()=>{await testSaves();await testGeneration();await testValidationAndFonts();const controls=await testSettings();console.log('PASS: save races, cancellation after manual move/mode/undo/import, embedded font preservation, malformed project rejection, distinct Ё/Е answers and '+controls+' settings controls across all sections.');})().catch(error=>{console.error(error);process.exitCode=1;});
