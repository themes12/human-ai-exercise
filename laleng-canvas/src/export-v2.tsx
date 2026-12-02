import React from 'react';
import {createRoot} from 'react-dom/client';
import {Tldraw,serializeTldrawJsonBlob} from 'tldraw';
import 'tldraw/tldraw.css';
import {getStrokeDocument} from './stroke-data';
import {exportDrawingGif} from './gif-export';

const status=document.getElementById('status')!;
async function save(path:string,data:any){
 const body=data instanceof Blob?data:new Blob([JSON.stringify(data)]);
 const r=await fetch('http://127.0.0.1:5175/'+path,{method:'POST',body});
 if(!r.ok)throw Error('Save failed '+path);
}
async function readBoard(id:string){
 const name='TLDRAW_DOCUMENT_v2laleng-board-'+id;
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onupgradeneeded=()=>{r.transaction?.abort();reject(Error('Missing database '+name));};});
 const tx=db.transaction(['records','schema'],'readonly');
 const all=(store:string)=>new Promise<any[]>((resolve,reject)=>{const r=tx.objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const [records,schemas]=await Promise.all([all('records'),all('schema')]);db.close();
 return {store:Object.fromEntries(records.map(r=>[r.id,r])),schema:schemas[0]};
}
let started=false;
createRoot(document.getElementById('root')!).render(<Tldraw hideUi onMount={editor=>{
 if(started)return;started=true;
 void(async()=>{
  const manifest:any={version:2,boardCount:0,pageCount:0,boards:[],errors:[]};
  try{
   const boards=JSON.parse(localStorage.getItem('laleng-workspace-v1')!).boards.filter((b:any)=>b.name.endsWith(' v2'));
   if(boards.length!==29)throw Error('Expected 29 v2 boards, found '+boards.length);
   await save('source-workspace.json',{boards});
   const documents:any[]=[];
   for(const board of boards){
    editor.loadSnapshot(await readBoard(board.id));
    const pages=editor.getPages();
    if(pages.length!==5)throw Error(board.name+' has '+pages.length+' pages');
    const folder=board.name.replace(/[^a-zA-Z0-9-]/g,'_');
    const entry:any={id:board.id,name:board.name,pages:[]};
    await save('backups/'+folder+'.tldr',await serializeTldrawJsonBlob(editor));
    for(let i=0;i<pages.length;i++){
     const page=pages[i];editor.setCurrentPage(page.id);
     status.textContent=`Exporting ${board.name} / ${page.name} (${documents.length+1}/145)`;
     const data=getStrokeDocument(editor,board.name);
     if(!data.strokeCount)throw Error('Empty '+board.name+' '+page.name);
     const stem=String(i+1).padStart(2,'0')+'-'+page.name.replace(/[^a-zA-Z0-9-]/g,'_');
     const strokes='strokes/'+folder+'/'+stem+'.strokes.json',gif='gifs/'+folder+'/'+stem+'.gif';
     await save(strokes,data);
     await save(gif,await exportDrawingGif(editor,{signal:new AbortController().signal,onProgress:()=>{}}));
     documents.push(data);entry.pages.push({id:page.id,name:page.name,strokes,gif,strokeCount:data.strokeCount,pointCount:data.pointCount});
     await save('progress.json',{completed:documents.length,current:board.name,page:page.name});
    }
    manifest.boards.push(entry);
   }
   manifest.boardCount=manifest.boards.length;manifest.pageCount=documents.length;
   await save('all-strokes.json',{drawings:documents});
   await save('all-strokes.ndjson',new Blob([documents.map(d=>JSON.stringify(d)).join('\n')]));
   await save('manifest.json',manifest);
   status.textContent='Export complete: 29 v2 drawings / 145 pages';
  }catch(e){status.textContent=String(e);await save('error.json',{error:String(e),stack:(e as Error).stack});}
 })();
}}/>);
