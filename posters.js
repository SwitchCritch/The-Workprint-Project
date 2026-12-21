import {preset} from "./artwork-map.js";
// Separate artwork cache. No updates to film records or download links.
const setup='CREATE TABLE IF NOT EXISTS movie_artwork (identity TEXT PRIMARY KEY, url TEXT NOT NULL)';
const tidy=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
const key=f=>tidy(f.title)+'|'+(f.year||'');
const aliases={
 'leatherface the texas chainsaw massacre part 3':'Leatherface: The Texas Chainsaw Massacre III',
 'texas chainsaw massacre 3':'Leatherface: The Texas Chainsaw Massacre III',
 'the horror of dracula':'Horror of Dracula','the gate 2':'Gate II: The Trespassers',
 'invasion of the flesh hunters':'Cannibal Apocalypse','zombie':'Zombie Flesh Eaters',
 'airplane ii':'Airplane II: The Sequel','critters 2':'Critters 2: The Main Course',
 'porky s 2':"Porky's II: The Next Day",'police academy 2':'Police Academy 2: Their First Assignment',
 'police academy 3':'Police Academy 3: Back in Training','pumpkinhead ii':'Pumpkinhead II: Blood Wings',
 'halloween iii':'Halloween III: Season of the Witch','terminator':'The Terminator',
 'terminator 2':'Terminator 2: Judgment Day','the howling iii':'Howling III',
 'garbage pail kids':'The Garbage Pail Kids Movie','evil dead':'The Evil Dead',
 'evil dead 2':'Evil Dead II','evil dead ii dead by dawn':'Evil Dead II',
 'star wars':'Star Wars: Episode IV - A New Hope','the redemption kickboxer 5':'Kickboxer 5: The Redemption',
 'mad max 3 beyond thunderdome':'Mad Max Beyond Thunderdome',
 'a nightmare on elm street 3 the dream warriors':'A Nightmare on Elm Street 3: Dream Warriors',
 'harlem knights':'Harlem Nights','back to the future ii':'Back to the Future Part II',
 'back to the future iii':'Back to the Future Part III','tremors 2':'Tremors II: Aftershocks',
 'pokémon the first movie':'Pokémon: The First Movie - Mewtwo Strikes Back',
 'semya vurdalakov':'The Family of the Vourdalaks','alien 3':'Alien 3',
 'bram stoker s dracula':'Dracula','wes craven s new nightmare':'New Nightmare',
 'peter pan':'Peter Pan','the fast and the furious':'The Fast and the Furious'
};
const years={'alice in wonderland':1951,'300':2006,'alien 3':1992,'american pie':1999,'american psycho':2000,'beetlejuice':1988,'child s play':1988,'the mask':1994,'super mario bros':1993,'puppet master':1989,'robocop':1987,'total recall':1990,'trucks':1997,'halloween':1978,'halloween ii':1981,'the little mermaid':1989,'a nightmare on elm street':1984,'poltergeist':1982,'sweet home':1989,'f x':1986,'highlander':1986,'the matrix':1999,'toy story':1995,'ghostbusters':1984,'the toxic avenger':1984,'the goonies':1985,'star wars':1977};
const comparable=s=>tidy(s).replace(/^(the|a) /,'').replace(/\b(ii|iii|iv|v|vi|vii|viii)\b/g,x=>({ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8})[x]).replace(/\bpart /g,'').replace(/ /g,'');
async function lookup(f){
 const base=tidy(f.title), title=aliases[base]||f.title, year=Number(f.year||years[base]);
 const q=tidy(title);
 if(!q)return null;
 for(const term of [...new Set([q,year?q+' '+year:q])]){
  const response=await fetch('https://v3.sg.media-imdb.com/suggestion/x/'+encodeURIComponent(term)+'.json',{headers:{'Accept':'application/json','Accept-Language':'en-US'},signal:AbortSignal.timeout(6000)});
  if(!response.ok)throw Error('Poster search HTTP '+response.status);
  const {d=[]}=await response.json();
  const matches=d.filter(m=>/^tt\d+$/.test(m.id)&&m.i?.imageUrl&&(!year||Number(m.y)===year)&&[m.l,m.otl].some(n=>n&&comparable(n)===comparable(title)));
  if(matches.length===1){
   const m=matches[0],url=new URL(m.i.imageUrl);
   if(url.hostname==='m.media-amazon.com'&&url.protocol==='https:'&&url.pathname.endsWith('.jpg'))
    return {label:m.l+' ('+m.y+')',url:url.href.replace(/(?:\._V1_)?\.jpg$/, '._V1_QL85_UX400_.jpg')};
  }
 }
 return null;
}
export async function attachArtwork(env,films){
 try{
  const rows=(await env.DB.prepare('SELECT identity,url FROM movie_artwork').all()).results;
  const images=new Map(rows.map(r=>[r.identity,r.url]));
  for(const f of films)f.artwork=images.get(key(f))||preset(f);
 }catch{ /* Cache may not have been initialised yet. */ for(const f of films)f.artwork=preset(f); /*  */ }
}
export async function posters(req,env,{session,collection,page}){
 const user=await session(env,req);
 if(user?.uid!=='admin')return page('Administrator access required.',403);
 const u=new URL(req.url);
 if(req.method==='GET')return page('<h2>Movie covers</h2><p>Find posters for titles without artwork. Matching uses the title and release year. Review unmatched titles below.</p><button id="check">Check covers</button> <button id="find">Find missing covers</button> <button id="stop">Pause</button><p role="status" id="progress"></p><div id="missing"></div><div id="found"></div><script src="/artwork.js?v=2" defer></script>',200,{'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' https://m.media-amazon.com https://images.metahub.space; base-uri 'none'; frame-ancestors 'none'"});
 if(req.method!=='POST'||req.headers.get('Origin')!==u.origin)return new Response(null,{status:403});
 const ids=u.searchParams.getAll('id');
 if(ids.length<1||ids.length>5)return new Response(null,{status:400});
 await env.DB.prepare(setup).run();
 const films=await collection(env,req);
 const rows=await Promise.all(ids.map(async id=>{
  const f=films.find(x=>x.id===id);
  if(!f)return {id,error:'No entry'};
  try{
   const match=await lookup(f);
   if(match)await env.DB.prepare('INSERT OR IGNORE INTO movie_artwork(identity,url) VALUES(?,?)').bind(key(f),match.url).run();
   return {id,...match};
  }catch(e){return {id,error:e.message.slice(0,65)}}
 }));
 return Response.json(rows,{headers:{'Cache-Control':'no-store'}});
}
