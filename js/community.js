(function(){
'use strict';

const BASE_PATH=(typeof location!=='undefined'&&location.pathname?location.pathname:'/').replace(/[^/]*$/,'')||'/';
const THEMES=[
  { name:'Cellar',   c:'#a8452a', m:'#4a1b10' },
  { name:'Caverns',  c:'#3b5fa8', m:'#14213f' },
  { name:'Depths',   c:'#6a3fa0', m:'#241040' },
  { name:'Dunes',    c:'#d48c3b', m:'#6e3d12' },
  { name:'Canyon',   c:'#c96832', m:'#5c240c' },
  { name:'Oasis',    c:'#2a9d8f', m:'#0f423d' },
  { name:'Pyramid',  c:'#e0b050', m:'#785316' },
  { name:'Emerald',  c:'#3b8c52', m:'#14381f' },
  { name:'Amethyst', c:'#8e4ec6', m:'#321452' },
  { name:'Cobalt',   c:'#3672c9', m:'#122d5c' },
  { name:'Quartz',   c:'#d44d68', m:'#5c1426' },
  { name:'Ember',    c:'#c95b2a', m:'#571d08' }
];
const PAGE=24;

const $=id=>document.getElementById(id);
const api=(path,opt)=>fetch(BASE_PATH+'api/'+path,Object.assign({credentials:'same-origin',cache:'no-store'},opt||{}));

const state={ sort:'new', q:'', mine:false, offset:0, loading:false, user:null, googleAvail:false, delArmed:null, delTimer:0 };

function fmtDate(sec){
  if(!sec) return '';
  try{ return new Date(sec*1000).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); }catch(_){ return ''; }
}
function setMsg(txt){ $('cMsg').textContent=txt||''; $('cMsg').style.display=txt?'block':'none'; }

function renderAuth(){
  const box=$('cAcct');
  const mineBtn=$('cMine');
  box.innerHTML='';
  if(state.user && state.user.signedIn){
    box.style.display='flex';
    const isGoogle=state.user.provider==='google';
    const span=document.createElement('span');
    span.className='acct'+(isGoogle?' ok':'');
    span.textContent=isGoogle
      ? '✔ GOOGLE SIGNED IN AS '+((state.user.nickname||'EXPLORER').toUpperCase())
      : 'SIGNED IN WITH '+String(state.user.provider||'').toUpperCase()+' — PUBLISHING REQUIRES GOOGLE SIGN-IN';
    box.appendChild(span);
    if(!isGoogle && state.googleAvail){
      const gb=document.createElement('button'); gb.className='pbtn'; gb.style.color='#ffd23f';
      gb.textContent='SIGN IN WITH GOOGLE';
      gb.addEventListener('click',()=>{ location.href=BASE_PATH+'api/auth/google/start'; });
      box.appendChild(gb);
    }
    const out=document.createElement('button'); out.className='pbtn'; out.textContent='SIGN OUT';
    out.addEventListener('click',async ()=>{ try{ await api('logout',{method:'POST'}); }catch(_){} state.user={signedIn:false}; state.mine=false; renderAuth(); loadLevels(true); });
    box.appendChild(out);
    if(mineBtn) mineBtn.style.display=isGoogle?'':'none';
  } else if(state.googleAvail){
    box.style.display='flex';
    const span=document.createElement('span'); span.className='acct';
    span.textContent='WANT TO SHARE YOUR OWN LEVEL?';
    box.appendChild(span);
    const gb=document.createElement('button'); gb.className='pbtn'; gb.style.color='#ffd23f';
    gb.textContent='SIGN IN WITH GOOGLE TO PUBLISH';
    gb.addEventListener('click',()=>{ location.href=BASE_PATH+'api/auth/google/start'; });
    box.appendChild(gb);
    if(mineBtn) mineBtn.style.display='none';
  } else {
    box.style.display='none';
    if(mineBtn) mineBtn.style.display='none';
  }
}

async function initAuth(){
  if(typeof fetch!=='function'||!/^https?:$/.test(location.protocol)) return;
  try{
    const r=await api('me');
    if(!r.ok||!/json/.test(r.headers.get('content-type')||'')) return;
    const d=await r.json();
    state.user=d;
    state.googleAvail=Array.isArray(d.providers)&&d.providers.includes('google');
    renderAuth();
  }catch(_){}
}

function makeCard(lv){
  const th=THEMES[Math.max(0,Math.min(THEMES.length-1,lv.theme|0))];
  const card=document.createElement('article');
  card.className='ccard';

  const bar=document.createElement('div');
  bar.className='cswatch';
  bar.style.background='linear-gradient(90deg,'+th.m+','+th.c+','+th.m+')';
  card.appendChild(bar);

  const body=document.createElement('div');
  body.className='cbody';

  const h=document.createElement('h2'); h.textContent=lv.title; body.appendChild(h);
  const by=document.createElement('div'); by.className='cby';
  by.textContent='BY '+String(lv.author||'Explorer').toUpperCase()+(lv.createdAt?' · '+fmtDate(lv.createdAt):'');
  body.appendChild(by);

  if(lv.description){
    const p=document.createElement('p'); p.className='cdesc'; p.textContent=lv.description; body.appendChild(p);
  }

  const tags=document.createElement('div'); tags.className='ctags';
  const addTag=txt=>{ const s=document.createElement('span'); s.className='ctag'; s.textContent=txt; tags.appendChild(s); };
  addTag(th.name);
  addTag(lv.width+'x12');
  addTag('SPD '+lv.speed+'x');
  addTag(lv.ufoFire?'LASERS ON':'LASERS OFF');
  addTag((lv.plays|0)+' PLAY'+(lv.plays===1?'':'S'));
  body.appendChild(tags);

  const act=document.createElement('div'); act.className='cact';
  const play=document.createElement('a'); play.className='pbtn cplay'; play.href='./#P='+lv.id; play.textContent='▶ PLAY';
  act.appendChild(play);
  const edit=document.createElement('a'); edit.className='pbtn'; edit.href='./#E='+lv.id; edit.textContent='EDIT COPY';
  act.appendChild(edit);
  if(lv.isOwner){
    const del=document.createElement('button'); del.className='pbtn cdel'; del.textContent='DELETE';
    del.addEventListener('click',async ()=>{
      if(state.delArmed!==lv.id){
        clearTimeout(state.delTimer);
        state.delArmed=lv.id;
        del.textContent='CONFIRM?';
        state.delTimer=setTimeout(()=>{ state.delArmed=null; del.textContent='DELETE'; },3000);
        return;
      }
      clearTimeout(state.delTimer); state.delArmed=null;
      del.disabled=true; del.textContent='...';
      try{
        const r=await api('levels/'+lv.id,{method:'DELETE'});
        if(r.ok){ card.remove(); if(!$('cGrid').children.length) setMsg('No published levels found.'); }
        else { del.disabled=false; del.textContent='ERROR'; }
      }catch(_){ del.disabled=false; del.textContent='OFFLINE'; }
    });
    act.appendChild(del);
  }
  body.appendChild(act);
  card.appendChild(body);
  return card;
}

async function loadLevels(reset){
  if(state.loading) return;
  state.loading=true;
  if(reset){ state.offset=0; $('cGrid').innerHTML=''; $('cMore').style.display='none'; setMsg('Loading community levels...'); }
  if(typeof fetch!=='function'||!/^https?:$/.test(location.protocol)){
    setMsg('Community levels require online hosting with the Cloudflare API.');
    state.loading=false; return;
  }
  const params=new URLSearchParams({ sort:state.sort, limit:String(PAGE), offset:String(state.offset) });
  if(state.q) params.set('q',state.q);
  if(state.mine) params.set('mine','1');
  try{
    const r=await api('levels?'+params);
    if(!r.ok||!/json/.test(r.headers.get('content-type')||'')){
      setMsg(r.status===404?'Community levels are unavailable on this host (no API backend).':'Could not load community levels right now.');
      state.loading=false; return;
    }
    const d=await r.json();
    const list=Array.isArray(d.levels)?d.levels:[];
    if(reset && !list.length){
      setMsg(state.mine?'You have not published any levels yet. Build one in the Level Editor and click PUBLISH!':state.q?'No levels match "'+state.q+'".':'No levels published yet. Be the first — sign in with Google and publish from the Level Editor!');
      state.loading=false; return;
    }
    setMsg('');
    const grid=$('cGrid');
    list.forEach(lv=>grid.appendChild(makeCard(lv)));
    state.offset+=list.length;
    $('cMore').style.display=list.length===PAGE?'':'none';
  }catch(_){
    setMsg('You appear to be offline. Try again when connected.');
  }
  state.loading=false;
}

$('cSortNew').addEventListener('click',()=>{
  state.sort='new'; $('cSortNew').classList.add('sel'); $('cSortPop').classList.remove('sel'); loadLevels(true);
});
$('cSortPop').addEventListener('click',()=>{
  state.sort='popular'; $('cSortPop').classList.add('sel'); $('cSortNew').classList.remove('sel'); loadLevels(true);
});
$('cMine').addEventListener('click',()=>{
  state.mine=!state.mine; $('cMine').classList.toggle('sel',state.mine); loadLevels(true);
});
$('cRefresh').addEventListener('click',()=>loadLevels(true));
$('cMore').addEventListener('click',()=>loadLevels(false));
let searchTimer=0;
$('cSearch').addEventListener('input',e=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(()=>{ state.q=String(e.target.value||'').trim(); loadLevels(true); },280);
});

initAuth();
loadLevels(true);
})();
