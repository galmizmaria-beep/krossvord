const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const dir=path.resolve(__dirname,'../dist');
const read=file=>fs.readFileSync(path.join(dir,file),'utf8');

async function loadEditor(storage){
 const dom=new JSDOM(read('index.html'),{url:'https://editor.test/',runScripts:'outside-only'});
 const w=dom.window;
 const $=selector=>w.document.querySelector(selector);
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.indexedDB={open(){
  const openRequest={result:{transaction(){
   const transaction={objectStore(){return {
    get(){const request={result:structuredClone(storage.current)};queueMicrotask(()=>request.onsuccess());return request;},
    put(project){
     const copy=structuredClone(project);
     queueMicrotask(()=>{
      if(storage.failWrite){transaction.onabort();return;}
      storage.current=copy;transaction.oncomplete();
     });
    }
   };}};
   return transaction;
  }}};
  queueMicrotask(()=>openRequest.onsuccess());
  return openRequest;
 }};
 for(const file of ['i18n.js','fonts.js','engine.js','companions.js','stage.js','keyboard-panel.js','game.js','embed.js','app.js']){
  w.eval(read(file)+(file==='app.js'?'\nwindow.draftTest={state:()=>state,persist,validate:validateProject};':''));
 }
 await new Promise(setImmediate);
 return {w,$,api:w.draftTest,close:()=>w.close()};
}

(async()=>{
 const storage={};
 let editor=await loadEditor(storage);
 assert(!editor.$('#draftChoice').open);
 const project=editor.api.state();
 project.title='<b>Мой кроссворд</b>';
 project.startTitle='Пряничная сказка';
 project.hideStartScreenInEditor=false;
 project.startAsset='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
 await editor.api.persist();const initial=structuredClone(storage.current);editor.close();

 editor=await loadEditor(storage);
 assert(editor.$('#draftChoice').open);
 assert.equal(editor.$('#draftName').textContent,initial.title);
 assert(!editor.$('#draftName b'));
 assert.notEqual(editor.api.state().title,initial.title);
 editor.$('#resumeDraft').click();
 assert(!editor.$('#draftChoice').open);
 assert.equal(editor.api.state().title,initial.title);
 assert.equal(editor.$('.cw-start-card h2').textContent,initial.startTitle);
 assert.equal(editor.$('.cw-start-card img').getAttribute('src'),initial.startAsset);
 assert.deepEqual(storage.current,initial);
 editor.close();

 storage.failWrite=true;
 editor=await loadEditor(storage);
 await editor.$('#newProject').onclick();
 assert(editor.$('#draftChoice').open);
 assert(!editor.$('#resumeDraft').disabled);
 assert.deepEqual(storage.current,initial);
 storage.failWrite=false;
 await editor.$('#newProject').onclick();
 assert(!editor.$('#draftChoice').open);
 assert.equal(editor.api.state().title,'Новый проект');
 assert.equal(editor.api.state().words.length,0);
 assert(!editor.api.state().startAsset);
 assert(editor.$('.empty-project'));
 assert.equal(storage.current.words.length,0);
 assert.doesNotThrow(()=>editor.api.validate(structuredClone(storage.current)));
 editor.$('[data-section="project"]').click();
 editor.$('[data-key="hideStartScreenInEditor"]').click();
 assert(editor.$('.cw-start-card'),'The title card remains editable before adding words');
 editor.close();

 editor=await loadEditor(storage);
 assert(editor.$('#draftChoice').open);
 editor.$('#resumeDraft').click();assert(editor.$('.empty-project'));
 editor.close();
 console.log('PASS: startup choice, original cover restoration, failed write preserves draft, new empty project persists and allows editing its title card.');
})().catch(error=>{console.error(error);process.exitCode=1;});
