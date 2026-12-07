'use strict';
importScripts('engine.js?v=editor-3');
self.onmessage=({data:{words,size,seed,attempts,fixed=[]}})=>{
 try{
  for(let i=0;i<attempts;i++)self.postMessage({layout:Crossword.generate(words,size,seed+i+1,fixed),completed:i+1,total:attempts});
  self.postMessage({done:true});
 }catch(error){self.postMessage({error:error.message});}
};
