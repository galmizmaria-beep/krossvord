(async function(){
 const host=document.getElementById('game');
 try{
  const embedded=document.getElementById('crossword-payload');
  if(!embedded&&!location.hash)throw Error('Ссылка не содержит кроссворд. Создайте код через кнопку Genially в редакторе.');
  const p=await CrosswordEmbed.decode(embedded?embedded.textContent:location.hash.slice(1),!!embedded);
  if(!p||!Array.isArray(p.words)||p.words.length<2||p.words.length>100||!p.layout||!Array.isArray(p.layout.words)||p.layout.words.length>100)throw Error('Неверный формат игры.');
  if(!Number.isInteger(p.layout.cols)||!Number.isInteger(p.layout.rows)||p.layout.cols<1||p.layout.cols>40||p.layout.rows<1||p.layout.rows>40)throw Error('Неверный размер сетки.');
  if(p.words.some(w=>!w||typeof w.id!=='string'||typeof w.answer!=='string'||!w.answer.length||w.answer.length>40||typeof w.clue!=='string')||p.layout.words.length!==p.words.length||new Set(p.words.map(w=>w.id)).size!==p.words.length||new Set(p.layout.words.map(w=>w?.id)).size!==p.words.length||p.layout.words.some(w=>!w||!p.words.some(source=>source.id===w.id&&source.answer===w.answer)||!Number.isInteger(w.r)||!Number.isInteger(w.c)||!['h','v'].includes(w.dir)||Crossword.cells(w).some(q=>q.r<0||q.c<0||q.r>=p.layout.rows||q.c>=p.layout.cols)))throw Error('Неверные данные слов или их размещения.');
  if(Crossword.validate(p.words,p.layout,40,p.foldYo!==false).length)throw Error('В кроссворде есть ошибки размещения.');
  if(p.lives!==undefined&&(!Number.isInteger(p.lives)||p.lives<0||p.lives>10))throw Error('Неверное количество жизней.');
  document.documentElement.lang=p.language||'ru';document.title=p.title||'Crossword';
  CrosswordGame.mount(host,p,{startScreen:true});

 }catch(e){host.replaceChildren();const message=document.createElement('p');message.className='player-message';message.setAttribute('role','alert');message.textContent=e.message||'Не удалось открыть игру.';host.append(message);}
})();
