'use strict';
const categories=['Workprints','TV Broadcasts','Screeners','Vintage CAM','Laserdisc','VHS','Fan Edits','35mm'];
const $=id=>document.getElementById(id);
let films=[],news=[];
const styles=['purple','cyan','gold','red','green','blue','pink','indigo'];
const descriptions=['Early cuts, in-progress versions','Television airings and special broadcasts','Promotional and awards screeners','Historic in-theater recordings','Original LD releases and rare pressings','Retail, rental and recorded copies','User-made alternate versions','Film prints, scans and transfers'];
const paths=['<path d="M4 12h24v16H4zM4 12L2 6l23-5 2 6zM9 4l4 6m5-8 4 6"/>','<rect x="3" y="8" width="26" height="19" rx="3"/><path d="m9 2 7 6 7-6M9 30h14"/>','<circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="3"/><path d="m18 13 7-7"/>','<rect x="2" y="7" width="19" height="18" rx="2"/><path d="m21 12 9-5v18l-9-5"/>','<circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="3"/><path d="M5 20h22"/>','<rect x="2" y="6" width="28" height="20" rx="2"/><rect x="6" y="10" width="20" height="12" rx="4"/><circle cx="10" cy="16" r="3"/><circle cx="22" cy="16" r="3"/>','<path d="m16 3 14 8-14 8L2 11zM2 17l14 8 14-8M2 23l14 8 14-8"/>','<rect x="2" y="3" width="28" height="26"/><path d="M8 3v26M24 3v26M2 10h6M2 22h6M24 10h6M24 22h6M8 16h16"/>'];
function glyph(i){const s=node('span',undefined,'glyph');s.innerHTML='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[i]+'</svg>';return s}
function theme(cat){return styles[categories.indexOf(cat)]||'blue'}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function link(text,hash,cls){const e=node('a',text,cls);e.href=hash;return e}
function date(s){return s?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Not recorded'}

function newest(a,b){return (b.added||b.date||'').localeCompare(a.added||a.date||'')}
function empty(el,msg){el.append(node('p',msg,'muted'))}
const sleeves=['gremlins','killer klowns from outer space','frankenhooker','spawn','marilyn','jurassic park','the crow','ghostbusters'];
function cover(f,failed=false){
 const index=sleeves.indexOf(String(f.title||"").trim().toLowerCase());
 const box=node('span',undefined,'cover '+theme(f.category));
 box.setAttribute('aria-hidden','true');
 if(!failed&&(f.artwork||index>=0&&(!f.year||Number(f.year)===[1984,1988,1990,1997,1963,1993,1994,1984][index]))){
   const img=node('img');
   img.alt=''; img.loading='lazy'; img.referrerPolicy='no-referrer'; img.onerror=()=>box.replaceWith(cover(f,true)); img.src=f.artwork||'/sleeves/'+index+'.webp';
   box.append(img);
   if(f.artwork?.startsWith("/sleeves/s")){box.classList.add("special"); box.append(node("b",f.title))}
 }else{
   box.classList.add('printed');
   const title=node('b',f.title);
   title.className=f.title.length>30?'long':'';
   box.append(node('small','THE WORKPRINT PROJECT'),title,glyph(Math.max(0,categories.indexOf(f.category))),node('strong',f.year||f.category));
 }
 return box;
}
let tableMode=false;
$('view').onclick=()=>{
 tableMode=!tableMode;
 $('view').textContent=tableMode?'Cover view':'Table view';
 browse();
};
for(const cat of ['',...categories]){
 const a=link(cat||'All formats','#browse'+(cat?'/'+encodeURIComponent(cat):''));
 a.dataset.cat=cat;
 $('formats').append(a);
}
function entries(el,list){
 el.classList.toggle('shelf',el.id==='latest'||!tableMode);
 if(el.id==='results'&&tableMode)return tableEntries(el,list);
 el.replaceChildren();
 if(!list.length)return empty(el,'No matching titles.');
 let cursor=0;
 function more(){
   for(const f of list.slice(cursor,cursor+36)){
     const a=link('','#film/'+encodeURIComponent(f.id),'tape');
     a.append(cover(f),node('strong',f.title+(f.year?' ('+f.year+')':'')),node('em',f.category));
     if(f.version)a.append(node('small',f.version));
     el.append(a);
   }
   cursor+=36;
   if(cursor<list.length){
     const button=node('button','Show more ('+(list.length-cursor)+' remaining)','more');
     button.onclick=()=>{button.remove();more();el.children[cursor-36]?.focus()};
     el.append(button);
   }
 }
 more();
}
function posts(el,list){el.replaceChildren();if(!list.length)return empty(el,'No news posted yet.');for(const p of list){const a=node('article',undefined,'post');a.append(node('div',date(p.date),'meta'),node('h3',p.title),node('p',p.body));el.append(a)}}
function home(){const c=$('categories');c.replaceChildren();for(const cat of categories){const i=categories.indexOf(cat),a=link('','#browse/'+encodeURIComponent(cat),'category '+styles[i]),copy=node('div');copy.append(node('strong',cat),node('small',descriptions[i]));a.append(glyph(i),copy,node('span','→','arrow'));a.title=films.filter(f=>f.category===cat).length+' entries';c.append(a)}entries($('latest'),films.slice(0,8));posts($('home-news'),[...news].sort(newest).slice(0,3));posts($('all-news'),[...news].sort(newest))}
function browse(){document.querySelectorAll('#formats a').forEach((a,i)=>a.setAttribute('aria-current',($('category').value===a.dataset.cat)?'true':'false'));const q=$('search').value.trim().toLowerCase(),cat=$('category').value;let list=films.filter(f=>(!cat||f.category===cat)&&[f.title,f.year,f.version,f.notes,f.category,f.format,f.resolution,f.audio].join(' ').toLowerCase().includes(q));const sort=$('sort').value;list.sort(sort==='new'?(a,b)=>films.indexOf(a)-films.indexOf(b):sort==='year'?(a,b)=>(a.year||9999)-(b.year||9999):(a,b)=>a.title.localeCompare(b.title));$('count').textContent=list.length+' '+(list.length===1?'title':'titles');entries($('results'),list)}
function editCover(id,trigger){
 const film=films.find(f=>f.id===id);
 const dialog=node('dialog',undefined,'cover-editor');
 dialog.setAttribute('aria-label','Edit cover');
 const input=node('input'),preview=node('img'),status=node('p','Choose a JPG, PNG or WebP image up to 15 MB.');
 input.type='file';input.accept='image/jpeg,image/png,image/webp';
 input.setAttribute('aria-label','Choose cover image');
 status.setAttribute('role','status');
 preview.alt='Cover preview';preview.hidden=true;
 const save=node('button','Save cover'),cancel=node('button','Cancel'),reset=node('button','Restore original cover');
 save.disabled=true;
 reset.hidden=!film.artwork?.startsWith('/film-cover?');
 const buttons=node('div');
 buttons.append(save,reset,cancel);
 dialog.append(node('h2','Edit cover'),node('p',film.title),input,preview,status,buttons);
 document.body.append(dialog);
 let image,objectURL,busy=false;
 dialog.onclose=()=>{if(objectURL)URL.revokeObjectURL(objectURL);dialog.remove();trigger.focus()};
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 cancel.onclick=()=>dialog.close();
 input.onchange=async()=>{
  const file=input.files[0];
  save.disabled=true;preview.hidden=true;image=null;
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024){
   status.textContent='Choose a JPG, PNG or WebP up to 15 MB.';return;
  }
  input.disabled=reset.disabled=true;
  status.textContent='Preparing preview…';
  try{
   const bitmap=await createImageBitmap(file);
   const canvas=node('canvas'),scale=Math.min(1,900/bitmap.width,1350/bitmap.height);
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   bitmap.close();
   image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));
   if(!image||image.size>1048576)throw Error();
   if(!dialog.open)return;
   if(objectURL)URL.revokeObjectURL(objectURL);
   objectURL=URL.createObjectURL(image);
   preview.src=objectURL;preview.hidden=false;save.disabled=false;
   status.textContent='This will change only this listing.';
  }catch{status.textContent='Could not prepare this image. Try a smaller JPG, PNG or WebP.'}
  finally{input.disabled=reset.disabled=false}
 };
 async function submit(restore){
  busy=true;input.disabled=save.disabled=cancel.disabled=reset.disabled=true;
  status.textContent='Saving…';
  try{
   const response=await fetch('/film-cover?id='+encodeURIComponent(id),restore?{method:'DELETE'}:{method:'PUT',body:image});
   if(!response.ok)throw Error(response.status===403?'Sign in again with movie editing access.':'Unable to save. Please try again.');
   dialog.close();location.reload();
  }catch(err){
   status.textContent=err.message;
   busy=false;input.disabled=cancel.disabled=reset.disabled=false;save.disabled=!image;
  }
 }
 save.onclick=()=>submit(false);
 reset.onclick=()=>{if(confirm('Remove this custom cover and restore the original?'))submit(true)};
 dialog.showModal();
}
async function addEditAction(actions,id){
 try{
  const response=await fetch('/account?can_edit=1',{cache:'no-store'});
  if(!response.ok||(await response.json()).canEdit!==true||!actions.isConnected)return;
  const action=link('Edit movie','/account?movie='+encodeURIComponent(id)+'&from_film=1','button');
  const edit=node('button','Edit cover','button');
  edit.onclick=()=>editCover(id,edit);
  actions.append(action,edit);
 }catch{/* A failed permission check must leave the public page usable. */}
}
function filmNotes(text){
 const article=node('article',undefined,'film-notes');
 article.append(node('h2','Notes'));
 let list,paragraph,first=true;
 for(const raw of (text||'No additional notes.').split(/\r?\n/)){
  const line=raw.trim();
  if(!line){list=paragraph=null;continue}
  if(/^[-•*–]\s+/.test(line)){
   if(!list){list=node('ul');article.append(list)}
   list.append(node('li',line.replace(/^[-•*–]\s+/,'')));
   paragraph=null;
  }else if(/^(what['’]s different\??|preservation notes|differences|additional information|technical notes|source|quality notes|changes|deleted scenes|special features):?$/i.test(line)){
   article.append(node('h3',line));
   list=paragraph=null;
  }else{
   if(!paragraph){
    paragraph=node('p',line,first&&line.length<=140?'intro':'');
    article.append(paragraph);
   }else paragraph.append('\n'+line);
   list=null;
  }
  first=false;
 }
 return article;
}
async function loadScreenshots(section,f){
 const base='/movie-screenshots?id='+encodeURIComponent(f.id);
 try{
  const r=await fetch(base);
  if(!r.ok)throw Error();
  const keys=await r.json();
  if(!keys.length){section.remove();return}
  const grid=node('div',undefined,'shot-grid');
  for(const [i,key] of keys.entries()){
   const src=base+'&shot='+encodeURIComponent(key);
   const a=link('',src,'preview'),image=node('img');
   image.alt=f.title+' screenshot '+(i+1);image.loading='lazy';image.src=src;
   a.target='_blank';a.rel='noopener';a.append(image);grid.append(a);
  }
  section.append(node('h2','Screenshots'),grid);section.hidden=false;
 }catch{section.remove()}
}
function filmStills(f,part){
 const id=part?f.id+'--'+part.id:f.id;
 const section=node('section',undefined,'stills');
 const image=node('img'), caption=part?'Screenshots · '+part.label:'Screenshots';
 const full=link('Full size ↗','/film-stills?id='+encodeURIComponent(id));
 full.target='_blank';full.rel='noopener';
 const head=node('div',undefined,'stills-head');
 head.append(node('h2',caption),full);
 const preview=node('button',undefined,'preview');
 preview.setAttribute('aria-label','Enlarge '+caption);
 const dialog=node('dialog',undefined,'still-viewer');
 dialog.setAttribute('aria-label',caption);
 const close=node('button','Close ×');
 close.onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 preview.onclick=()=>{
  if(!dialog.showModal)return full.click();
  if(!dialog.querySelector('img'))dialog.append(image.cloneNode());
  dialog.showModal();
 };
 section.hidden=true;
 image.alt='Film preview from '+f.title+(part?' — '+part.label:'');
 image.onload=()=>{section.hidden=false};
 image.onerror=()=>section.remove();
 preview.append(image);dialog.append(close);
 section.append(head,preview,dialog);
 image.src=full.href;
 return section;
}
function detail(id){
 const el=$('film');el.replaceChildren();
 const f=films.find(x=>x.id===id);
 if(!f)return empty(el,'Title not found.');
 const hero=node('div',undefined,'film-hero '+theme(f.category));
 const sleeve=cover(f),poster=sleeve.querySelector('img');
 if(poster){
  poster.loading='eager';
  const wash=node('img',undefined,'film-wash');
  wash.alt='';wash.referrerPolicy='no-referrer';wash.onerror=()=>wash.remove();
  wash.src=poster.src;hero.append(wash);
 }
 const title=node('div',undefined,'film-title');
 const line=node('div',undefined,'film-line');
 line.append(link(f.category,'#browse/'+encodeURIComponent(f.category)));
 if(f.year)line.append(node('span',f.year));
 const heading=node('h1',f.title);
 title.append(line,heading);
 if(f.version)title.append(node('p',f.version,'edition'));
 const info=node('dl',undefined,'film-specs');
 for(const [label,value,path] of [
  ['Running time',f.runtime,'M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'],
  ['Resolution',f.resolution,'M2 4h20v14H2z M8 21h8 M12 18v3'],
  ['Video format',f.format,'M2 5h14v14H2z M16 10l6-4v12l-6-4z'],
  ['File size',f.file_size,'M3 15l3-11h12l3 11v5H3z M3 14h18 M7 17h1 M11 17h1'],
  ['Audio',f.audio,'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 4q7 8 0 16']
 ]){
  if(!value||value==='—')continue;
  const group=node('div'),term=node('dt',label),icon=node('span');
  icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>';
  term.append(icon);group.append(term,node('dd',value));info.append(group);
 }
 const actions=node('div',undefined,'film-actions');
 const discs=f.discs?.length;
 if(discs){
  const jump=node('button','View '+discs+(discs===1?' disc':' discs')+' ↓');
  jump.onclick=()=>$('disc-list').focus();
  actions.append(jump);
 }else actions.append(downloads(f));
 hero.append(sleeve,title,info,actions);el.append(hero);
 addEditAction(actions,f.id);
 if(discs){
  const discTitle=node('h2','Discs');discTitle.id='disc-list';discTitle.tabIndex=-1;
  el.append(discTitle);
  for(const d of f.discs){
   const item=node('div',undefined,'entry');
   item.append(node('strong',d.label),node('span',[d.format,d.file_size,d.runtime].filter(Boolean).join(' · '),'meta'),link('Download '+d.label,'/account?film='+encodeURIComponent(f.id+'--'+d.id),'download-button'));
   el.append(item);
  }
 }
 const gallery=node('section',undefined,'stills');gallery.hidden=true;el.append(gallery);loadScreenshots(gallery,f);
 for(const part of (discs?f.discs:[null]))el.append(filmStills(f,part));
 const notes=filmNotes(f.notes);
 if(f.noteSource?.startsWith('https://')){
  const source=node('p');
  const ref=link('Source · '+new URL(f.noteSource).hostname.replace(/^www\./,'')+' ↗',f.noteSource);
  ref.target='_blank';ref.rel='noopener noreferrer';
  source.append(ref);notes.append(source);
 }
 el.append(notes);
}
function route(){let [page,arg]=location.hash.slice(1).split('/');if(!['home','browse','news','film','about'].includes(page))page='home';for(const id of ['home','browse','news','detail','about'])$(id).hidden=id!==(page==='film'?'detail':page);if(page==='browse'){$('detail').querySelector('a').href=location.hash;$('category').value=categories.includes(decode(arg))?decode(arg):'';browse()}if(page==='film')detail(decode(arg));document.querySelectorAll('.mast nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+(page==='film'?'browse':page)));window.scrollTo(0,0)}
function decode(s){try{return decodeURIComponent(s||'')}catch{return ''}}
for(const c of categories){const o=node('option',c);o.value=c;$('category').append(o)}
$('search').addEventListener('input',browse);$('sort').addEventListener('change',browse);$('category').addEventListener('change',()=>{const hash='#browse'+($('category').value?'/'+encodeURIComponent($('category').value):'');if(location.hash===hash)browse();else location.hash=hash});window.addEventListener('hashchange',route);
async function load(){try{const responses=await Promise.all(['collection.json','news.json'].map(p=>fetch(p,{cache:'no-cache'})));if(responses.some(r=>!r.ok))throw Error('Data unavailable');[films,news]=await Promise.all(responses.map(r=>r.json()));if(!Array.isArray(films)||!Array.isArray(news))throw Error('Invalid data');home();route()}catch(e){$('error').hidden=false;$('error').textContent='The catalogue could not be loaded. Please refresh or try again later.';route()}}load();
function downloads(f){const box=node('div',undefined,'disc-downloads');if(f.discs?.length){for(const d of f.discs)box.append(link('Download '+d.label,'/account?film='+encodeURIComponent(f.id+'--'+d.id),'download-button'))}else box.append(link('Download','/account?film='+encodeURIComponent(f.id),'download-button'));return box}
function tableEntries(el,list){el.replaceChildren();if(!list.length)return empty(el,'No titles added yet.');const tv=$('category').value==='TV Broadcasts';const sc=node('div',undefined,'table-scroll'),t=node('table',undefined,'catalogue-table'),h=node('thead'),hr=node('tr');const labels=['Film','Category',...(tv?['Version']:[]),'Download'];for(const label of labels){const th=node('th',label);th.scope='col';hr.append(th)}h.append(hr);t.append(h);const body=node('tbody');for(const f of list){const tr=node('tr',undefined,theme(f.category));const cells=[link(f.title+(f.year?' ('+f.year+')':''),'#film/'+encodeURIComponent(f.id)),node('span',f.category,'chip')];
 if(tv)cells.push(node('span',f.version||'—'));
 cells.push(downloads(f));
 for(const [i,item] of cells.entries()){const td=node('td');if(tv&&i===2){td.style.whiteSpace='normal';td.style.minWidth='240px';td.style.maxWidth='480px';td.style.lineHeight='1.5';td.style.overflowWrap='anywhere'}td.append(item);tr.append(td)}body.append(tr)}t.append(body);sc.append(t);el.append(sc)}

