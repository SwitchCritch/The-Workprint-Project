'use strict';
const byId=id=>document.getElementById(id);
let paused=false;
byId('stop').onclick=()=>{paused=true};
byId('find').onclick=async()=>{
 paused=false;byId('find').disabled=true;
 const status=byId('progress');
 try{
  const data=await (await fetch('/collection.json',{cache:'no-store'})).json();
  const films=[...new Map(data.filter(f=>!f.artwork&&!['gremlins','killer klowns from outer space','frankenhooker','spawn','marilyn','jurassic park','the crow','ghostbusters'].includes(f.title.toLowerCase())).map(f=>[f.title.toLowerCase()+'|'+(f.year||''),f])).values()];
  byId('missing').replaceChildren();byId('found').replaceChildren();
  let count=0,errors=0,done=0;
  const report=()=>{status.textContent=done+' / '+films.length+' checked · '+count+' added · '+errors+' errors'};
  report();
  for(let i=0;i<films.length&&!paused;i+=2){
   const group=films.slice(i,i+2);
   const res=await fetch('/movie-covers?'+new URLSearchParams(group.map(f=>['id',f.id])),{method:'POST'});
   if(!res.ok)throw Error('HTTP '+res.status);
   for(const row of await res.json()){
    const film=group.find(f=>f.id===row.id);
    const line=document.createElement('p');
    line.textContent=film.title+' ('+(film.year||'?')+') '+(row.label||row.error||'');
    if(row.url){
      count++;
      const img=document.createElement('img');img.width=48;img.alt='';img.onerror=()=>{line.dataset.failed='yes';line.append(' IMAGE ERROR')};img.src=row.url;line.prepend(img);
    }
    if(row.error)errors++;
    byId(row.url?'found':'missing').append(line);done++;
   }
   report();
   if(errors>=4||document.querySelector('#missing').innerText.includes('HTTP 429')){paused=true;break;}
   await new Promise(resolve=>setTimeout(resolve,5000));
  }
  status.append(paused?' · Paused':' · Finished');
 }catch(e){status.append(' · '+e.message)}
 finally{byId('find').disabled=false}
};
byId('check').onclick=async()=>{
 const data=await (await fetch('/collection.json',{cache:'no-store'})).json();
 const status=byId('progress'), missing=byId('missing');
 missing.replaceChildren();byId('check').disabled=true;
 let done=0,good=0;
 const images=new Map();
 const validate=src=>new Promise(resolve=>{
  const img=new Image();img.referrerPolicy='no-referrer';
  img.onload=()=>resolve(img.naturalHeight>img.naturalWidth&&img.naturalWidth>50);
  img.onerror=()=>resolve(false);img.src=src;setTimeout(()=>resolve(false),15000);
 });
 const queue=data.slice();
 async function next(){
  while(queue.length){
   const film=queue.shift(),url=film.artwork;
   if(url&&!images.has(url))images.set(url,validate(url));
   if(url&&await images.get(url))good++;
   else{
    const p=document.createElement('p');
    p.textContent=film.title+' ('+(film.year||'?')+') '+(url?'failed':'missing');
    missing.append(p);
   }
   status.textContent=good+' covers loaded · '+(++done)+' / '+data.length+' checked';
  }
 }
 await Promise.all(Array.from({length:5},next));byId('check').disabled=false;
};
