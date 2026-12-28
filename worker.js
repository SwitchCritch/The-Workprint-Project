import {addNotes} from './notes.js';
import {posters,attachArtwork} from './posters.js';
import {lounge} from './lounge.js';
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
async function password(p,s){const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(s),iterations:100000,hash:'SHA-256'},k,256))}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(s);
const cookie=(v,age=604800)=>'wp_session='+v+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const schema=['CREATE TABLE IF NOT EXISTS catalogue_edits (id TEXT PRIMARY KEY, data TEXT, deleted INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)','CREATE TABLE IF NOT EXISTS catalogue_member_settings (uid TEXT PRIMARY KEY, daily_limit INTEGER NOT NULL DEFAULT 3, last_login INTEGER)','CREATE TABLE IF NOT EXISTS catalogue_download_history (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, film TEXT NOT NULL, requested INTEGER NOT NULL)','CREATE TABLE IF NOT EXISTS catalogue_users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL, created INTEGER NOT NULL)','CREATE TABLE IF NOT EXISTS catalogue_sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, expires INTEGER NOT NULL)','CREATE TABLE IF NOT EXISTS catalogue_links (film TEXT PRIMARY KEY, url TEXT NOT NULL)','CREATE TABLE IF NOT EXISTS catalogue_usage (uid TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(uid,day))','CREATE TABLE IF NOT EXISTS catalogue_attempts (ip TEXT NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(ip,window))','CREATE TABLE IF NOT EXISTS catalogue_mirrors (film TEXT NOT NULL,url TEXT NOT NULL,PRIMARY KEY(film,url))'];
const page=(body,status=200,headers={})=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The Workprint Project | Account</title><link rel="stylesheet" href="/style.css?v=admin2"><body><header class="mast"><div class="wrap"><a class="brand" href="/#home"><svg viewBox="0 0 88 44" width="68" aria-hidden="true"><path fill="#3fffd0" d="M10 9h24l-2 6H8z"/><path fill="#ff58c5" d="M7 18h24l-2 6H5z"/><path fill="#ffae48" d="M4 27h24l-2 6H2z"/><g fill="none" stroke="currentColor" stroke-width="3" transform="skewX(-14) translate(39 3)"><rect width="46" height="37" rx="3"/><rect x="7" y="10" width="32" height="16" rx="8"/><circle cx="15" cy="18" r="4"/><circle cx="31" cy="18" r="4"/></g></svg>The Workprint Project</a><nav aria-label="Main navigation"><a href="/#home">Home</a><a href="/#browse">Browse Collection</a><a href="/#news">News</a><a href="/lounge">The Lounge</a><a href="/account">Log in</a></nav></div></header><main class="account"><a href="/#browse">← Back to collection</a>'+body+'</main></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...headers}});
const redirect=(to,headers={})=>new Response(null,{status:303,headers:{Location:to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...headers}});
const form=(action,body)=>'<form method="post" action="/account"><input type="hidden" name="action" value="'+action+'">'+body+'</form>';
const hidden=(f)=>'<input type="hidden" name="film" value="'+esc(f||'')+'">';
const submit=s=>'<button class="button" type="submit">'+s+'</button>';
const credentials='<label>Email<input type="email" name="email" required maxlength="254" autocomplete="email"></label><label>Password<input type="password" name="password" required minlength="12" maxlength="256" autocomplete="current-password"></label>';
const movieCategories=['Workprints','TV Broadcasts','Screeners','Vintage CAM','Laserdisc','VHS','Fan Edits','35mm'];
async function collection(env,req){
 const a=await env.ASSETS.fetch(new Request(new URL('/collection.json',req.url)));if(!a.ok)throw Error('Catalogue asset unavailable');const base=await a.json();
 const edits=(await env.DB.prepare('SELECT id,data,deleted,created FROM catalogue_edits ORDER BY created DESC,id').all()).results;
 const map=new Map(edits.map(e=>[e.id,e])),ids=new Set(base.map(f=>f.id));
 return [...edits.filter(e=>!e.deleted&&!ids.has(e.id)).map(e=>JSON.parse(e.data)),...base.filter(f=>!map.get(f.id)?.deleted).map(f=>map.has(f.id)?JSON.parse(map.get(f.id).data):f)].map(addNotes);
}
async function films(env,req){const list=await collection(env,req);return list.flatMap(f=>f.discs?.length?f.discs.map(d=>({...f,id:f.id+'--'+d.id,title:f.title+' — '+d.label})): [f])}
const movieFields=[['title','Film title',200],['year','Release year',4],['version','Version / edition',250],['resolution','Resolution',80],['format','Video format',80],['file_size','File size',80],['audio','Audio',150],['runtime','Running time',80]];

async function downloadOptions(env,film){const primary=await env.DB.prepare('SELECT url FROM catalogue_links WHERE film=?').bind(film).first();const mirrors=(await env.DB.prepare('SELECT url FROM catalogue_mirrors WHERE film=? ORDER BY url').bind(film).all()).results;return [...new Set([primary?.url,...mirrors.map(x=>x.url)].filter(u=>providerUrl(u)))];}
function hostName(url){try{return new URL(url).hostname.replace(/^www\./i,'')}catch{return 'Download provider'}}
function linkFields(name,id,linked){return '<div class="download-link-group"><p>'+ (linked.has(id)?'Existing links: '+esc(linked.get(id).map(hostName).join(', '))+'. Leave blank to retain them.':'At least one link is required for a new film or disc.')+'</p><label>Download URL<input type="url" name="'+esc(name)+'" maxlength="2000" placeholder="https://…"></label><button type="button" class="add-download-link">+ Add another download link</button></div>'}
function suppliedLinks(d,name){return d.getAll(name).map(x=>String(x).trim()).filter(Boolean)}
function mirrorJobs(env,film,urls,existing){const jobs=[];const known=new Set(existing);for(const url of urls){if(known.has(url))continue;if(!known.size)jobs.push(env.DB.prepare('INSERT INTO catalogue_links(film,url) VALUES(?,?) ON CONFLICT(film) DO NOTHING').bind(film,url));else jobs.push(env.DB.prepare('INSERT OR IGNORE INTO catalogue_mirrors(film,url) VALUES(?,?)').bind(film,url));known.add(url)}return jobs}

function movieForm(f={},canLinks=false,linked=new Map(),fromFilm=false){
 let body='<h2>'+(f.id?'Edit movie':'Add movie')+'</h2><p><a href="/account?manage=1">Back to movie management</a></p>';
 if(f.id)body+='<section class="post" id="shot-editor" data-film="'+esc(f.id)+'"><h3>Screenshots</h3><p>Add up to 12 images to this movie. JPG, PNG or WebP, up to 15 MB each. Screenshots are published separately from movie details.</p><div class="shot-grid" id="published"></div><label>Choose screenshots<input type="file" multiple accept="image/jpeg,image/png,image/webp" id="shot-files" disabled></label><div class="shot-grid" id="queued"></div><p role="status" id="shot-status">Loading screenshots…</p><button type="button" id="publish-shots" disabled>Upload screenshots</button></section><script src="/screenshot-editor.js" defer></script>';
 let fields='<input type="hidden" name="movie_id" value="'+esc(f.id||'')+'">';
 if(fromFilm&&f.id){
  body+='<p><a href="/#film/'+encodeURIComponent(f.id)+'">Cancel and return to movie</a></p>';
  fields+='<input type="hidden" name="from_film" value="1">';
 }
 for(const [key,label,max] of movieFields)fields+='<label>'+label+'<input name="'+key+'" maxlength="'+max+'" value="'+esc(f[key])+'"'+(key==='title'?' required':'')+'></label>';
 fields+='<label>Category<select name="category">'+movieCategories.map(c=>'<option'+(c===f.category?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label><label>Notes<textarea name="notes" maxlength="3000" rows="5">'+esc(f.notes)+'</textarea></label>';
 if(canLinks)fields+='<h3>Authorised download links</h3><p>Provide at least one authorised link for each new film or individual disc. Add alternative hosts below. Existing links remain unless removed through administrator controls.</p>'+linkFields('movie_url',f.id,linked);
 fields+='<h3>Individual discs (optional)</h3><p>Leave unused rows blank. Existing disc identifiers are preserved when editing their labels or details. To remove a disc, clear its label.</p>';
 const discs=f.discs||[];const count=Math.max(6,discs.length+2);
 for(let i=0;i<count;i++){const d=discs[i]||{};fields+='<fieldset><legend>Disc or bonus '+(i+1)+'</legend><input type="hidden" name="disc_id_'+i+'" value="'+esc(d.id)+'"><label>Label<input name="disc_label_'+i+'" maxlength="80" value="'+esc(d.label)+'" placeholder="Disc 1 or Bonus"></label><label>Format<input name="disc_format_'+i+'" maxlength="80" value="'+esc(d.format)+'"></label><label>File size<input name="disc_size_'+i+'" maxlength="80" value="'+esc(d.file_size)+'"></label><label>Running time<input name="disc_runtime_'+i+'" maxlength="80" value="'+esc(d.runtime)+'"></label>'+(canLinks?linkFields('disc_url_'+i,f.id+'--'+d.id,linked):'')+'</fieldset>'}
 fields+='<input type="hidden" name="disc_count" value="'+count+'">';if(canLinks)fields+='<label><input type="checkbox" name="movie_link_rights" value="yes"> I confirm that I have permission to distribute any files linked above.</label>';
 return body+form('save-movie',fields+'<label><input type="checkbox" name="duplicate_ok" value="yes"> Allow an intentional duplicate title in this category</label>'+submit('Save movie'))+(canLinks?'<script src="/download-fields.js" defer></script>':'');
}
function manageMovies(list,u){
 const q=(u.searchParams.get('q')||'').trim().toLowerCase();
 const matches=list.filter(f=>[f.title,f.year,f.category,f.version].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.title.localeCompare(b.title));
 const offset=Math.max(0,Math.min(1000000,Number.parseInt(u.searchParams.get('movie_offset')||'0',10)||0));
 return '<h2>Manage movies</h2><p><a class="button" href="/account?movie=new">Add movie</a> <a href="/account">Back to admin dashboard</a></p><form method="get" action="/account"><input type="hidden" name="manage" value="1"><label>Search movies<input name="q" value="'+esc(q)+'"></label>'+submit('Search')+'</form><p>'+matches.length+' entries</p><div class="table-scroll"><table class="catalogue-table"><thead><tr><th>Film</th><th>Category</th><th>Actions</th></tr></thead><tbody>'+matches.slice(offset,offset+100).map(f=>'<tr><td>'+esc(f.title)+' '+esc(f.year||'')+'</td><td>'+esc(f.category)+'</td><td><a href="/account?movie='+encodeURIComponent(f.id)+'">Edit</a> · <a href="/account?remove_movie='+encodeURIComponent(f.id)+'">Remove</a></td></tr>').join('')+'</tbody></table></div><p>'+(offset?'<a href="/account?manage=1&q='+encodeURIComponent(q)+'&movie_offset='+Math.max(0,offset-100)+'">Previous</a> ':'')+(matches.length>offset+100?'<a href="/account?manage=1&q='+encodeURIComponent(q)+'&movie_offset='+(offset+100)+'">Next</a>':'')+'</p>';
}

async function session(env,req){const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)wp_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!token)return null;return env.DB.prepare('SELECT uid FROM catalogue_sessions WHERE token=? AND expires>?').bind(await hash(token),Date.now()).first()}
async function login(env,uid,film,verifiedSalt){if(uid!=='admin')await env.DB.prepare('INSERT INTO catalogue_member_settings(uid,last_login) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET last_login=excluded.last_login').bind(uid,Date.now()).run();const token=random();const saved=await env.DB.prepare("INSERT INTO catalogue_sessions SELECT ?,?,? WHERE ?='admin' OR EXISTS(SELECT 1 FROM catalogue_users WHERE id=? AND salt=?) RETURNING uid").bind(await hash(token),uid,Date.now()+604800000,uid,uid,verifiedSalt||'').first();if(!saved)return page('Please sign in again.'+accountLink,403);return redirect('/account'+(film?'?film='+encodeURIComponent(film):''),{'Set-Cookie':cookie(token)})}
function validUrl(s){try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.port||!['pixeldrain.com','www.pixeldrain.com'].includes(u.hostname)||u.hash)return null;if(/^\/(?:u|d|api\/filesystem)\/[A-Za-z0-9]{8}\/?$/.test(u.pathname)&&!u.search)return u.href;const m=u.pathname.match(/^\/api\/filesystem\/[A-Za-z0-9]{8}\/([^/]+)$/);if(!m||u.search!=='?attach')return null;const name=decodeURIComponent(m[1]);return name&&name!=='.'&&name!=='..'&&!/[\/\\\x00-\x1f]/.test(name)?u.href:null}catch{return null}}
function bulkForm(){return '<h2>Bulk import authorised links</h2><p><a href="/account">Back to admin dashboard</a></p><p>Paste one catalogue ID and individual Pixeldrain link per line, separated by a tab or comma. Use only files you have permission to distribute. Review before saving. Existing links will not be overwritten.</p>'+form('bulk-review','<label>Entries<textarea name="rows" rows="15" maxlength="30000" required placeholder="catalogue-id, https://pixeldrain.com/u/XXXXXXXX"></textarea></label>'+submit('Review links'))}
async function bulkRows(env,req,input){const titles=await films(env,req),map=new Map(titles.map(f=>[f.id,f])),seen=new Set(),out=[];const lines=String(input||'').trim().split(/\r?\n/).filter(s=>s.trim());if(!lines.length||lines.length>100)return null;for(const line of lines){const p=line.split(/[\t,]/).map(s=>s.trim());const id=p[0],url=validUrl(p[1]);if(p.length!==2||!map.has(id)||!url||seen.has(id))return null;seen.add(id);out.push({id,url,title:map.get(id).title})}return out}

