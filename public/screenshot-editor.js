'use strict';
(()=>{
 const el=id=>document.getElementById(id),panel=el('shot-editor');
 const base='/movie-screenshots?id='+encodeURIComponent(panel.dataset.film);
 const pick=el('shot-files'),upload=el('publish-shots'),status=el('shot-status'),saved=el('published'),queue=el('queued');
 const form=document.querySelector('input[name="movie_id"]').form;
 let busy=false;
 function lock(value){
  busy=value;
  panel.querySelectorAll('button,input').forEach(b=>b.disabled=value);
  upload.disabled=value||!queue.childElementCount;
  pick.disabled=value||saved.childElementCount+queue.childElementCount>=12;
 }
 function card(src,label,onRemove){
  const box=document.createElement('div'),image=new Image(),btn=document.createElement('button');
  image.src=src;image.alt=label;btn.type='button';btn.textContent='Remove';
  btn.onclick=()=>onRemove(box);box.append(image,btn);return box;
 }
 async function request(url,options){
  const r=await fetch(url,options);
  if(!r.ok)throw Error(r.status===403?'Sign in again with editing access.':r.status===409?'This film already has 12 screenshots.':'Could not save the change. Please try again.');
  return r;
 }
 function show(key){
  const url=base+'&shot='+encodeURIComponent(key);
  saved.append(card(url,'Published screenshot',async box=>{
   if(!confirm('Remove this published screenshot?'))return;
   lock(true);
   try{await request(url,{method:'DELETE'});box.remove();status.textContent='Screenshot removed.'}
   catch(e){status.textContent=e.message}finally{lock(false)}
  }));
 }
 pick.onchange=()=>{
  const files=Array.from(pick.files);pick.value='';
  if(files.length+queue.childElementCount+saved.childElementCount>12){status.textContent='Choose fewer images. The limit is 12 per movie.';return}
  if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>15*1024*1024)){status.textContent='Choose JPG, PNG or WebP files up to 15 MB each.';return}
  for(const file of files){
   const url=URL.createObjectURL(file);
   const box=card(url,file.name,b=>{URL.revokeObjectURL(url);b.remove();lock(false);status.textContent=queue.childElementCount?'Ready to upload.':'Selection cleared.'});
   box.sourceFile=file;queue.append(box);
  }
  status.textContent='Review the previews and select Upload screenshots.';lock(false);
 };
 async function prepare(file){
  const error=Error('Could not prepare '+file.name+'. Remove it or try a smaller image.');
  const bitmap=await createImageBitmap(file).catch(()=>{throw error});
  const canvas=document.createElement('canvas'),scale=Math.min(1,1920/bitmap.width,1920/bitmap.height);
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  for(const quality of [.91,.82,.7,.55]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size<=1048576)return blob;
  }
  throw error;
 }
 upload.onclick=async()=>{
  lock(true);const items=Array.from(queue.children);
  try{
   for(const [i,box] of items.entries()){
    status.textContent='Uploading '+(i+1)+' of '+items.length+'…';
    const r=await request(base,{method:'POST',body:await prepare(box.sourceFile)});
    show(await r.json());URL.revokeObjectURL(box.querySelector('img').src);box.remove();
   }
   status.textContent='Screenshots published. You can now return to the movie.';
  }catch(e){status.textContent=e.message}finally{lock(false)}
 };
 form.addEventListener('submit',e=>{
  if(busy||queue.childElementCount){e.preventDefault();status.textContent=busy?'Please wait…':'Upload or remove the selected screenshots before saving the movie.';panel.scrollIntoView()}
 });
 fetch(base).then(r=>{if(!r.ok)throw Error();return r.json()}).then(keys=>{
  keys.forEach(show);status.textContent=keys.length+' of 12 screenshots published.';lock(false);
 }).catch(()=>{status.textContent='Screenshots unavailable. Refresh to try again.'});
})();
