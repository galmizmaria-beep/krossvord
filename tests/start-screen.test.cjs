const {JSDOM}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');const dir=path.resolve(__dirname,'../dist');
(async()=>{
 const dom=new JSDOM(fs.readFileSync(dir+'/index.html','utf8'),{url:'https://editor.test/',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
 Object.assign(w,{structuredClone,TextEncoder,TextDecoder});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.fetch=async url=>({ok:true,text:async()=>fs.readFileSync(path.join(dir,url.split('?')[0]),'utf8')});
 for(const file of ['i18n.js','fonts.js','engine.js','companions.js','stage.js','keyboard-panel.js','game.js','embed.js','overlay-editor.js','app.js'])w.eval(fs.readFileSync(path.join(dir,file),'utf8')+(file==='app.js'?'\nwindow.__state=()=>state;window.__build=buildHTML;window.__genially=geniallyModal;window.__withAssets=withAssets;window.__validate=validateProject;':''));
 const $=s=>w.document.querySelector(s),state=()=>w.__state();state().cat=false;$('[data-section="project"]').click();
 const change=(key,value)=>{const input=$('[data-key="'+key+'"]');assert(input);input.checked=value;input.dispatchEvent(new w.Event('change'));};
 for(const show of [true,false])for(const hide of [true,false]){
  $('#previewMode').click();change('showStartScreen',show);change('hideStartScreenInEditor',hide);assert.equal(!!$('.cw-start'),show&&!hide);$('#testMode').click();assert.equal(!!$('.cw-start'),show);$('#previewMode').click();assert.equal(!!$('.cw-start'),show&&!hide);
 }
 change('showStartScreen',true);change('hideStartScreenInEditor',true);assert(!$('.cw-start'));const project=await w.__withAssets();assert.equal(project.showStartScreen,true);assert.equal(project.hideStartScreenInEditor,true);
 let html=await w.__build(),exported=new JSDOM(html,{runScripts:'dangerously',url:'https://offline.test/',pretendToBeVisual:true});assert(exported.window.document.querySelector('.cw-start'));assert(!html.includes('hideStartScreenInEditor'));exported.window.close();
 await w.__genially();const embed=new JSDOM($('#geniallyHTML').value);const p=await w.CrosswordEmbed.decode(new URL(embed.window.document.querySelector('iframe').src).hash.slice(1));assert.equal(p.showStartScreen,true);assert.equal(p.hideStartScreenInEditor,undefined);embed.window.close();
 // The cover has its own opaque card, independent of the game background.
 $('#previewMode').click();change('hideStartScreenInEditor',false);
 const set=(key,value,type='input')=>{const el=$('[data-key="'+key+'"]');assert(el,key);el.value=value;el.dispatchEvent(new w.Event(type));el.dispatchEvent(new w.Event('blur'));};
 const title='<Игра> & приключение',instructions='Первая строка\nВторая строка';
 set('startTitle',title);set('instructions',instructions);
 set('startBackground','#fff1d2');set('startTextColor','#123456');set('startBorderColor','#987654');set('startRadius','36');
 const asset='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
 const input=$('#mediaFile');input.click=()=>{};Object.defineProperty(input,'files',{configurable:true,value:[new w.File([Buffer.from(asset.split(',')[1],'base64')],'cover.png',{type:'image/png'})]});
 $('#startUpload').click();await input.onchange();state().backgroundAsset=asset;$('#testMode').click();
 const card=$('.cw-start-card');assert(card);assert($('.cw-background'));assert.equal(card.querySelector('h2').textContent,title);assert.equal(card.querySelector('p').textContent,instructions.replace('\n',''));assert(card.querySelector('p br'));assert.equal(card.querySelector('img').src,asset);assert(!card.querySelector('h2').children.length,'Title is escaped');
 const vars={startBackground:'--start-bg',startTextColor:'--start-text',startBorderColor:'--start-border'};
 for(const [key,prop] of Object.entries(vars))assert.equal($('.cw-game').style.getPropertyValue(prop),state()[key]);assert.equal($('.cw-game').style.getPropertyValue('--start-radius'),'36px');
 const saved=w.__validate(await w.__withAssets());assert.equal(saved.startAsset,asset);assert.equal(saved.startTitle,title);
 const decoded=await w.CrosswordEmbed.decode(await w.CrosswordEmbed.encode(saved));assert.equal(decoded.startAsset,asset);assert.equal(decoded.startBackground,'#fff1d2');assert.equal(decoded.startTitle,title);
 assert.throws(()=>w.__validate({...saved,startAsset:'https://example.test/cover.png'}),/Медиа/);
 html=await w.__build();exported=new JSDOM(html,{runScripts:'dangerously',url:'https://offline.test/',pretendToBeVisual:true});
 assert.equal(exported.window.document.querySelector('.cw-start-card h2').textContent,title);assert.equal(exported.window.document.querySelector('.cw-start-card img').src,asset);assert.equal(exported.window.document.querySelector('.cw-game').style.getPropertyValue('--start-bg'),'#fff1d2');
 exported.window.document.querySelector('.cw-start button').click();assert(!exported.window.document.querySelector('.cw-start'));assert(exported.window.document.querySelector('.cw-background'));exported.window.close();
 $('#clearStartImage').click();assert(!state().startAsset);$('#undoBtn').click();assert.equal(state().startAsset,asset);$('#redoBtn').click();assert(!state().startAsset);
 const old={...saved};for(const key of ['startTitle','startAsset','startBackground','startTextColor','startBorderColor','startRadius'])delete old[key];const host=w.document.createElement('div');w.document.body.append(host);const oldGame=w.CrosswordGame.mount(host,old,{startScreen:true});assert(host.querySelector('.cw-start-card'));assert.equal(host.querySelector('.cw-game').style.getPropertyValue('--start-bg'),'#fff4df');oldGame.destroy();host.remove();
 change('showStartScreen',false);html=await w.__build();exported=new JSDOM(html,{runScripts:'dangerously',url:'https://offline.test/',pretendToBeVisual:true});assert(!exported.window.document.querySelector('.cw-start'));assert(exported.window.document.querySelector('.cw-grid'));exported.window.close();
 $('#undoBtn').click();assert.equal(state().showStartScreen,true);$('#redoBtn').click();assert.equal(state().showStartScreen,false);

 // The title card can be designed before any crossword words are placed.
 $('[data-section="crossword"]').click();$('#clearAllWords').click();
 $('[data-section="project"]').click();assert($('.empty-project'));
 change('showStartScreen',true);assert($('.cw-start-card'));
 set('startTitle','Пряничная сказка');set('instructions','Моя инструкция');
 set('startBackground','#efd3b2');set('startRadius','42');
 assert.equal($('.cw-start-card h2').textContent,'Пряничная сказка');
 assert.equal($('.cw-start-card p').textContent,'Моя инструкция');
 assert.equal($('.cw-game').style.getPropertyValue('--start-bg'),'#efd3b2');
 assert.equal($('.cw-game').style.getPropertyValue('--start-radius'),'42px');
 const gif='R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
 Object.defineProperty(input,'files',{configurable:true,value:[new w.File([Buffer.from(gif,'base64')],'cover.gif',{type:'image/gif'})]});
 $('#startUpload').click();await input.onchange();
 assert.equal($('.cw-start-card img').getAttribute('src'),'data:image/gif;base64,'+gif);
 assert.equal($('#clearStartImage').textContent,'Удалить картинку или GIF');
 $('#clearStartImage').click();assert(!$('.cw-start-card img'));assert($('#clearStartImage').disabled);
 $('#undoBtn').click();assert($('.cw-start-card img'));$('#redoBtn').click();assert(!$('.cw-start-card img'));
 state().cat=true;state().catAsset='data:image/gif;base64,'+gif;state().companionId='custom';
 $('[data-section="cat"]').click();assert($('#clearCompanionImage'));
 $('[data-section="project"]').click();assert($('#clearStartImage').disabled);assert($('#clearCoverCompanion'));
 $('#clearCoverCompanion').click();assert(!state().catAsset);assert.equal(state().companionId,'cat');assert(!$('#clearCoverCompanion'));
 $('#testMode').click();assert($('.cw-start-card'));$('.cw-start button').click();assert.match($('#toast').textContent,/Добавьте слова/);
 $('#previewMode').click();change('hideStartScreenInEditor',true);assert($('.empty-project'));
 w.close();console.log('PASS: independent title-screen checkboxes, all four combinations, actual-game test mode, project persistence, exports, configurable cover card, image upload/removal, old projects and undo/redo.');
})().catch(e=>{console.error(e);process.exitCode=1;});