function scanForm(cat=''){return '<h2>Scan &amp; Match</h2><p><a href="/account">Back to admin dashboard</a></p><p>Select a category and enter a shared Pixeldrain folder containing files you have permission to distribute. Nothing is saved until you review the matches.</p>'+form('folder-scan','<label>Category<select name="category" required>'+movieCategories.map(c=>'<option'+(c===cat?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label><label>Pixeldrain folder sharing URL<input type="url" name="folder" placeholder="https://pixeldrain.com/d/XXXXXXXX" required></label>'+submit('Scan & Match'))+'<details><summary>Manual import</summary>'+bulkForm()+'</details>'}
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
async function scanFolder(env,req,d){
 const cat=String(d.get('category')||'');if(!movieCategories.includes(cat))return page('Invalid category.',400);
 let id;try{const u=new URL(String(d.get('folder')||''));if(u.origin!=='https://pixeldrain.com'||u.search||u.hash||u.username||u.password)throw Error();id=u.pathname.match(/^\/d\/([A-Za-z0-9]{8})\/?$/)?.[1];if(!id)throw Error()}catch{return page('Use a public Pixeldrain folder sharing URL. <a href="/account?bulk=1">Try again</a>.',400)}
 let data;try{const response=await fetch('https://pixeldrain.com/api/filesystem/'+id+'?stat',{redirect:'manual',headers:{Accept:'application/json'}});if(!response.ok)return page('Pixeldrain returned HTTP '+response.status+'. <a href="/account?bulk=1">Try again</a>.',400);try{data=await response.json()}catch{return page('Pixeldrain returned HTTP '+response.status+' but not a JSON listing. <a href="/account?bulk=1">Try again</a>.',400)}if(!Array.isArray(data?.children))return page('Pixeldrain returned JSON but no children array. Top-level fields: '+esc(Object.keys(data||{}).slice(0,25).join(', '))+'. <a href="/account?bulk=1">Try again</a>.',400)}catch(e){return page('Pixeldrain connection failed: '+esc(String(e?.message||e).slice(0,250))+'. <a href="/account?bulk=1">Try again</a>.',400)}
 const titles=(await films(env,req)).filter(f=>f.category===cat);
 const linked=new Set((await env.DB.prepare('SELECT film FROM catalogue_links').all()).results.map(x=>x.film));
 const matches=[],unmatched=[];
 for(const file of data.children.slice(0,1000)){
  if(file.type!=='file'||typeof file.name!=='string')continue;
  const ext=file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()||'';
  const n=norm(file.name.replace(/\.[a-z0-9]+$/i,''));
  const candidates=titles.filter(f=>{if(linked.has(f.id))return false;const t=norm(f.title.split(' — ')[0]);const expected=String(f.format||'').toLowerCase();if(expected&&['mkv','mp4','avi','m4v','zip'].includes(expected)&&ext!==expected)return false;return n===t||n.startsWith(t+' ')});
  // Only accept a unique title/size match. Ambiguous editions require manual review.
  const sized=candidates.filter(f=>{const parent=f.discs?.find(p=>f.id.endsWith('--'+p.id));const kb=Number(String(parent?.file_size||f.file_size||'').replace(/[^\d]/g,''));return kb>0&&Number.isFinite(file.file_size)&&Math.abs(Math.ceil(file.file_size/1024)-kb)<=1});
  const pool=sized.length?sized:candidates.filter(f=>!f.discs?.length);
  const best=pool.length===1?pool[0]:null;
  if(!best||matches.some(m=>m.id===best.id)){unmatched.push(file.name);continue}
  const url='https://pixeldrain.com/api/filesystem/'+id+'/'+encodeURIComponent(file.name).replace(/'/g,'%27')+'?attach';
  if(!validUrl(url)){unmatched.push(file.name);continue}matches.push({id:best.id,title:best.title,name:file.name,url});
 }
 const rows=matches.slice(0,100);
 const packed=rows.map(x=>x.id+','+x.url).join('\n');
 return page('<h2>Review folder matches</h2><p>'+rows.length+' proposed matches; '+unmatched.length+' unmatched or ambiguous files. Existing links are skipped. Review every filename before saving.</p>'+ (matches.length>100?'<p>Only the first 100 matches are shown. Scan again after saving.</p>':'')+rows.map(x=>'<p><strong>'+esc(x.title)+'</strong> — '+esc(x.name)+'</p>').join('')+(rows.length?form('bulk-save','<label>Review or remove individual rows<textarea name="rows" rows="15" maxlength="30000" required>'+esc(packed)+'</textarea></label><label><input type="checkbox" name="rights" value="yes" required> I have permission to distribute every listed file.</label>'+submit('Save reviewed links')):'')+'<h3>Unmatched files</h3>'+unmatched.slice(0,100).map(n=>'<p>'+esc(n)+'</p>').join('')+'<p><a href="/account?bulk=1">Scan another folder</a></p>');
}


const newsSchema='CREATE TABLE IF NOT EXISTS catalogue_news (id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,date TEXT NOT NULL,created INTEGER NOT NULL)';
async function newsList(env){return (await env.DB.prepare('SELECT id,title,body,date,created FROM catalogue_news ORDER BY date DESC,created DESC').all()).results}
function newsEditor(n={}){return '<h2>'+(n.id?'Edit news':'Add news')+'</h2><p><a href="/account?news=1">Back to news management</a></p>'+form('news-save','<input type="hidden" name="news_id" value="'+esc(n.id)+'"><label>Headline<input name="title" maxlength="200" required value="'+esc(n.title)+'"></label><label>Publication date<input type="date" name="date" required value="'+esc(n.date||day())+'"></label><label>Article<textarea name="body" rows="12" maxlength="12000" required>'+esc(n.body)+'</textarea></label>'+submit(n.id?'Save changes':'Publish news'))}


const contactSchema=[
 'CREATE TABLE IF NOT EXISTS catalogue_contact (id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,message TEXT NOT NULL,created INTEGER NOT NULL,is_read INTEGER NOT NULL DEFAULT 0)',
 'CREATE TABLE IF NOT EXISTS catalogue_contact_rate (ip_hash TEXT NOT NULL,window INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(ip_hash,window))'
];
async function contactInit(env){await env.DB.batch(contactSchema.map(s=>env.DB.prepare(s)))}
function contactForm(){return '<h2>Contact Us</h2><p>Have a question, suggestion or feedback about The Workprint Project? Send us a message using the form below.</p><form method="post" action="/contact"><label>Name<input name="name" required maxlength="120" autocomplete="name"></label><label>Email address<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Message<textarea name="message" required maxlength="5000" rows="8"></textarea></label><div hidden><label>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="meta">Your name, email address and message are stored privately so the administrator can read and respond to your enquiry. Please do not include passwords or other sensitive information.</p>'+submit('Send message')+'</form><p><a href="/#home">Return to homepage</a></p>'}
async function contactRequest(req,env,u){
 if(req.method==='GET')return page(u.searchParams.has('sent')?'<h2>Message sent</h2><p>Thank you for contacting The Workprint Project. Your message has been received.</p><p><a href="/#home">Return to homepage</a></p>':contactForm());
 if(req.method!=='POST')return page('Method not allowed.',405);
 const origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');
 if(origin!==u.origin&&!((origin===null||origin==='null')&&site==='same-origin'))return page('Please reopen the contact form and try again.',403);
 if(Number(req.headers.get('Content-Length')||0)>30000)return page('Message too large.',413);
 const raw=await req.text();if(raw.length>30000)return page('Message too large.',413);
 if(!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return page('Invalid form submission.',400);
 const d=new URLSearchParams(raw),name=(d.get('name')||'').trim(),email=(d.get('email')||'').trim(),message=(d.get('message')||'').trim();
 if(d.get('website'))return redirect('/contact?sent=1');
 if(!name||name.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!message||message.length>5000)return page('<p>Please provide a valid name, email address and message.</p>'+contactForm(),400);
 await contactInit(env);
 const win=Math.floor(Date.now()/3600000),ipHash=await hash('contact:'+win+':'+(req.headers.get('CF-Connecting-IP')||'unknown'));
 const rate=await env.DB.prepare('INSERT INTO catalogue_contact_rate(ip_hash,window,count) VALUES(?,?,1) ON CONFLICT(ip_hash,window) DO UPDATE SET count=count+1 WHERE count<5 RETURNING count').bind(ipHash,win).first();
 if(!rate)return page('Too many messages. Please try again later.',429);
 await env.DB.prepare('INSERT INTO catalogue_contact(id,name,email,message,created) VALUES(?,?,?,?,?)').bind('msg-'+random().slice(0,24),name,email,message,Date.now()).run();
 await env.DB.prepare('DELETE FROM catalogue_contact_rate WHERE window<?').bind(win-24).run();
 return redirect('/contact?sent=1');
}
async function contactInbox(env,u){
 await contactInit(env);const id=u.searchParams.get('inbox');
 if(id!=='1'){
  const m=safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_contact WHERE id=?').bind(id).first():null;
  if(!m)return page('Message not found.',404);
  await env.DB.prepare('UPDATE catalogue_contact SET is_read=1 WHERE id=?').bind(id).run();
  const hid='<input type="hidden" name="message_id" value="'+esc(id)+'">';
  return page('<h2>Visitor message</h2><p><a href="/account?inbox=1">Back to inbox</a></p><dl><dt>Name</dt><dd>'+esc(m.name)+'</dd><dt>Email</dt><dd><a href="mailto:'+esc(m.email)+'">'+esc(m.email)+'</a></dd><dt>Received</dt><dd>'+esc(new Date(m.created).toLocaleString('en-GB',{timeZone:'Europe/London'}))+'</dd></dl><article class="post"><p class="contact-message">'+esc(m.message)+'</p></article>'+form('contact-unread',hid+submit('Mark unread'))+form('contact-delete',hid+'<label><input type="checkbox" name="confirm" value="yes" required> Confirm permanent deletion</label>'+submit('Delete message')));
 }
 const offset=Math.max(0,Math.min(1000000,Number.parseInt(u.searchParams.get('offset')||'0',10)||0));
 const rows=(await env.DB.prepare('SELECT id,name,email,created,is_read FROM catalogue_contact ORDER BY created DESC,id LIMIT 51 OFFSET ?').bind(offset).all()).results;
 return page('<h2>Contact messages</h2><p><a href="/account">Back to admin dashboard</a></p>'+(rows.length?'<div class="table-scroll"><table class="catalogue-table"><thead><tr><th>Status</th><th>Name</th><th>Email</th><th>Received</th><th>Message</th></tr></thead><tbody>'+rows.slice(0,50).map(m=>'<tr><td>'+(m.is_read?'Read':'<strong>Unread</strong>')+'</td><td>'+esc(m.name)+'</td><td>'+esc(m.email)+'</td><td>'+esc(new Date(m.created).toLocaleString('en-GB',{timeZone:'Europe/London'}))+'</td><td><a href="/account?inbox='+encodeURIComponent(m.id)+'">Read message</a></td></tr>').join('')+'</tbody></table></div>':'<p>No messages yet.</p>')+'<p>'+(offset?'<a href="/account?inbox=1&offset='+Math.max(0,offset-50)+'">Previous</a> ':'')+(rows.length>50?'<a href="/account?inbox=1&offset='+(offset+50)+'">Next</a>':'')+'</p>');
}


const submissionSchema='CREATE TABLE IF NOT EXISTS catalogue_submissions (id TEXT PRIMARY KEY, data TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT \'pending\')';
function providerUrl(s){try{if(typeof s!=='string'||s.length>2000||/[\x00-\x20\x7f]/.test(s))return null;const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)||/\.(local|internal|localhost)$/.test(u.hostname))return null;return u.href}catch{return null}}
function submissionFields(f={},review=false){
 let s='';
 for(const [k,l,max] of movieFields)s+='<label>'+esc(l)+(k==='title'?' *':'')+'<input name="'+k+'" maxlength="'+max+'" value="'+esc(f[k])+'"'+(k==='title'?' required':'')+'></label>';
 s+='<label>Category *<select name="category" required>'+movieCategories.map(c=>'<option'+(f.category===c?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>';
 for(const [k,l,max] of [['email','Your email address',254],['url','Download or hosting link (HTTPS)',2000]])s+='<label>'+l+' *<input name="'+k+'" type="'+(k==='email'?'email':k==='url'?'url':'text')+'" maxlength="'+max+'" value="'+esc(f[k])+'" required></label>';
 if(review)s+='<label>Administrator source and rights review<textarea name="permission" maxlength="3000" rows="4">'+esc(f.permission)+'</textarea></label>';s+='<label>Differences from the released version / additional notes<textarea name="notes" maxlength="3000" rows="5">'+esc(f.notes)+'</textarea></label>';
 return s;
}
function submissionData(d){const f={};for(const [k,l,max] of [...movieFields,['name','',120],['email','',254],['url','',2000],['permission','',3000],['notes','',3000]]){f[k]=String(d.get(k)||'').trim();if(f[k].length>max)return null}f.category=String(d.get('category')||'');if(!f.title||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)||!providerUrl(f.url)||!movieCategories.includes(f.category)||(f.year&&!/^\d{4}$/.test(f.year)))return null;f.url=providerUrl(f.url);return f}
function submissionPublic(){return '<h2>Submit a film</h2><p>Suggest a film or recording for the catalogue. Only submit material you have permission to distribute. Your submission and link remain private until reviewed by the administrator.</p><form method="post" action="/submit-film">'+submissionFields()+'<div hidden><label>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label></div><p>Your contact details are stored privately for administrator review.</p>'+submit('Submit for review')+'</form>'}
async function submissionRequest(req,env,u){
 if(req.method==='GET')return page(u.searchParams.has('sent')?'<h2>Submission received</h2><p>Thank you. Your suggestion is awaiting administrator review and has not been published.</p><p><a href="/#home">Return to homepage</a></p>':submissionPublic());
 if(req.method!=='POST')return page('Method not allowed.',405);
 const origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');if(origin!==u.origin&&!((origin===null||origin==='null')&&site==='same-origin'))return page('Invalid request.',403);
 if(Number(req.headers.get('Content-Length')||0)>50000)return page('Submission too large.',413);
 if(!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return page('Invalid form.',400);
 const raw=await req.text();if(raw.length>50000)return page('Submission too large.',413);const d=new URLSearchParams(raw);
 if(d.get('website'))return redirect('/submit-film?sent=1');
 const f=submissionData(d);if(!f)return page('<p>Check the required fields, release year and HTTPS link.</p>'+submissionPublic(),400);
 await contactInit(env);await env.DB.prepare(submissionSchema).run();
 const win=Math.floor(Date.now()/3600000),ipHash=await hash('submission:'+win+':'+(req.headers.get('CF-Connecting-IP')||'unknown'));
 const rate=await env.DB.prepare('INSERT INTO catalogue_contact_rate(ip_hash,window,count) VALUES(?,?,1) ON CONFLICT(ip_hash,window) DO UPDATE SET count=count+1 WHERE count<5 RETURNING count').bind(ipHash,win).first();if(!rate)return page('Too many submissions. Try again later.',429);
 await env.DB.prepare('INSERT INTO catalogue_submissions(id,data,created) VALUES(?,?,?)').bind('sub-'+random().slice(0,24),JSON.stringify(f),Date.now()).run();return redirect('/submit-film?sent=1');
}
async function submissionInbox(env,u){await env.DB.prepare(submissionSchema).run();const id=u.searchParams.get('submissions');
 if(id!=='1'){const m=safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_submissions WHERE id=?').bind(id).first():null;if(!m)return page('Submission not found.',404);const f=JSON.parse(m.data);if(m.status!=='pending')return page('<h2>'+esc(f.title)+'</h2><p>Status: '+esc(m.status)+'</p><p><a href="/account?submissions=1">Back to submissions</a></p>');return page('<h2>Review film submission</h2><p><a href="/account?submissions=1">Back to submissions</a></p><p>Review the source, rights and link independently. The site does not fetch or verify submitted links.</p>'+form('submission-save','<input type="hidden" name="submission_id" value="'+esc(id)+'">'+submissionFields(f,true)+'<label>Decision<select name="decision"><option value="draft">Save edits (keep pending)</option><option value="approve">Approve and publish catalogue metadata</option><option value="reject">Reject submission</option></select></label><label><input type="checkbox" name="duplicate_ok" value="yes"> Allow an intentional duplicate title in this category</label><label><input type="checkbox" name="rights" value="yes"> I have reviewed the source and confirmed permission for publication and distribution.</label>'+submit('Save decision')));}
 const offset=Math.max(0,Math.min(1000000,Number.parseInt(u.searchParams.get('offset')||'0',10)||0));const rows=(await env.DB.prepare("SELECT * FROM catalogue_submissions ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created DESC LIMIT 51 OFFSET ?").bind(offset).all()).results;
 return page('<h2>Film submissions</h2><p><a href="/account">Back to admin dashboard</a></p>'+(rows.length?rows.slice(0,50).map(m=>{const f=JSON.parse(m.data);return '<p><strong>'+esc(f.title)+'</strong> — '+esc(f.category)+' — '+esc(m.status)+' · <a href="/account?submissions='+encodeURIComponent(m.id)+'">Review</a></p>'}).join(''):'<p>No submissions yet.</p>')+'<p>'+(offset?'<a href="/account?submissions=1&offset='+Math.max(0,offset-50)+'">Previous</a> ':'')+(rows.length>50?'<a href="/account?submissions=1&offset='+(offset+50)+'">Next</a>':'')+'</p>');
}


const staffPermissions=[['add','Add films'],['edit','Edit films'],['review','Review film submissions'],['links','Manage authorised links'],['news_add','Create news'],['news_edit','Edit news'],['request_delete','Request deletions'],['notes','Staff notes'],['chat','Moderate the Workprint Lounge']];
const staffSchema=[
'CREATE TABLE IF NOT EXISTS catalogue_reports (id TEXT PRIMARY KEY,uid TEXT NOT NULL,film TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL,resolved INTEGER NOT NULL DEFAULT 0)',
'CREATE TABLE IF NOT EXISTS catalogue_staff (uid TEXT PRIMARY KEY, permissions TEXT NOT NULL)',
'CREATE TABLE IF NOT EXISTS catalogue_staff_log (id TEXT PRIMARY KEY,uid TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,before_data TEXT,after_data TEXT,created INTEGER NOT NULL)',
'CREATE TABLE IF NOT EXISTS catalogue_delete_requests (id TEXT PRIMARY KEY,uid TEXT NOT NULL,kind TEXT NOT NULL,target TEXT NOT NULL,reason TEXT NOT NULL,snapshot TEXT NOT NULL,status TEXT NOT NULL DEFAULT \'pending\',created INTEGER NOT NULL)',
'CREATE TABLE IF NOT EXISTS catalogue_staff_notes (id TEXT PRIMARY KEY,uid TEXT NOT NULL,film TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL)',
'CREATE TABLE IF NOT EXISTS catalogue_staff_announcements (id TEXT PRIMARY KEY,body TEXT NOT NULL,created INTEGER NOT NULL)'
];
async function staffInit(env){await env.DB.batch(staffSchema.map(s=>env.DB.prepare(s)))}
async function staffAccess(env,user){if(!user)return {admin:false,moderator:false,has:()=>false};if(user.uid==='admin')return {admin:true,moderator:false,has:()=>true};const row=await env.DB.prepare('SELECT permissions FROM catalogue_staff WHERE uid=?').bind(user.uid).first();let p=[];try{p=JSON.parse(row?.permissions||'[]')}catch{}return {admin:false,moderator:!!row,has:k=>!!row&&Array.isArray(p)&&p.includes(k)}}
function audit(env,uid,action,target,before=null,after=null){return env.DB.prepare('INSERT INTO catalogue_staff_log VALUES(?,?,?,?,?,?,?)').bind('log-'+random().slice(0,24),uid,action,target,before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after),Date.now())}
function adminDashboard({pending, unread, resets, deletions}, admin) {
 const queue = [
  ['Film submissions','submissions',pending,'pending'],
  ['Contact messages','inbox',unread,'unread'],
  ['Password resets','resets',resets,'pending'],
  ['Deletion requests','deletions',deletions,'pending']
 ];
 const groups = [
  ['Film library','M3 4h18v16H3z M7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4',[
   ['Manage movies','/account?manage=1'],
   ...(admin ? [['Movie covers','/movie-covers']] : []),
   ['Film screenshots','/film-stills?action=panel'],
   ['Download links','#links'],
   ['Bulk import download links','/account?bulk=1']
  ]],
  ['Community & news','M4 4h16v13H9l-5 4z M8 9h8M8 13h5',[
   ['Registered members','#members'],
   ['The Workprint Lounge','/lounge'],
   ...(admin ? [['Chat management','/lounge?manage=1']] : []),
   ['Add news','/account?news=new'],
   ['Manage news','/account?news=1']
  ]],
  ['Staff & reports','M3 12h5l3-8 4 16 3-8h3',[
   ['Staff activity history','/account?stafflog=1'],
   ['Staff announcements','/account?staffann=1'],
   ['Staff notes','/account?staffnotes=1'],
   ['Visitor and staff reports','/account?reports=1']
  ]]
 ];
 return `<div class="admin-home" id="dashboard">
  <div class="admin-heading"><h1>Admin dashboard</h1>${form('logout',submit('Sign out'))}</div>
  <div class="admin-queue" role="group" aria-label="Requests and messages">
   ${queue.map(([title,key,value,state])=>{
    const count=Number(value||0);
    return `<a href="/account?${key}=1" class="${count?'has-items':''}">${title}<span><strong>${count}</strong> ${state}</span></a>`;
   }).join('')}
  </div>
  <div class="admin-tools">
   ${groups.map(([title,path,items])=>`<section>
    <h2><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="${path}"/></svg>${title}</h2>
    ${items.map(([label,url])=>`<a href="${esc(url)}">${esc(label)}</a>`).join('')}
   </section>`).join('')}
  </div>
 </div>`;
}

function staffButton(label,url){return '<a class="button" href="'+esc(url)+'">'+esc(label)+'</a> '}
const staffBack='<p><a href="/account">Back to dashboard</a></p>';
const staffDate=t=>esc(new Date(t).toLocaleString('en-GB',{timeZone:'Europe/London'}));
async function staffRoleForm(env,uid){const row=await env.DB.prepare('SELECT permissions FROM catalogue_staff WHERE uid=?').bind(uid).first();let p=[];try{p=JSON.parse(row?.permissions||'[]')}catch{}return '<h2>Account role</h2>'+form('staff-role','<input type="hidden" name="uid" value="'+esc(uid)+'"><label>Role<select name="role"><option value="member"'+(!row?' selected':'')+'>Member</option><option value="moderator"'+(row?' selected':'')+'>Moderator</option></select></label><p>Select moderator permissions:</p>'+staffPermissions.map(([k,l])=>'<label><input type="checkbox" name="permission" value="'+k+'"'+((row?p.includes(k):true)?' checked':'')+'> '+esc(l)+'</label>').join('')+submit('Save role and permissions'))}
async function staffTarget(env,req,kind,id){if(!safeId(id))return null;if(kind==='movie')return (await collection(env,req)).find(f=>f.id===id)||null;if(kind==='news'){await env.DB.prepare(newsSchema).run();return await env.DB.prepare('SELECT * FROM catalogue_news WHERE id=?').bind(id).first()}if(kind==='link'){const urls=await downloadOptions(env,id);return urls.length?{film:id,url:urls[0],urls}:null}return null}
function requestDeleteForm(kind,id,title){return '<h2>Request deletion</h2><p>'+esc(title)+' will remain available until the administrator approves.</p>'+form('staff-delete-request','<input type="hidden" name="kind" value="'+esc(kind)+'"><input type="hidden" name="target" value="'+esc(id)+'"><label>Reason<textarea name="reason" required maxlength="1000" rows="4"></textarea></label>'+submit('Send deletion request'))+staffBack}
async function staffDeletionPage(env,user,access){const rows=(await (access.admin?env.DB.prepare('SELECT * FROM catalogue_delete_requests ORDER BY created DESC LIMIT 100'):env.DB.prepare('SELECT * FROM catalogue_delete_requests WHERE uid=? ORDER BY created DESC LIMIT 100').bind(user.uid)).all()).results;return '<h2>Deletion requests</h2>'+staffBack+rows.map(m=>{const f=JSON.parse(m.snapshot);return '<article class="post"><h3>'+esc(f.title||m.target)+'</h3><p>'+esc(m.kind)+' · '+esc(m.status)+' · '+staffDate(m.created)+'</p><p>Requested by: '+esc(m.uid)+'</p><p>'+esc(m.reason)+'</p>'+(access.admin&&m.status==='pending'?form('staff-delete-decide','<input type="hidden" name="request_id" value="'+esc(m.id)+'"><label>Decision<select name="decision"><option value="decline">Decline</option><option value="approve">Approve deletion</option></select></label>'+submit('Save decision')):'')+'</article>'}).join('')+(rows.length?'':'<p>No requests yet.</p>')}
async function staffLogPage(env,user,access){const rows=(await (access.admin?env.DB.prepare('SELECT * FROM catalogue_staff_log ORDER BY created DESC LIMIT 100'):env.DB.prepare('SELECT * FROM catalogue_staff_log WHERE uid=? ORDER BY created DESC LIMIT 100').bind(user.uid)).all()).results;return '<h2>'+ (access.admin?'Staff activity and edit history':'My activity')+'</h2>'+staffBack+rows.map(m=>'<article class="post"><h3>'+esc(m.action)+' · '+esc(m.target)+'</h3><p>'+staffDate(m.created)+' · '+esc(m.uid)+'</p>'+(access.admin&&m.before_data?'<details><summary>Previous version</summary><pre class="contact-message">'+esc(JSON.stringify(JSON.parse(m.before_data),null,2))+'</pre></details>':'')+(access.admin&&m.after_data?'<details><summary>New version</summary><pre class="contact-message">'+esc(JSON.stringify(JSON.parse(m.after_data),null,2))+'</pre></details>':'')+(access.admin&&['delete-movie','delete-news','delete-link'].includes(m.action)&&m.before_data?form('staff-restore','<input type="hidden" name="log_id" value="'+esc(m.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> Confirm restore</label>'+submit('Restore deleted item')):'')+'</article>').join('')+(rows.length?'':'<p>No activity recorded yet.</p>')}
async function staffDashboard(env,user,access,titles){const pending=await env.DB.prepare("SELECT COUNT(*) AS total FROM catalogue_submissions WHERE status='pending'").first().catch(()=>null);let b='<h2>Moderator dashboard</h2>'+form('logout',submit('Sign out'))+(user.uid==='admin'?'<p>'+staffButton('Password reset requests ('+(await env.DB.prepare('SELECT COUNT(*) AS n FROM reset_queue').first()).n+')','/account?resets=1')+'</p>':memberSecurity)+'<p>'+staffButton('The Workprint Lounge','/lounge');if(access.has('chat'))b+=staffButton('Chat management','/lounge?manage=1');
if(access.has('review'))b+=staffButton('Film submissions ('+Number(pending?.total||0)+' pending)','/account?submissions=1');
if(access.has('edit')||access.has('request_delete'))b+=staffButton('Manage films','/account?manage=1');
if(access.has('add'))b+=staffButton('Add film','/account?movie=new');
if(access.has('news_add'))b+=staffButton('Create news','/account?news=new');
if(access.has('news_edit')||access.has('request_delete'))b+=staffButton('Manage news','/account?news=1');
b+=staffButton('Deletion requests','/account?deletions=1')+staffButton('My activity','/account?stafflog=1')+staffButton('Staff announcements','/account?staffann=1')+'</p>';
if(access.has('links'))b+=staffButton('Broken link reports','/account?reports=1');b+=staffButton('Report a problem','/account?report_problem=1');if(access.has('links')){const opts=titles.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.title)+'</option>').join('');b+='<h2>Authorised links</h2>'+form('save-link','<label>Film<select name="film">'+opts+'</select></label><label>HTTPS provider URL<input name="url" type="url" required></label><label><input type="checkbox" name="rights" value="yes" required> Confirm distribution permission</label>'+submit('Save link'))}
if(access.has('request_delete'))b+='<h2>Request removal of a download link</h2>'+form('staff-delete-request','<input type="hidden" name="kind" value="link"><label>Film<select name="target">'+titles.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.title)+'</option>').join('')+'</select></label><label>Reason<textarea name="reason" required maxlength="1000"></textarea></label>'+submit('Request link removal'));if(access.has('notes'))b+='<h2>Staff notes</h2>'+form('staff-note','<label>Film<select name="film">'+titles.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.title)+'</option>').join('')+'</select></label><label>Private note<textarea name="note" maxlength="2000" required></textarea></label>'+submit('Add note'))+staffButton('Read staff notes','/account?staffnotes=1');
return b}
async function staffAction(env,req,d,user,access){const action=d.get('action');
if(action==='staff-report'){const film=d.get('film')||'',body=String(d.get('report')||'').trim();if(!body||body.length>1000||(!film&&!access.moderator&&!access.admin)||(film&&!(await films(env,req)).some(f=>f.id===film)))return page('Invalid report.',400);const rate=await env.DB.prepare('SELECT COUNT(*) AS total FROM catalogue_reports WHERE uid=? AND created>?').bind(user.uid,Date.now()-3600000).first();if(Number(rate?.total||0)>=5)return page('Too many reports. Try again later.',429);await env.DB.prepare('INSERT INTO catalogue_reports(id,uid,film,body,created) VALUES(?,?,?,?,?)').bind('report-'+random().slice(0,24),user.uid,film,body,Date.now()).run();return page('<h2>Report received</h2><p>Thank you. Staff will review your report.</p>'+staffBack)}
if(action==='staff-report-resolve'){if(!access.has('links'))return page('Permission required.',403);const id=d.get('report_id');if(!safeId(id))return page('Invalid report.',400);const report=await env.DB.prepare('SELECT * FROM catalogue_reports WHERE id=?').bind(id).first();if(!report||(!report.film&&!access.admin))return page('Permission required.',403);await env.DB.batch([env.DB.prepare('UPDATE catalogue_reports SET resolved=1 WHERE id=?').bind(id),audit(env,user.uid,'resolve-report',id)]);return redirect('/account?reports=1')}

if(action==='staff-role'){if(!access.admin)return page('Administrator access required.',403);const uid=d.get('uid'),role=d.get('role');if(!safeId(uid)||!['member','moderator'].includes(role)||!await env.DB.prepare('SELECT id FROM catalogue_users WHERE id=?').bind(uid).first())return page('Invalid account.',400);const p=[...new Set(d.getAll('permission'))].filter(k=>staffPermissions.some(x=>x[0]===k));const before=await env.DB.prepare('SELECT permissions FROM catalogue_staff WHERE uid=?').bind(uid).first();await env.DB.batch([role==='member'?env.DB.prepare('DELETE FROM catalogue_staff WHERE uid=?').bind(uid):env.DB.prepare('INSERT INTO catalogue_staff VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET permissions=excluded.permissions').bind(uid,JSON.stringify(p)),audit(env,user.uid,'role-change',uid,before,{role,permissions:p})]);return redirect('/account?member='+encodeURIComponent(uid))}
if(action==='staff-delete-request'){if(!access.has('request_delete'))return page('Permission required.',403);const kind=d.get('kind'),id=d.get('target'),reason=String(d.get('reason')||'').trim(),f=await staffTarget(env,req,kind,id);if(!f||!reason||reason.length>1000)return page('Invalid deletion request.',400);const rid='del-'+random().slice(0,24);await env.DB.batch([env.DB.prepare('INSERT INTO catalogue_delete_requests(id,uid,kind,target,reason,snapshot,created) VALUES(?,?,?,?,?,?,?)').bind(rid,user.uid,kind,id,reason,JSON.stringify(f),Date.now()),audit(env,user.uid,'request-deletion',id,null,{kind,reason})]);return redirect('/account?deletions=1')}
if(action==='staff-delete-decide'){if(!access.admin)return page('Administrator access required.',403);const id=d.get('request_id'),decision=d.get('decision');const m=safeId(id)?await env.DB.prepare("SELECT * FROM catalogue_delete_requests WHERE id=? AND status='pending'").bind(id).first():null;if(!m||!['approve','decline'].includes(decision))return page('Request no longer pending.',409);const jobs=[];if(decision==='approve'){const f=await staffTarget(env,req,m.kind,m.target);if(!f||JSON.stringify(f)!==m.snapshot)return page('Content has changed since this request. Decline it and request again.',409);if(m.kind==='movie')jobs.push(env.DB.prepare('INSERT INTO catalogue_edits(id,data,deleted,created) VALUES(?,?,1,?) ON CONFLICT(id) DO UPDATE SET deleted=1,data=excluded.data').bind(m.target,JSON.stringify(f),Date.now()));else if(m.kind==='news')jobs.push(env.DB.prepare('DELETE FROM catalogue_news WHERE id=?').bind(m.target));else if(m.kind==='link')jobs.push(env.DB.prepare('DELETE FROM catalogue_links WHERE film=?').bind(m.target),env.DB.prepare('DELETE FROM catalogue_mirrors WHERE film=?').bind(m.target));else return page('Invalid request type.',400);jobs.push(audit(env,user.uid,'delete-'+m.kind,m.target,f))}
jobs.push(env.DB.prepare("UPDATE catalogue_delete_requests SET status=? WHERE id=? AND status='pending'").bind(decision==='approve'?'approved':'declined',id),audit(env,user.uid,'deletion-'+decision,m.target,null,{request:id}));await env.DB.batch(jobs);return redirect('/account?deletions=1')}
if(action==='staff-restore'){if(!access.admin||d.get('confirm')!=='yes')return page('Administrator confirmation required.',403);const id=d.get('log_id');const m=safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_staff_log WHERE id=?').bind(id).first():null;if(!m||!m.before_data||!['delete-movie','delete-news','delete-link'].includes(m.action))return page('Invalid restore.',400);const f=JSON.parse(m.before_data),kind=m.action.slice(7);if(await staffTarget(env,req,kind,m.target))return page('An active item already exists. Restore cancelled.',409);let job;if(kind==='movie')job=env.DB.prepare('INSERT INTO catalogue_edits(id,data,deleted,created) VALUES(?,?,0,?) ON CONFLICT(id) DO UPDATE SET deleted=0,data=excluded.data').bind(m.target,JSON.stringify(f),Date.now());else if(kind==='news')job=env.DB.prepare('INSERT INTO catalogue_news(id,title,body,date,created) VALUES(?,?,?,?,?)').bind(f.id,f.title,f.body,f.date,f.created);else job=env.DB.prepare('INSERT INTO catalogue_links(film,url) VALUES(?,?)').bind(f.film,f.url);const extra=kind==='link'?(f.urls||[]).filter(url=>url!==f.url&&providerUrl(url)).map(url=>env.DB.prepare('INSERT OR IGNORE INTO catalogue_mirrors VALUES(?,?)').bind(f.film,url)):[];await env.DB.batch([job,...extra,audit(env,user.uid,'restore-'+kind,m.target,null,f)]);return redirect('/account?stafflog=1')}
if(action==='staff-note'){if(!access.has('notes'))return page('Permission required.',403);const id=d.get('film'),note=String(d.get('note')||'').trim();if(!safeId(id)||!note||note.length>2000||!(await films(env,req)).some(f=>f.id===id))return page('Invalid note.',400);await env.DB.batch([env.DB.prepare('INSERT INTO catalogue_staff_notes VALUES(?,?,?,?,?)').bind('note-'+random().slice(0,24),user.uid,id,note,Date.now()),audit(env,user.uid,'staff-note',id)]);return redirect('/account?staffnotes=1')}
if(action==='staff-announce'){if(!access.admin)return page('Administrator access required.',403);const body=String(d.get('announcement')||'').trim();if(!body||body.length>3000)return page('Invalid announcement.',400);await env.DB.batch([env.DB.prepare('INSERT INTO catalogue_staff_announcements VALUES(?,?,?)').bind('ann-'+random().slice(0,24),body,Date.now()),audit(env,user.uid,'staff-announcement','staff')]);return redirect('/account?staffann=1')}
return page('Invalid staff action.',400)}

const coverSchema='CREATE TABLE IF NOT EXISTS film_covers (id TEXT PRIMARY KEY, version TEXT NOT NULL, jpeg BLOB NOT NULL)';
async function applyCustomCovers(env,data){
 await env.DB.prepare(coverSchema).run();
 const {results}=await env.DB.prepare('SELECT id,version FROM film_covers').all();
 const versions=new Map(results.map(r=>[r.id,r.version]));
 for(const film of data)if(versions.has(film.id)){
  film.artwork='/film-cover?id='+encodeURIComponent(film.id)+'&v='+versions.get(film.id)+'&format=jpeg';
 }
}
async function filmCover(req,env,u){
 const id=u.searchParams.get('id');
 const fail=status=>new Response(null,{status});
 if(!safeId(id))return fail(400);
 if(req.method==='GET'){
  const row=await env.DB.prepare('SELECT jpeg FROM film_covers WHERE id=? AND version=?').bind(id,u.searchParams.get('v')||'').first();
  return row?new Response(new Uint8Array(row.jpeg),{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=86400','Content-Security-Policy':"default-src 'none'; sandbox"}}):fail(404);
 }
 if(!['PUT','DELETE'].includes(req.method))return fail(405);
 if(req.headers.get('Origin')!==u.origin)return fail(403);
 const access=await staffAccess(env,await session(env,req));
 if(!access.has('edit'))return fail(403);
 if(!(await collection(env,req)).some(f=>f.id===id))return fail(404);
 await env.DB.prepare(coverSchema).run();
 if(req.method==='DELETE'){
  await env.DB.prepare('DELETE FROM film_covers WHERE id=?').bind(id).run();
  return new Response(null,{status:204});
 }
 if(req.headers.get('Content-Type')!=='image/jpeg')return fail(415);
 const size=Number(req.headers.get('Content-Length'));
 if(!size||size>1024*1024)return fail(413);
 const jpeg=await req.arrayBuffer(), bytes=new Uint8Array(jpeg);
 if(bytes.length!==size||size<32||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes[size-2]!==255||bytes[size-1]!==217)return fail(400);
 const version=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO film_covers(id,version,jpeg) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,jpeg=excluded.jpeg').bind(id,version,jpeg).run();
 return new Response(null,{status:204});
}
schema.push(
 'CREATE TABLE IF NOT EXISTS reset_queue(uid TEXT PRIMARY KEY,requested INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS reset_codes(uid TEXT,kind TEXT,digest TEXT NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(uid,kind))'
);
const recoveryLink='<a href="/account?reset=1">Forgot your password?</a>';
const accountLink='<p><a href="/account">Back to account</a></p>';
const emailInput='<label>Registered email<input type="email" name="email" required maxlength="254" autocomplete="username"></label>';
const currentInput='<label>Current password<input type="password" name="current" required maxlength="256" autocomplete="current-password"></label>';
const newInputs='<label>New password (12–256 characters)<input type="password" name="next" required minlength="12" maxlength="256" autocomplete="new-password"></label><label>Confirm new password<input type="password" name="confirm" required minlength="12" maxlength="256" autocomplete="new-password"></label><p>This signs you out everywhere and cancels all recovery codes.</p>';
const memberSecurity='<details><summary>Change password</summary>'+form('change-password',currentInput+newInputs+submit('Change password'))+'</details><details><summary>Get a recovery code</summary><p>Save a single-use code so you can reset your password yourself. Creating a code replaces your previous saved code.</p>'+form('save-code',currentInput+submit('Create recovery code'))+'</details>';
function resetPage(message='',status=200){
 return page('<h2>Reset your password</h2>'+message+'<p>If you need a code, enter your email below. An administrator reviews requests and emails codes manually. This may take some time. Emailed codes expire 3 days (72 hours) after issue.</p>'+form('request-code',emailInput+submit('Request a code'))+'<h3>Already have a code?</h3><p>Use your saved recovery code or the code from your email.</p>'+form('reset-password',emailInput+'<label>Recovery code<input name="code" required maxlength="64" autocomplete="one-time-code" spellcheck="false"></label>'+newInputs+submit('Reset password'))+accountLink,status)
}
async function resetQueue(db){
 const {results}=await db.prepare('SELECT uid,email,requested FROM reset_queue JOIN catalogue_users ON id=uid ORDER BY requested LIMIT 100').all();
 return page('<h2>Password reset requests</h2><p>Send each code only to the registered address shown. Generating a code removes the request from this list.</p>'+results.map(r=>'<p><b>'+esc(r.email)+'</b> · '+new Date(r.requested).toLocaleString('en-GB',{timeZone:'Europe/London'})+'</p>'+form('issue-code','<input type="hidden" name="uid" value="'+esc(r.uid)+'">'+submit('Generate email code'))).join('')+(results.length?'':'<p>No pending requests.</p>')+accountLink)
}
async function recover(db,req,user,d,action){
 const email=String(d.get('email')||'').trim().toLowerCase();
 const now=Date.now();
 if(action==='issue-code'){
  if(user?.uid!=='admin')return page('Administrator access required.',403);
  const uid=String(d.get('uid')||'');
  const code=random().slice(0,32);
  const [issued]=await db.batch([
   db.prepare("INSERT OR REPLACE INTO reset_codes SELECT id,'email',?,? FROM catalogue_users JOIN reset_queue ON uid=id WHERE id=? AND id!='admin' RETURNING uid").bind(await hash(code),now+3*86400000,uid),
   db.prepare('DELETE FROM reset_queue WHERE uid=?').bind(uid)
  ]);
  if(!issued.results.length)return page('This request is no longer pending.'+accountLink,409);
  const row=await db.prepare('SELECT email FROM catalogue_users WHERE id=?').bind(uid).first();
  return page('<h2>Email this code</h2><p>Send only to <strong>'+esc(row.email)+'</strong>. No email has been sent yet.</p><blockquote>Your Workprint Project code is <code>'+code+'</code>. It expires 3 days (72 hours) after issue. Enter it at https://theworkprintproject.com/account?reset=1 to choose a new password. If you did not request this, ignore this email.</blockquote><a href="/account?resets=1">More requests</a>'+accountLink)
 }
 const bucket='recovery:'+ (req.headers.get('CF-Connecting-IP')||'unknown');
 const rate=await db.prepare('INSERT INTO catalogue_attempts VALUES(?,?,1) ON CONFLICT(ip,window) DO UPDATE SET count=count+1 WHERE count<12 RETURNING count').bind(bucket,Math.floor(now/900000)).first();
 if(!rate)return page('Too many attempts. Try again in 15 minutes.'+accountLink,429);
 if(action==='request-code'){
  await db.prepare("INSERT OR IGNORE INTO reset_queue SELECT id,? FROM catalogue_users WHERE email=? AND id!='admin'").bind(now,email).run();
  return resetPage('<p role="status"><strong>If that email matches a member account, your request is with the administrator. Check your inbox after review.</strong></p>')
 }
 const resetting=action==='reset-password';
 let member,digest;
 if(resetting){
  digest=await hash(String(d.get('code')||'').trim().toLowerCase());
  member=await db.prepare("SELECT id,salt FROM catalogue_users JOIN reset_codes ON uid=id WHERE email=? AND digest=? AND expires>? AND id!='admin'").bind(email,digest,now).first();
  if(!member)return resetPage('<p>Invalid email or expired or incorrect code. Check your details or request another code.</p>',400)
 }else{
  if(!user||user.uid==='admin')return page('Please sign in as a member.'+accountLink,403);
  member=await db.prepare('SELECT id,salt,password FROM catalogue_users WHERE id=?').bind(user.uid).first();
  if(!member||!equal(member.password,await password(String(d.get('current')||''),member.salt)))return page('Incorrect current password. '+recoveryLink+accountLink,403);
  if(action==='save-code'){
   const code=random().slice(0,32);
   const saved=await db.prepare("INSERT OR REPLACE INTO reset_codes SELECT id,'backup',?,? FROM catalogue_users WHERE id=? AND salt=? RETURNING uid").bind(await hash(code),now+365*86400000,member.id,member.salt).first();
   if(!saved)return page('Sign in again.'+accountLink,409);
   return page('<h2>Save your recovery code</h2><p><code>'+code+'</code></p><p>Keep this code private in a password manager. It works once, expires in 365 days and will not be shown again.</p>'+accountLink)
  }
 }
 const next=d.get('next');
 if(typeof next!=='string'||next.length<12||next.length>256||next!==d.get('confirm')){
  const msg='<p>Enter the same password in both fields using 12–256 characters.</p>';
  return resetting?resetPage(msg,400):page(msg+accountLink,400)
 }
 // A fresh salt marks the winning update. Only that transaction may revoke sessions and codes.
 const salt=random(), derived=await password(next,salt);
 const args=[salt,derived,member.id,member.salt];
 if(resetting)args.push(digest,Date.now());
 const [changed]=await db.batch([
  db.prepare('UPDATE catalogue_users SET salt=?,password=? WHERE id=? AND salt=?'+(resetting?' AND EXISTS(SELECT 1 FROM reset_codes WHERE uid=catalogue_users.id AND digest=? AND expires>?)':'')+' RETURNING id').bind(...args),
  ...['catalogue_sessions','reset_codes','reset_queue'].map(table=>db.prepare('DELETE FROM '+table+' WHERE uid=? AND EXISTS(SELECT 1 FROM catalogue_users WHERE id=? AND salt=?)').bind(member.id,member.id,salt))
 ]);
 if(!changed.results.length)return page('The password or code has changed. '+recoveryLink+accountLink,409);
 return page('<h2>Password updated</h2><p>All sessions for this member have ended. <a href="/account">Sign in with your new password</a>.</p>',200,user?.uid===member.id?{'Set-Cookie':cookie('',0)}:{})
}

export default {async fetch(req,env){const u=new URL(req.url);
if(u.pathname==='/movie-screenshots')return screenshots(req,env,u);
if(u.pathname==='/film-cover')return filmCover(req,env,u);
if(u.pathname==='/movie-covers')return posters(req,env,{session,collection,page});
if(req.method==='GET'&&u.pathname==='/account'&&u.searchParams.has('can_edit')){
 let canEdit=false;
 try{const access=await staffAccess(env,await session(env,req));canEdit=access.has('edit')}
 catch{console.error('Movie edit permission lookup failed')}
 return Response.json({canEdit},{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
}
if(u.pathname==='/film-stills'){try{return await stills(req,env,u)}catch{return new Response(null,{status:503})}}if(['/lounge','/lounge/api','/lounge/avatar','/lounge.js','/lounge.css'].includes(u.pathname)){try{return await lounge(req,env,u,{session,staffInit,staffAccess,schema,page,audit})}catch(e){console.error('Lounge error',e?.message);return u.pathname==='/lounge'?page('Lounge service unavailable. Please try again.',503):new Response(JSON.stringify({error:'Lounge service unavailable. Please try again.'}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}}if(u.pathname!='/account'&&u.pathname!='/collection.json'&&u.pathname!='/news.json'&&u.pathname!='/contact'&&u.pathname!='/submit-film')return env.ASSETS.fetch(req);try{if(u.pathname==='/submit-film')return await submissionRequest(req,env,u);if(u.pathname==='/contact')return await contactRequest(req,env,u);if(u.pathname==='/news.json'){if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405});await env.DB.prepare(newsSchema).run();const base=await env.ASSETS.fetch(new Request(new URL('/news.json',req.url)));if(!base.ok)throw Error('News asset unavailable');const records=await newsList(env);const data=[...records.map(({title,body,date})=>({title,body,date})),...await base.json()];return new Response(req.method==='HEAD'?null:JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}if(u.pathname==='/collection.json'){if(req.method!=='GET'&&req.method!=='HEAD')return new Response(null,{status:405});await env.DB.prepare(schema[0]).run();const data=await collection(env,req);await attachArtwork(env,data);await applyCustomCovers(env,data);return new Response(req.method==='HEAD'?null:JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}await env.DB.batch(schema.map(s=>env.DB.prepare(s)));await staffInit(env);let user=await session(env,req),access=await staffAccess(env,user),film=u.searchParams.get('film')||'';if(!safeId(film))film='';if(req.method==='POST'){const origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');if(origin!==u.origin&&!((origin===null||origin==='null')&&site==='same-origin'))return page('Invalid request. Please reopen the sign-in page and try again.',403);if(Number(req.headers.get('Content-Length')||0)>65536)return page('Request too large.',413);const d=await req.formData(),action=d.get('action');film=safeId(d.get('film'))?d.get('film'):'';if(['request-code','issue-code','save-code','change-password','reset-password'].includes(action))return await recover(env.DB,req,user,d,action);
if(['login','register','admin-login'].includes(action)){const ip=req.headers.get('CF-Connecting-IP')||'unknown',win=Math.floor(Date.now()/900000);const rate=await env.DB.prepare('INSERT INTO catalogue_attempts VALUES(?,?,1) ON CONFLICT(ip,window) DO UPDATE SET count=count+1 WHERE count<12 RETURNING count').bind(ip,win).first();if(!rate)return page('Too many attempts. Try again later.',429);const p=d.get('password');if(typeof p!=='string'||p.length<12||p.length>256)return page('Use a password of 12–256 characters.',400);if(action==='admin-login'){const secret=env.CATALOGUE_ADMIN_PASSWORD||env.ADMIN_PASSWORD;if(typeof secret!=='string'||!secret.length)return page('Administrator login is not configured on this deployment. Check the CATALOGUE_ADMIN_PASSWORD or ADMIN_PASSWORD secret on the Preview Worker. <a href="/account">Return to sign in</a>.',503);if(!equal(await hash(p),await hash(secret)))return page('The administrator password does not match the active Cloudflare secret. <a href="/account">Try again</a>.',403);return login(env,'admin','')}const email=String(d.get('email')||'').trim().toLowerCase();if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return page('Enter a valid email.',400);if(action==='register'){const salt=random(),id=random();try{await env.DB.prepare('INSERT INTO catalogue_users VALUES(?,?,?,?,?)').bind(id,email,salt,await password(p,salt),Date.now()).run()}catch{return page('Registration failed. Try signing in or use another email.',400)}return login(env,id,film,salt)}const a=await env.DB.prepare('SELECT * FROM catalogue_users WHERE email=?').bind(email).first();const derived=await password(p,a?.salt||'dummy-salt');if(!a||!equal(derived,a.password))return page('Invalid email or password. '+recoveryLink+' <a href="/account">Try again</a>.',403);return login(env,a.id,film,a.salt)}
if(!user)return page('Please sign in first. <a href="/account">Sign in</a>.',401);
if(String(action).startsWith('staff-'))return await staffAction(env,req,d,user,access);
if(action==='submission-save'){
 if(!access.has('review'))return page('Permission required.',403);
 await env.DB.prepare(submissionSchema).run();const id=d.get('submission_id');const m=safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_submissions WHERE id=?').bind(id).first():null;if(!m||m.status!=='pending')return page('Submission is no longer pending.',409);
 const f=submissionData(d),decision=d.get('decision');if(!f||!['draft','approve','reject'].includes(decision))return page('Invalid submission details.',400);
 if(decision==='approve'){
 if(d.get('rights')!=='yes'||!f.permission)return page('Record your source and rights review and confirm rights before publication.',400);
 if(d.get('duplicate_ok')!=='yes'&&(await collection(env,req)).some(m=>m.category===f.category&&norm(m.title)===norm(f.title)&&(!m.year||!f.year||Number(m.year)===Number(f.year))))return page('A matching title already exists. Review the catalogue or allow an intentional duplicate if this is a distinct edition.',409);const movie={id:'approved-'+id,title:f.title,category:f.category,year:f.year,version:f.version,resolution:f.resolution,format:f.format,file_size:f.file_size,audio:f.audio,runtime:f.runtime,notes:f.notes,discs:[]};
 await env.DB.batch([env.DB.prepare("INSERT INTO catalogue_edits(id,data,deleted,created) SELECT ?,?,0,? WHERE EXISTS (SELECT 1 FROM catalogue_submissions WHERE id=? AND status='pending')").bind(movie.id,JSON.stringify(movie),Date.now(),id),env.DB.prepare("INSERT INTO catalogue_links(film,url) SELECT ?,? WHERE EXISTS (SELECT 1 FROM catalogue_submissions WHERE id=? AND status='pending')").bind(movie.id,f.url,id),env.DB.prepare("UPDATE catalogue_submissions SET data=?,status='approved' WHERE id=? AND status='pending'").bind(JSON.stringify(f),id)]);
 }else await env.DB.prepare("UPDATE catalogue_submissions SET data=?,status=? WHERE id=? AND status='pending'").bind(JSON.stringify(f),decision==='reject'?'rejected':'pending',id).run();
 await audit(env,user.uid,'submission-'+decision,id,{status:m.status},{status:decision==='approve'?'approved':decision==='reject'?'rejected':'pending',title:f.title,category:f.category}).run();
 return redirect('/account?submissions=1');
}
if(action==='contact-unread'||action==='contact-delete'){
 if(user.uid!=='admin')return page('Administrator access required.',403);
 await contactInit(env);const id=d.get('message_id');if(!safeId(id))return page('Invalid message.',400);
 if(action==='contact-delete'){if(d.get('confirm')!=='yes')return page('Please confirm deletion.',400);await env.DB.prepare('DELETE FROM catalogue_contact WHERE id=?').bind(id).run()}
 else await env.DB.prepare('UPDATE catalogue_contact SET is_read=0 WHERE id=?').bind(id).run();
 return redirect('/account?inbox=1');
}
if(action==='news-save'||action==='news-delete'){
 if(action==='news-delete'?!access.admin:!access.has(d.get('news_id')?'news_edit':'news_add'))return page('Permission required.',403);
 await env.DB.prepare(newsSchema).run();
 const id=String(d.get('news_id')||'');const existing=id&&safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_news WHERE id=?').bind(id).first():null;
 if(id&&!existing)return page('News post not found.',404);
 if(action==='news-delete'){if(!existing||d.get('confirm')!=='yes')return page('Please confirm removal.',400);await env.DB.batch([env.DB.prepare('DELETE FROM catalogue_news WHERE id=?').bind(id),audit(env,user.uid,'delete-news',id,existing)]);return redirect('/account?news=1')}
 const title=String(d.get('title')||'').trim(),body=String(d.get('body')||'').trim(),date=String(d.get('date')||'');
 if(!title||title.length>200||!body||body.length>12000||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>day())return page('Please enter a valid headline, article and date no later than today. <a href="/account?news=1">Return to news</a>.',400);
 const nid=id||'news-'+random().slice(0,24);await env.DB.batch([existing?env.DB.prepare('UPDATE catalogue_news SET title=?,body=?,date=? WHERE id=?').bind(title,body,date,id):env.DB.prepare('INSERT INTO catalogue_news(id,title,body,date,created) VALUES(?,?,?,?,?)').bind(nid,title,body,date,Date.now()),audit(env,user.uid,existing?'edit-news':'add-news',nid,existing||null,{title,body,date})]);
 return redirect('/account?news=1');
}
if(action==='logout'){const token=(req.headers.get('Cookie')||'').match(/wp_session=([a-f0-9]{64})/)?.[1];if(token)await env.DB.prepare('DELETE FROM catalogue_sessions WHERE token=?').bind(await hash(token)).run();return redirect('/account',{'Set-Cookie':cookie('',0)})}
if(action==='save-movie'||action==='delete-movie'){
 if(action==='delete-movie'?!access.admin:!access.has(d.get('movie_id')?'edit':'add'))return page('Permission required.',403);
 const list=await collection(env,req),id=String(d.get('movie_id')||''),existing=list.find(f=>f.id===id);
 if(id&&!existing)return page('Movie not found.',404);
 if(action==='delete-movie'){if(!existing||d.get('confirm')!=='yes')return page('Please confirm removal.',400);await env.DB.batch([env.DB.prepare('INSERT INTO catalogue_edits(id,data,deleted,created) VALUES(?,?,1,?) ON CONFLICT(id) DO UPDATE SET deleted=1,data=excluded.data').bind(id,JSON.stringify(existing),Date.now()),audit(env,user.uid,'delete-movie',id,existing)]);return redirect('/account?manage=1')}
 const f=existing?{...existing}:{id:'movie-'+random().slice(0,24)};
 for(const [key,label,max] of movieFields){const v=String(d.get(key)||'').trim();if(v.length>max)return page('Invalid '+esc(label)+'.',400);if(key==='year'){if(v&&!/^[0-9]{4}$/.test(v))return page('Enter a four-digit year.',400);f[key]=v?Number(v):null}else f[key]=v}
 f.category=String(d.get('category')||'');f.notes=String(d.get('notes')||'').trim();
 delete f.noteSource;
 if(!existing||f.notes.replace(/\r\n/g,'\n')!==(existing.notes||'').replace(/\r\n/g,'\n').trim())f.notesEdited=true;
 if(!f.title||!movieCategories.includes(f.category)||f.notes.length>3000)return page('Check title, category and notes.',400);if(d.get('duplicate_ok')!=='yes'&&(!existing||norm(existing.title)!==norm(f.title)||existing.category!==f.category)&&list.some(m=>m.id!==f.id&&m.category===f.category&&norm(m.title)===norm(f.title)&&(!m.year||!f.year||Number(m.year)===Number(f.year))))return page('A matching film already exists in this category. Go back and check the existing entry, or select the intentional duplicate checkbox if this is a distinct edition.',409);
 const count=Number(d.get('disc_count'));if(!Number.isInteger(count)||count<0||count>100)return page('Invalid disc count.',400);
 const discs=[],seen=new Set(),oldDiscs=new Map((existing?.discs||[]).map(x=>[x.id,x])),linkInputs=[];const mainUrls=suppliedLinks(d,'movie_url');if(mainUrls.length)linkInputs.push({id:f.id,raw:mainUrls});
 for(let i=0;i<count;i++){const label=String(d.get('disc_label_'+i)||'').trim();const rawUrls=suppliedLinks(d,'disc_url_'+i);if(!label){if(rawUrls.length)return page('Enter a disc label for each supplied disc link.',400);continue}const prior=String(d.get('disc_id_'+i)||'');const did=oldDiscs.has(prior)?prior:'disc-'+random().slice(0,12);if(seen.has(did)||label.length>80)return page('Invalid disc details.',400);seen.add(did);const item={id:did,label,format:String(d.get('disc_format_'+i)||'').trim(),file_size:String(d.get('disc_size_'+i)||'').trim(),runtime:String(d.get('disc_runtime_'+i)||'').trim()};if([item.format,item.file_size,item.runtime].some(v=>v.length>80))return page('Disc field too long.',400);discs.push(item);if(rawUrls.length)linkInputs.push({id:f.id+'--'+did,raw:rawUrls})}
 if(!access.admin&&(existing?.discs||[]).some(d=>!seen.has(d.id)))return page('Only the administrator may remove discs from an existing entry.',403);if(discs.length)f.discs=discs;else delete f.discs;
 if(linkInputs.length&&!access.has('links'))return page('Download-link management permission required.',403);if(linkInputs.length&&d.get('movie_link_rights')!=='yes')return page('Confirm distribution permission before saving download links.',400);if(mainUrls.length&&discs.length)return page('For a multi-disc entry, use the individual disc link fields instead of the main film link.',400);
 const targets=discs.length?discs.map(d=>f.id+'--'+d.id):[f.id],oldTargets=new Set(existing?(existing.discs?.length?existing.discs.map(d=>f.id+'--'+d.id):[f.id]):[]),linkJobs=[];
 for(const target of targets){const prior=await downloadOptions(env,target),raw=linkInputs.find(x=>x.id===target)?.raw||[];if(raw.length>10)return page('Use at most ten links per film or disc.',400);const urls=raw.map(providerUrl);if(urls.some(u=>!u))return page('Use a valid HTTPS provider URL for every download link.',400);const combined=[...new Set([...prior,...urls])];if(!combined.length&&(!oldTargets.has(target)||access.has('links')))return page('At least one authorised download link is required for each film or disc. Use Back to complete the missing links.',400);if(combined.length>10)return page('Use at most ten links per film or disc.',400);const jobs=mirrorJobs(env,target,urls,prior);if(jobs.length)linkJobs.push(...jobs,audit(env,user.uid,'edit-link',target,{film:target,urls:prior},{film:target,urls:combined}))}

 await env.DB.batch([env.DB.prepare('INSERT INTO catalogue_edits(id,data,deleted,created) VALUES(?,?,0,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,deleted=0').bind(f.id,JSON.stringify(f),Date.now()),audit(env,user.uid,existing?'edit-movie':'add-movie',f.id,existing||null,f),...linkJobs]);
 return redirect(existing&&d.get('from_film')==='1'?'/#film/'+encodeURIComponent(f.id):'/account?manage=1');
}
if(action==='folder-scan'){if(user.uid!=='admin')return page('Administrator access required.',403);return scanFolder(env,req,d)}
if(action==='bulk-review'||action==='bulk-save'){if(user.uid!=='admin')return page('Administrator access required.',403);const rows=await bulkRows(env,req,d.get('rows'));if(!rows)return page('Invalid entries: use up to 100 unique catalogue IDs and valid individual links. <a href="/account?bulk=1">Try again</a>.',400);if(action==='bulk-review'){const packed=rows.map(x=>x.id+','+x.url).join('\n');return page('<h2>Review authorised links</h2><p>Existing links will be skipped.</p>'+rows.map(x=>'<p>'+esc(x.title)+' — '+esc(x.url)+'</p>').join('')+form('bulk-save','<textarea name="rows" hidden>'+esc(packed)+'</textarea><label><input type="checkbox" name="rights" value="yes" required> I have permission to distribute every listed file.</label>'+submit('Save reviewed links')))}if(d.get('rights')!=='yes')return page('Permission confirmation required.',400);const result=await env.DB.batch(rows.map(x=>env.DB.prepare('INSERT INTO catalogue_links(film,url) VALUES(?,?) ON CONFLICT(film) DO NOTHING').bind(x.id,x.url)));const n=result.reduce((a,x)=>a+(x.meta?.changes||0),0);return page('<h2>Import complete</h2><p>'+n+' links saved; '+(rows.length-n)+' skipped.</p><a href="/account?bulk=1">Import more</a>')}
if(action==='save-link'&&access.has('links')){const url=providerUrl(d.get('url'));if(!film||!url||d.get('rights')!=='yes'||!(await films(env,req)).some(f=>f.id===film))return page('Choose a valid film and an authorised HTTPS provider URL.',400);const prior=await downloadOptions(env,film);if(!prior.includes(url)&&prior.length>=10)return page('Maximum ten links per film or disc.',400);await env.DB.batch([...mirrorJobs(env,film,[url],prior),audit(env,user.uid,'edit-link',film,{film,urls:prior},{film,urls:[...new Set([...prior,url])]})]);return redirect('/account?film='+encodeURIComponent(film))}
if(action==='remove-link'&&user.uid==='admin'){const prior=await staffTarget(env,req,'link',film);await env.DB.batch([env.DB.prepare('DELETE FROM catalogue_links WHERE film=?').bind(film),env.DB.prepare('DELETE FROM catalogue_mirrors WHERE film=?').bind(film),audit(env,user.uid,'delete-link',film,prior||null)]);return redirect('/account')}
if(action==='set-limit'&&user.uid==='admin'){const uid=d.get('uid'),limit=Number(d.get('limit'));if(!safeId(uid)||!Number.isInteger(limit)||limit<1||limit>1000||!(await env.DB.prepare('SELECT id FROM catalogue_users WHERE id=?').bind(uid).first()))return page('Invalid member or allowance.',400);await env.DB.prepare('INSERT INTO catalogue_member_settings(uid,daily_limit) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET daily_limit=excluded.daily_limit').bind(uid,limit).run();return redirect('/account?member='+encodeURIComponent(uid))}
if(action==='download'){if(!(await films(env,req)).some(f=>f.id===film))return page('This catalogue entry is no longer available.',404);const options=await downloadOptions(env,film);if(!options.length)return page('No authorised download is available for this title.',404);const choice=Number(d.get('provider')||0);if(!Number.isInteger(choice)||choice<0||choice>=options.length)return page('Invalid download provider. Reopen the film and try again.',400);const a={url:options[choice]};if(user.uid!=='admin'){const quota=await env.DB.prepare('INSERT INTO catalogue_usage VALUES(?,?,1) ON CONFLICT(uid,day) DO UPDATE SET count=count+1 WHERE count<COALESCE((SELECT daily_limit FROM catalogue_member_settings WHERE uid=excluded.uid),3) RETURNING count').bind(user.uid,day()).first();if(!quota)return page('Daily limit reached. Your allowance resets at midnight UK time.',429)}if(user.uid!=='admin')await env.DB.prepare('INSERT INTO catalogue_download_history(uid,film,requested) VALUES(?,?,?)').bind(user.uid,film,Date.now()).run();return page('<h2>Download ready</h2><p>Your authorised download request has been approved. Open the provider link below to continue.</p><p><a class="button" href="'+esc(a.url)+'" rel="noreferrer noopener" target="_blank">Download from '+esc(hostName(a.url))+' ↗</a></p><p>For folder links, select the file on the provider page. If the provider does not start a download automatically, use its download controls.</p><p><a href="/account">Return to account</a></p>')}return page('Invalid action.',400)}
if(req.method!=='GET')return page('Method not allowed.',405);
if(u.searchParams.has('reset'))return resetPage();
if(u.searchParams.has('resets'))return user?.uid==='admin'?await resetQueue(env.DB):page('Administrator access required.',403);
const titles=await films(env,req),selected=titles.find(f=>f.id===film);if(!user)return page('<h2>Member sign in</h2><p>Register for free to request up to 3 authorised downloads per UK day.</p>'+form('login',hidden(film)+credentials+submit('Sign in'))+'<p>'+recoveryLink+'</p><h2>Create an account</h2>'+form('register',hidden(film)+credentials+submit('Register'))+'<details><summary>Administrator sign in</summary>'+form('admin-login','<label>Admin password<input type="password" name="password" required minlength="12"></label>'+submit('Admin sign in'))+'</details>');
if(access.has('review')&&u.searchParams.has('submissions'))return await submissionInbox(env,u);
if(user.uid==='admin'&&u.searchParams.has('inbox'))return await contactInbox(env,u);
if(u.searchParams.has('news')&&(access.has('news_add')||access.has('news_edit')||access.has('request_delete'))){await env.DB.prepare(newsSchema).run();const id=u.searchParams.get('news');if(id==='new')return access.has('news_add')?page(newsEditor()):page('Permission required.',403);if(id!=='1'){const n= safeId(id)?await env.DB.prepare('SELECT * FROM catalogue_news WHERE id=?').bind(id).first():null;if(!n)return page('News post not found.',404);if(u.searchParams.has('remove')&&!access.admin)return access.has('request_delete')?page(requestDeleteForm('news',n.id,n.title)):page('Permission required.',403);if(u.searchParams.has('remove'))return page('<h2>Remove news</h2><p>Remove '+esc(n.title)+'?</p>'+form('news-delete','<input type="hidden" name="news_id" value="'+esc(n.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> Confirm removal</label>'+submit('Remove news'))+'<p><a href="/account?news=1">Cancel</a></p>');return access.has('news_edit')?page(newsEditor(n)):page('Permission required.',403)}
 const list=await newsList(env);return page('<h2>Manage news</h2><p><a class="button" href="/account?news=new">Add news</a> <a href="/account">Back to admin dashboard</a></p>'+list.map(n=>'<article class="post"><h3>'+esc(n.title)+'</h3><p>'+esc(n.date)+'</p><p><a href="/account?news='+encodeURIComponent(n.id)+'">Edit</a> · <a href="/account?news='+encodeURIComponent(n.id)+'&amp;remove=1">Remove</a></p></article>').join(''))}
if(user.uid==='admin'&&u.searchParams.has('bulk')){return page(scanForm(u.searchParams.get('category')||''))}
if((access.has('add')||access.has('edit')||access.has('request_delete'))&&(u.searchParams.has('manage')||u.searchParams.has('movie')||u.searchParams.has('remove_movie'))){
 const list=await collection(env,req),movie=u.searchParams.get('movie'),remove=u.searchParams.get('remove_movie');
 if(remove){const f=list.find(x=>x.id===remove);if(!f)return page('Movie not found.',404);if(!access.admin)return access.has('request_delete')?page(requestDeleteForm('movie',f.id,f.title)):page('Permission required.',403);return page('<h2>Remove movie</h2><p>Remove '+esc(f.title)+' from the public catalogue? Existing download links will no longer be accessible through this site.</p>'+form('delete-movie','<input type="hidden" name="movie_id" value="'+esc(f.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> Confirm removal</label>'+submit('Remove movie'))+'<p><a href="/account?manage=1">Cancel</a></p>')}
 if(movie){if(!access.has(movie==='new'?'add':'edit'))return page('Permission required.',403);const f=movie==='new'?{}:list.find(x=>x.id===movie);if(!f)return page('Movie not found.',404);const canLinks=access.has('links');const linked=new Map();if(canLinks&&f.id){for(const id of [f.id,...(f.discs||[]).map(d=>f.id+'--'+d.id)]){const urls=await downloadOptions(env,id);if(urls.length)linked.set(id,urls)}}if(movie==='new'&&!canLinks)return page('Adding a film now requires download-link management permission. Ask the administrator to enable it.',403);return page(movieForm(f,canLinks,linked,u.searchParams.get('from_film')==='1'),200,{'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' blob:; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"})}
 return page(manageMovies(list,u));
 }
if(access.admin||access.moderator){
 if(u.searchParams.has('deletions'))return page(await staffDeletionPage(env,user,access));
 if(u.searchParams.has('stafflog'))return page(await staffLogPage(env,user,access));
 if(u.searchParams.has('report_problem'))return page('<h2>Report a staff problem</h2>'+staffBack+form('staff-report','<label>Describe the issue<textarea name="report" maxlength="1000" required></textarea></label>'+submit('Send to administrator')));
 if(u.searchParams.has('reports')&&access.has('links')){const rows=(await env.DB.prepare('SELECT * FROM catalogue_reports WHERE resolved=0 '+(access.admin?'':"AND film<>'' ")+'ORDER BY created DESC LIMIT 100').all()).results;return page('<h2>Reports awaiting review</h2>'+staffBack+rows.map(m=>'<article class="post"><h3>'+esc(m.film?titles.find(f=>f.id===m.film)?.title||m.film:'Staff issue')+'</h3><p>'+staffDate(m.created)+'</p><p class="contact-message">'+esc(m.body)+'</p>'+form('staff-report-resolve','<input type="hidden" name="report_id" value="'+esc(m.id)+'">'+submit('Mark resolved'))+'</article>').join('')+(rows.length?'':'<p>No open reports.</p>'))}

 if(u.searchParams.has('staffann')){const rows=(await env.DB.prepare('SELECT * FROM catalogue_staff_announcements ORDER BY created DESC LIMIT 50').all()).results;return page('<h2>Staff announcements</h2>'+staffBack+(access.admin?form('staff-announce','<label>Announcement<textarea name="announcement" maxlength="3000" required></textarea></label>'+submit('Publish to staff')):'')+rows.map(m=>'<article class="post"><p>'+staffDate(m.created)+'</p><p class="contact-message">'+esc(m.body)+'</p></article>').join(''))}
 if(u.searchParams.has('staffnotes')&&access.has('notes')){const rows=(await env.DB.prepare('SELECT * FROM catalogue_staff_notes ORDER BY created DESC LIMIT 100').all()).results;return page('<h2>Staff notes</h2>'+staffBack+form('staff-note','<label>Film<select name="film">'+titles.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.title)+'</option>').join('')+'</select></label><label>Private note<textarea name="note" required maxlength="2000"></textarea></label>'+submit('Add note'))+rows.map(m=>'<article class="post"><h3>'+esc(titles.find(f=>f.id===m.film)?.title||m.film)+'</h3><p>'+staffDate(m.created)+' · '+esc(m.uid)+'</p><p class="contact-message">'+esc(m.body)+'</p></article>').join(''))}
}
if(access.moderator&&!selected)return page(await staffDashboard(env,user,access,titles));
 let body;
 if(user.uid!=='admin'){
  body='<h2>Member account</h2>'+form('logout',submit('Sign out'))+memberSecurity+'<p>'+staffButton('The Workprint Lounge','/lounge')+'</p>';
 }
 if(user.uid==='admin'){
  const resets=await env.DB.prepare('SELECT COUNT(*) AS n FROM reset_queue').first();
  const dels=await env.DB.prepare("SELECT COUNT(*) AS total FROM catalogue_delete_requests WHERE status='pending'").first();
  await env.DB.prepare(submissionSchema).run();
  const pending=await env.DB.prepare("SELECT COUNT(*) AS total FROM catalogue_submissions WHERE status='pending'").first();
  await contactInit(env);
  const unread=await env.DB.prepare('SELECT COUNT(*) AS total FROM catalogue_contact WHERE is_read=0').first();
  body=adminDashboard({pending:pending?.total,unread:unread?.total,resets:resets.n,deletions:dels?.total},access.admin);
  const links=await env.DB.prepare('SELECT film FROM catalogue_links').all();const offset=Math.max(0,Math.min(1000000,Number.parseInt(u.searchParams.get('offset')||'0',10)||0));const users=await env.DB.prepare('SELECT u.id,u.email,u.created,COALESCE(s.daily_limit,3) AS daily_limit,s.last_login,COALESCE(q.count,0) AS used,EXISTS (SELECT 1 FROM catalogue_staff st WHERE st.uid=u.id) AS is_moderator FROM catalogue_users u LEFT JOIN catalogue_member_settings s ON s.uid=u.id LEFT JOIN catalogue_usage q ON q.uid=u.id AND q.day=? ORDER BY u.created DESC,u.id LIMIT 101 OFFSET ?').bind(day(),offset).all();const member=u.searchParams.get('member');const opts=titles.map(f=>'<option value="'+esc(f.id)+'"'+(f.id===film?' selected':'')+'>'+esc(f.title)+' ('+esc(f.year)+')'+(links.results.some(l=>l.film===f.id)?' — link set':'')+'</option>').join('');body+='<div class="admin-section" id="links"><h2>Authorised download links</h2><a href="#dashboard">Back to top ↑</a></div><div class="admin-forms">'+form('save-link','<label>Film<select name="film">'+opts+'</select></label><label>Download provider URL (HTTPS)<input type="url" name="url" required></label><label><input type="checkbox" name="rights" value="yes" required> I have permission to distribute this material.</label>'+submit('Save link'))+form('remove-link','<label>Film<select name="film">'+opts+'</select></label>'+submit('Remove link'))+'</div><div class="admin-section" id="members"><h2>Registered members</h2><a href="#dashboard">Back to top ↑</a></div><div class="table-scroll"><table class="catalogue-table"><thead><tr><th>Email</th><th>Role</th><th>Joined</th><th>Today</th><th>Details</th></tr></thead><tbody>'+users.results.slice(0,100).map(x=>'<tr><td>'+esc(x.email)+'</td><td>'+(x.is_moderator?'Moderator':'Member')+'</td><td>'+esc(new Date(x.created).toLocaleDateString('en-GB',{timeZone:'Europe/London'}))+'</td><td>'+x.used+' / '+x.daily_limit+'</td><td><a href="/account?member='+encodeURIComponent(x.id)+'#member-details">View details</a></td></tr>').join('')+'</tbody></table></div><p>'+(offset?'<a href="/account?offset='+Math.max(0,offset-100)+'#members">Previous</a> ':'')+(users.results.length>100?'<a href="/account?offset='+(offset+100)+'#members">Next</a>':'')+'</p>';if(safeId(member)){const m=await env.DB.prepare('SELECT u.id,u.email,u.created,COALESCE(s.daily_limit,3) AS daily_limit,s.last_login,COALESCE(q.count,0) AS used FROM catalogue_users u LEFT JOIN catalogue_member_settings s ON s.uid=u.id LEFT JOIN catalogue_usage q ON q.uid=u.id AND q.day=? WHERE u.id=?').bind(day(),member).first();if(m){body+='<div id="member-details"></div>'+await staffRoleForm(env,m.id);const total=await env.DB.prepare('SELECT COALESCE(SUM(count),0) AS total FROM catalogue_usage WHERE uid=?').bind(member).first();const history=await env.DB.prepare('SELECT film,requested FROM catalogue_download_history WHERE uid=? ORDER BY requested DESC LIMIT 50').bind(member).all();const when=t=>t?new Date(t).toLocaleString('en-GB',{timeZone:'Europe/London'}):'Not recorded';body+='<h2>Member details</h2><dl><dt>Email</dt><dd>'+esc(m.email)+'</dd><dt>Registered</dt><dd>'+esc(when(m.created))+'</dd><dt>Last login</dt><dd>'+esc(when(m.last_login))+'</dd><dt>Daily allowance</dt><dd>'+m.daily_limit+'</dd><dt>Used today</dt><dd>'+m.used+'</dd><dt>Remaining today</dt><dd>'+Math.max(0,m.daily_limit-m.used)+'</dd><dt>Total requests</dt><dd>'+total.total+'</dd></dl>'+form('set-limit','<input type="hidden" name="uid" value="'+esc(m.id)+'"><label>Daily download allowance (1–1000)<input type="number" name="limit" min="1" max="1000" required value="'+m.daily_limit+'"></label>'+submit('Save allowance'))+'<h2>Recent download requests</h2><p>History recorded from this update onward.</p>'+history.results.map(h=>'<p>'+esc(titles.find(f=>f.id===h.film)?.title||h.film)+' — '+esc(when(h.requested))+'</p>').join('')}}}else{const q=await env.DB.prepare('SELECT count FROM catalogue_usage WHERE uid=? AND day=?').bind(user.uid,day()).first();const setting=await env.DB.prepare('SELECT daily_limit FROM catalogue_member_settings WHERE uid=?').bind(user.uid).first();const limit=setting?.daily_limit??3;body+='<p>Remaining today: '+Math.max(0,limit-(q?.count||0))+' / '+limit+'. Resets at midnight UK time.</p>'}if(selected){body+='<h2>Report a problem with this entry</h2>'+form('staff-report',hidden(film)+'<label>Describe the problem<textarea name="report" maxlength="1000" required placeholder="Broken link or incorrect information"></textarea></label>'+submit('Send report'));const options=await downloadOptions(env,film);body+='<h2>'+esc(selected.title)+'</h2>'+(options.length?'<p>Choose a download provider:</p>'+options.map((url,i)=>form('download',hidden(film)+'<input type="hidden" name="provider" value="'+i+'">'+submit('Download from '+hostName(url)))).join(''):'<p>No authorised download link has been added yet.</p>')}return page(body)}catch(e){console.error('Account request failed',e?.message);return page('Account service is unavailable. Please try again later.',503)}}};


// Public previews contain only a JPEG. Video ranges are restricted to the administrator.
const shotSchema='CREATE TABLE IF NOT EXISTS movie_screenshots (film TEXT NOT NULL, token TEXT NOT NULL, jpeg BLOB NOT NULL, PRIMARY KEY(film,token))';
async function screenshots(req,env,u){
 const film=u.searchParams.get('id'),token=u.searchParams.get('shot'),db=env.DB;
 const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
 if(!safeId(film)||(token!==null&&!safeId(token)))return fail(400);
 const read=req.method==='GET';
 if(!read){
  if(!(req.method==='POST'&&!token||req.method==='DELETE'&&token))return fail(405);
  if(req.headers.get('Origin')!==u.origin)return fail(403);
  const access=await staffAccess(env,await session(env,req));
  if(!access.has('edit'))return fail(403);
 }
 await db.prepare(shotSchema).run();
 if(read&&token){
  const row=await db.prepare('SELECT jpeg FROM movie_screenshots WHERE film=? AND token=?').bind(film,token).first();
  return row?new Response(new Uint8Array(row.jpeg),{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cache-Control':'private, no-cache'}}):fail(404);
 }
 if(read){
  const {results}=await db.prepare('SELECT token FROM movie_screenshots WHERE film=? ORDER BY rowid').bind(film).all();
  return Response.json(results.map(r=>r.token),{headers:{'Cache-Control':'no-store'}});
 }
 if(!(await collection(env,req)).some(f=>f.id===film))return fail(404);
 if(req.method==='DELETE'){
  await db.prepare('DELETE FROM movie_screenshots WHERE film=? AND token=?').bind(film,token).run();
  return new Response(null,{status:204});
 }
 if(req.headers.get('Content-Type')!=='image/jpeg')return fail(415);
 const size=Number(req.headers.get('Content-Length'));
 if(!size||size>1048576)return fail(413);
 const bytes=new Uint8Array(await req.arrayBuffer());
 if(bytes.length!==size||size<32||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail(400);
 const key=crypto.randomUUID();
 const result=await db.prepare('INSERT INTO movie_screenshots(film,token,jpeg) SELECT ?,?,? WHERE (SELECT count(*) FROM movie_screenshots WHERE film=?)<12').bind(film,key,bytes.buffer,film).run();
 if(!result.meta.changes)return fail(409);
 return Response.json(key,{status:201});
}
async function stills(req,env,u){
 const db=env.DB, id=u.searchParams.get('id'), action=u.searchParams.get('action');
 const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
 const init=()=>db.prepare('CREATE TABLE IF NOT EXISTS film_stills (film TEXT PRIMARY KEY, jpeg BLOB NOT NULL)').run();
 if(!action&&req.method==='GET'&&safeId(id)){
   const row=await db.prepare('SELECT jpeg FROM film_stills WHERE film=?').bind(id).first();
   return row?new Response(new Uint8Array(row.jpeg),{headers:{...headers,'Content-Type':'image/jpeg','Cache-Control':'public, max-age=900'}}):fail(404);
 }
 if((await session(env,req))?.uid!=='admin')return fail(403);
 if(action==='panel'&&req.method==='GET'){
   await init();
   return new Response(stillPanel,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; img-src 'self' blob:"}});
 }
 if(action==='list'&&req.method==='GET'){
   const list=await films(env,req);
   const pending=new Set((await db.prepare("SELECT film FROM catalogue_links WHERE url LIKE 'https://%pixeldrain.com/%' UNION SELECT film FROM catalogue_mirrors WHERE url LIKE 'https://%pixeldrain.com/%' EXCEPT SELECT film FROM film_stills").all()).results.map(r=>r.film));
   return Response.json(list.filter(f=>pending.has(f.id)).map(({id,title,version})=>({id,title,version})),{headers});
 }
 if(!safeId(id))return fail(400);
 if((action==='video'||action==='inspect')&&req.method==='GET'){
   const inspect=action==='inspect';
   const info=[];
   const range=req.headers.get('Range')||'bytes=0-';
   if(!/^bytes=\d{1,15}-\d{0,15}$/.test(range))return fail(416);
   for(const link of await downloadOptions(env,id)){
     if(!validUrl(link)){info.push('Unsupported link');continue}
     let path=new URL(link).pathname;
     const folder=path.match(/^\/d\/([a-zA-Z0-9]{8})\/?$/);
     if(folder){
       path='/api/filesystem/'+folder[1];
       const stat=await fetch('https://pixeldrain.com'+path+'?stat',{redirect:'manual'});
       if(!stat.ok){info.push('Folder HTTP '+stat.status);continue}
       let meta=await stat.json();
       for(let depth=0;depth<3 && meta.children?.length===1;depth++){
         const child=meta.children[0];
         if(child.type==='file'||!child.name||/[/\\]/.test(child.name)||child.name==='..'||child.name==='.')break;
         path+='/'+encodeURIComponent(child.name);
         const inner=await fetch('https://pixeldrain.com'+path+'?stat',{redirect:'manual'});
         if(!inner.ok)break;
         meta=await inner.json();
       }
       if(Array.isArray(meta.children)){
         const videos=meta.children.filter(x=>x.type==='file'&&/\.(mp4|mkv|mov|avi|webm|m4v|mpg|mpeg)$/i.test(x.name)&&!/[\\/\x00-\x1f]/.test(x.name));
         if(videos.length!==1){info.push('Folder: '+videos.length+' videos, '+meta.children.length+' items '+meta.children.slice(0,5).map(x=>x.type+' '+String(x.name).split('.').pop().slice(-8)).join(', '));continue}
         path+='/'+encodeURIComponent(videos[0].name);
       }
     }
     const file=path.match(/^\/u\/([a-zA-Z0-9]{8})\/?$/);
     if(!file&&!path.startsWith('/api/filesystem/'))continue;
     const src='https://pixeldrain.com'+(file?'/api/file/'+file[1]:path);
     let res;
     const start=Number(range.slice(6).split('-')[0]);
     const end=Math.min(Number(range.split('-')[1]||Infinity),start+4194303);
     try{res=await fetch(src,{headers:{Range:inspect?'bytes=0-4095':'bytes='+start+'-'+end},redirect:'manual'})}
     catch{info.push('Connection error');continue}
     if(inspect){
       const type=res.headers.get('Content-Type')?.split(';')[0]||'unknown';
       let container='';
       if(res.status===206&&Number(res.headers.get('Content-Length'))===4096){
         const data=new Uint8Array(await res.arrayBuffer().catch(()=>new ArrayBuffer(0)));
         const head=Array.from(data.slice(0,4)).join(',');
         container=({'26,69,223,163':'Matroska/WebM','82,73,70,70':'RIFF','80,75,3,4':'ZIP','82,97,114,33':'RAR'})[head]||'';
       }else await res.body?.cancel().catch(()=>{});
       info.push((file?'File':'Filesystem')+' HTTP '+res.status+' '+type+' '+container);
       continue;
     }
     if(res.status!==206||!res.headers.has('Content-Range')){await res.body?.cancel().catch(()=>{});continue}
     const mime=res.headers.get('Content-Type')?.split(';')[0];
     const h=new Headers({...headers,'Content-Type':/^video\/[a-z0-9.+-]+$/i.test(mime)?mime:'video/mp4','Accept-Ranges':'bytes','Content-Range':res.headers.get('Content-Range')});
     if(res.headers.has('Content-Length'))h.set('Content-Length',res.headers.get('Content-Length'));
     return new Response(res.body,{status:206,headers:h});
   }
   return inspect?Response.json(info,{headers}):fail(404);
 }
 if(action==='save'&&req.method==='POST'){
   if(req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='image/jpeg')return fail(403);
   const size=Number(req.headers.get('Content-Length'));
   if(!size||size>800000)return fail(413);
   const bytes=new Uint8Array(await req.arrayBuffer());
   if(bytes.length!==size||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail(400);
   if(!(await films(env,req)).some(f=>f.id===id))return fail(404);
   await db.prepare('INSERT INTO film_stills(film,jpeg) VALUES(?,?) ON CONFLICT(film) DO NOTHING').bind(id,bytes.buffer).run();
   return new Response(null,{status:204});
 }
 return fail(404);
}
const stillPanel=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Film screenshots</title>
<style>body{background:#100e21;color:#eef;font:17px system-ui;margin:4% auto;width:92%;max-width:960px}button,select,a{font:inherit;color:white;background:#534276;border:0;border-radius:6px;padding:10px;margin:4px;max-width:95%}button:disabled{opacity:.45}canvas{width:100%}video{width:1px;height:1px}</style>
<a href="/account">Dashboard</a><h1>Film screenshots</h1>
<p>Only Pixeldrain entries without screenshots are listed. Batch mode publishes each successful preview immediately. Unsupported videos are skipped.</p>
<select id="choice"></select><br><button id="test">Preview selected</button><button id="save" disabled>Publish preview</button><button id="batch">Capture and publish all</button><button id="stop" disabled>Stop after current film</button>
<p id="status" role="status">Loading films…</p><canvas hidden></canvas><div id="errors"></div>
<script>
const el=id=>document.getElementById(id), c=document.querySelector('canvas'), ctx=c.getContext('2d',{willReadFrequently:true});
let stop=false, current=null;
const endpoint=(action,id)=>'/film-stills?action='+action+'&id='+encodeURIComponent(id||'');
const report=s=>el('status').textContent=s;
function busy(on){for(const k of ['test','choice','batch'])el(k).disabled=on;el('stop').disabled=!on;el('save').disabled=on||!current}
function wait(v,name,fn){return new Promise((ok,bad)=>{
 const done=e=>{clearTimeout(timer);v.removeEventListener(name,done);v.removeEventListener('error',done);e?.type===name?ok():bad(Error((v.error?['','Cancelled','Network error','Decode error','Unavailable or unsupported format'][v.error.code]:'Timeout')+' at '+name))};
 const timer=setTimeout(done,22000);v.addEventListener(name,done);v.addEventListener('error',done);fn()
})}
async function capture(id){
 current=null;c.hidden=true;
 const v=document.createElement('video');v.muted=true;v.preload='metadata';v.playsInline=true;document.body.append(v);
 try{
 await wait(v,'loadedmetadata',()=>v.src=endpoint('video',id)+'&attempt='+Date.now());
 if(!Number.isFinite(v.duration)||!v.videoWidth||!v.videoHeight)throw Error('Unsupported format');
 const w=Math.min(640,v.videoWidth),h=Math.round(w*v.videoHeight/v.videoWidth);
 if(!h||h>1100)throw Error('Unexpected dimensions');
 c.width=w*3;c.height=h;
 for(let i=0;i<3;i++){
 let good=false;
 for(const offset of [0,.035,.07]){
 await wait(v,'seeked',()=>v.currentTime=v.duration*([.14,.37,.61][i]+offset));
 ctx.drawImage(v,w*i,0,w,h);
 const data=ctx.getImageData(i*w,0,w,h).data;
 let sum=0,sq=0,n=0;
 for(let j=0;j<data.length;j+=388){const x=data[j+1];sum+=x;sq+=x*x;n++}
 if(sum/n>15&&sq/n-(sum/n)**2>140){good=true;break}
 }
 if(!good)throw Error('Too dark or blank');
 }
 c.hidden=false;current=id;
 }finally{v.removeAttribute('src');v.load();v.remove()}
}
async function publish(){
 const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.87));
 const r=await fetch(endpoint('save',current),{method:'POST',body:blob});
 if(!r.ok)throw Error('Save failed '+r.status);
 for(const o of el('choice').options)if(o.value===current){o.remove();break}
 current=null
}
async function run(all){
 stop=false;busy(true);let count=0,failed=0;
 for(const o of Array.from(all?el('choice').options:el('choice').selectedOptions)){
 if(stop)break;
 report('Capturing '+o.text+' · '+count+' published');
 try{await capture(o.value);if(all){await publish();count++}}
 catch(e){failed++;const p=document.createElement('p');p.textContent=o.text+' — '+e.message;el('errors').prepend(p);current=null}
 }
 report(all?count+' published · '+failed+' skipped':current?'Preview ready':'No preview captured');busy(false)
}
el('choice').onchange=()=>{current=null;c.hidden=true;busy(false)};
const inspect=document.createElement('button');inspect.textContent='Check source';el('test').after(inspect);
inspect.onclick=async()=>{if(el('choice').disabled)return;const id=el('choice').value;report('Checking video…');try{const r=await fetch(endpoint('inspect',id));report(r.ok?(await r.json()).join(' / ')||'No source':'Check returned HTTP '+r.status)}catch{report('Source check failed')}};
el('test').onclick=()=>run(false);el('batch').onclick=()=>run(true);el('stop').onclick=()=>stop=true;
el('save').onclick=async()=>{busy(true);try{await publish();report('Published')}catch(e){report(e.message)}finally{busy(false)}};
fetch(endpoint('list')).then(r=>r.json()).then(list=>{for(const f of list)el('choice').add(new Option([f.title,f.version].filter(Boolean).join(' · '),f.id));report(list.length+' entries awaiting previews')}).catch(()=>report('Cannot load film list'));
</script><details><summary>Offline decoding</summary>
<p>Export extended video samples for offline frame extraction. Each pack contains up to eight pending sources. Keep samples private. Import only reviewed JPEG strips named with the matching film ID.</p>
<label>First row <input type="number" id="row" min="1" value="1"></label>
<button id="samples">Export samples</button>
<label>Import JPEGs <input id="strips" type="file" multiple accept="image/jpeg"></label>
<button id="upload">Publish JPEGs</button></details>
<script>
el('samples').onclick=async()=>{
 const first=Number(el('row').value)-1;
 const list=Array.from(el('choice').options).slice(first,first+8);
 const parts=[];el('samples').disabled=true;
 try{
 for(const o of list){
 report('Sampling '+o.text);
 const read=async(a,b)=>{
   const res=await fetch(endpoint('video',o.value),{headers:{Range:'bytes='+a+'-'+b}});
   if(res.status!==206)throw Error();
   const size=Number(res.headers.get('Content-Range').split('/')[1]);
   const buf=await res.arrayBuffer();
   if(!size||buf.byteLength>b-a+1)throw Error();
   parts.push(JSON.stringify([o.value,size,a,buf.byteLength])+String.fromCharCode(10),buf);
   return [size,buf];
 };
 try{
   const m=1048576,[size,head]=await read(0,2*m-1);
   const bytes=new DataView(head);
   for(let i=4;i<Math.min(512,head.byteLength-4);i++){
     if(bytes.getUint32(i)!==0x6d6f6f76)continue;
     const finish=Math.min(14*m,size,i-4+bytes.getUint32(i-4));
     for(let p=2*m;p<finish;p+=4*m)await read(p,Math.min(p+4*m,finish)-1);
     break;
   }
   for(const f of [.11,.27,.36,.52,.59,.73,.82,1,1.01,1.02,.001,.002]){
     const pos=f>=1?Math.max(0,size-(1+Math.round((f-1)*100))*4*m):f<.01?Math.floor(f*1000)*4*m:Math.floor(f*size);
     if(pos>0)await read(pos,Math.min(size-1,pos+4*m-1));
   }
 }catch{}
 }
 const a=document.createElement('a');a.download='samples-'+(first+1)+'.bin';
 a.href=URL.createObjectURL(new Blob(parts,{type:'application/octet-stream'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 report('Sample pack ready · '+parts.length/2+' ranges');
 }finally{el('samples').disabled=false}
};
el('upload').onclick=async()=>{
 const pending=new Set(Array.from(el('choice').options,o=>o.value));let count=0;
 for(const file of el('strips').files){
 const id=file.name.replace(/\.jpg$/i,'');
 if(!pending.has(id)||file.type!=='image/jpeg')continue;
 const res=await fetch(endpoint('save',id),{method:'POST',body:file});
 if(res.ok)count++;
 }
 report(count+' JPEGs published')
};
</script>`;

