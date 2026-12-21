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
  for(let i=0;i<films.length&&!paused;i+=4){
   const group=films.slice(i,i+4);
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
   if(errors>=8&&count===0)break;
   await new Promise(resolve=>setTimeout(resolve,950));
  }
  status.append(paused?' · Paused':' · Finished');
 }catch(e){status.append(' · '+e.message)}
 finally{byId('find').disabled=false}
};
