const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const dir=path.resolve(__dirname,'../dist');
const settle=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate);};
async function openEditor(store,{unavailable=false,failWrite=false}={}){
 const dom=new JSDOM(fs.readFileSync(dir+'/index.html','utf8'),{url:'https://editor.test/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,errors=[];
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.addEventListener('error',event=>errors.push(event.message));
 if(!unavailable)w.indexedDB={open(){
  const request={result:{transaction(){
   const tx={objectStore(){return {
    get(){const result={};setImmediate(()=>{result.result=structuredClone(store.current);result.onsuccess();});return result;},
    put(value,key){assert.equal(key,'current');const copy=structuredClone(value);setImmediate(()=>{if(failWrite)tx.onerror();else{store.current=copy;tx.oncomplete();}});}
   };}};return tx;
  }}};
  setImmediate(()=>request.onsuccess());return request;
 }};
 for(const file of ['i18n.js','fonts.js','engine.js','companions.js','stage.js','keyboard-panel.js','game.js','embed.js','app.js'])w.eval(fs.readFileSync(dir+'/'+file,'utf8')+(file==='app.js'?'\nwindow.draftTest={state:()=>state,persist,validate:validateProject};':''));
 await settle();
 return {w,$:selector=>w.document.querySelector(selector),api:w.draftTest,close(){assert.deepEqual(errors,[]);w.close();}};
}
(async()=>{
 const store={};let editor=await openEditor(store);
 assert(!editor.$('#draftChoice').open,'First visit has no draft choice');
 const original=editor.api.state();original.title='<b>Моя игра</b>';original.accent='#123456';
 original.backgroundAsset='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
 await editor.api.persist();const saved=structuredClone(store.current);editor.close();
 editor=await openEditor(store);
 assert(editor.$('#draftChoice').open,'Returning visitor must choose');
 assert.equal(editor.$('#draftProjectTitle').textContent,saved.title);assert(!editor.$('#draftProjectTitle b'));
 assert.notEqual(editor.api.state().title,saved.title,'Do not restore before choosing');
 const cancel=new editor.w.Event('cancel',{cancelable:true});editor.$('#draftChoice').dispatchEvent(cancel);assert(cancel.defaultPrevented);
 editor.$('#continueEditing').click();assert(!editor.$('#draftChoice').open);
 assert.equal(editor.api.state().title,saved.title);assert.equal(editor.api.state().accent,saved.accent);
 assert.equal(editor.api.state().backgroundAsset,saved.backgroundAsset);
 assert.deepEqual(JSON.parse(JSON.stringify(editor.api.state().words)),saved.words);
 assert.deepEqual(store.current,saved,'Continuing must not overwrite the draft');editor.close();
 editor=await openEditor(store);assert(editor.$('#draftChoice').open);
 await editor.$('#startNewProject').onclick();assert(!editor.$('#draftChoice').open);
 assert.equal(editor.api.state().title,'Новый проект');assert.equal(editor.api.state().words.length,0);
 assert.equal(editor.api.state().layout.words.length,0);assert(!editor.api.state().backgroundAsset);
 assert(editor.$('.empty-project'));assert(editor.$('#undoBtn').disabled);
 assert.equal(store.current.title,'Новый проект');assert.equal(store.current.words.length,0);
 assert.doesNotThrow(()=>editor.api.validate(structuredClone(store.current)));
 // A new empty project must support editing its cover before words are added.
 editor.$('[data-section="project"]').click();
 assert(editor.$('.cw-start-card'),'Show the cover while editing a new empty project');
 const set=(key,value)=>{const input=editor.$('[data-key="'+key+'"]');input.value=value;input.dispatchEvent(new editor.w.Event('input'));input.dispatchEvent(new editor.w.Event('change'));input.dispatchEvent(new editor.w.Event('blur'));};
 set('startTitle','Новая титульная страница');set('instructions','Моя инструкция');
 set('startBackground','#abcdef');set('startTextColor','#123456');set('startBorderColor','#654321');set('startRadius','42');
 assert.equal(editor.$('.cw-start-card h2').textContent,'Новая титульная страница');
 assert.equal(editor.$('.cw-start-card p').textContent,'Моя инструкция');
 for(const [prop,value]of [['--start-bg','#abcdef'],['--start-text','#123456'],['--start-border','#654321'],['--start-radius','42px']])assert.equal(editor.$('.cw-game').style.getPropertyValue(prop),value);
 editor.$('#undoBtn').click();assert.equal(editor.$('.cw-game').style.getPropertyValue('--start-radius'),'24px');
 editor.$('#redoBtn').click();assert.equal(editor.$('.cw-game').style.getPropertyValue('--start-radius'),'42px');
 const media=editor.$('#mediaFile');let filePickerOpened=false;media.click=()=>{filePickerOpened=true;};
 Object.defineProperty(media,'files',{value:[new editor.w.File([Buffer.from(saved.backgroundAsset.split(',')[1],'base64')],'cover.gif',{type:'image/gif'})]});
 editor.$('#startUpload').click();assert(filePickerOpened);await media.onchange();
 assert.equal(editor.$('.cw-start-card img').getAttribute('src'),saved.backgroundAsset);
 editor.$('#clearStartImage').click();assert(!editor.api.state().startAsset);
 editor.$('#undoBtn').click();assert.equal(editor.api.state().startAsset,saved.backgroundAsset);
 editor.$('[data-section="crossword"]').click();assert(editor.$('.empty-project'));
 editor.$('[data-section="project"]').click();assert.equal(editor.$('.cw-start-card h2').textContent,'Новая титульная страница');
 editor.$('#testMode').click();assert(editor.$('.cw-start-card'));editor.$('.cw-start button').click();
 assert(editor.$('#toast').textContent.includes('Добавьте слова'),'Empty game explains what to do when Play is pressed');
 await editor.api.persist();editor.close();
 editor=await openEditor(store);assert(editor.$('#draftChoice').open,'Empty draft survives reopening');
 editor.$('#continueEditing').click();assert.equal(editor.api.state().words.length,0);editor.close();
 editor=await openEditor({current:saved},{failWrite:true});await editor.$('#startNewProject').onclick();
 assert.equal(editor.$('#saveStatus').textContent,'Сохраните проект в файл');editor.close();
 editor=await openEditor({current:{schemaVersion:999}});assert(!editor.$('#draftChoice').open);
 assert(editor.$('#toast').textContent.includes('не удалось восстановить'));editor.close();
 editor=await openEditor({},{unavailable:true});assert(!editor.$('#draftChoice').open);
 assert(editor.$('#toast').textContent.includes('Автосохранение недоступно'));editor.close();
 console.log('PASS: first visit, returning draft choice, safe title, continue with assets, new empty project, live cover text/colors/radius, image upload/removal, undo/redo, navigation, empty Play, persisted replacement, failed storage and corrupt draft.');
})().catch(error=>{console.error(error);process.exitCode=1;});
