(function(){
'use strict';

/* ============================== BOOT GUARDS ============================== */
/* Show a clear message instead of a title screen that ignores every click. */
function fatal(msg){
  const go=document.getElementById('oGo'), body=document.getElementById('oBody');
  if(body) body.innerHTML=msg;
  if(go){ go.textContent='CANNOT START'; go.style.animation='none'; go.style.color='#ff4b3a'; }
}
/* Offline support goes first, so it is installed even if the 3D part fails below. */
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  const hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(hadController && typeof toast==='function') toast('NEW VERSION READY<br>RELOAD TO UPDATE',4000);
  });
}
if(typeof THREE==='undefined'){ fatal('Could not load the 3D engine.<br>Check your connection and reload the page.'); return; }

/* ============================== SAVE DATA (localStorage, no backend) ============================== */
function storeSig(d){
  const s='EC3D|'+d.best+'|'+d.unlocked+'|'+d.stars.join(',')+'|'+d.times.join(',')+'|v1';
  let h1=0x811c9dc5>>>0, h2=0x01000193>>>0;
  for(let i=0;i<s.length;i++){ const c=s.charCodeAt(i); h1=Math.imul(h1^c,0x01000193)>>>0; h2=Math.imul(h2^(c+i),0x85ebca6b)>>>0; }
  return h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0');
}
let saveTampered=false;
const Store={
  key:'emberCavern3D.v1',
  data:{best:0,unlocked:1,muted:false,stars:[],times:[],fx:true,vol:0.8,amb:true,keys:null},
  load(){ try{ const d=JSON.parse(localStorage.getItem(this.key)||'null');
    if(d&&typeof d==='object'){   /* copy only known fields, and only sane values */
      const b=Math.floor(+d.best), u=Math.floor(+d.unlocked), v=parseFloat(d.vol);
      this.data.best=Number.isFinite(b)&&b>0?b:0;
      this.data.unlocked=Number.isFinite(u)?Math.max(1,u):1;
      this.data.muted=d.muted===true;
      this.data.stars=Array.isArray(d.stars)?d.stars.slice(0,200).map(val=>(Number.isFinite(+val)?(+val|0)&7:0)):[];   /* 1 cleared, 2 all gems, 4 no deaths */
      this.data.times=Array.isArray(d.times)?d.times.slice(0,200).map(val=>(Number.isFinite(+val)&&+val>0?+val:0)):[];
      this.data.fx=d.fx!==false;
      this.data.vol=Number.isFinite(v)?Math.max(0,Math.min(1,v)):0.8;
      this.data.amb=d.amb!==false;
      this.data.keys=(d.keys&&typeof d.keys==='object'&&!Array.isArray(d.keys))?d.keys:null;
      if(typeof d._sig==='string' && d._sig!==storeSig(this.data)){
        /* Save was edited manually in DevTools: reset progress fields, keep preferences */
        this.data.best=0; this.data.unlocked=1; this.data.stars=[]; this.data.times=[];
        saveTampered=true; this.save();
      } else if(typeof d._sig!=='string'){
        /* Legacy pre-checksum save: migrate smoothly and sign it */
        this.save();
      }
    } }catch(e){} },
  save(){ try{ const out=Object.assign({},this.data,{_sig:storeSig(this.data)}); localStorage.setItem(this.key,JSON.stringify(out)); return true; }catch(e){ return false; } },
  reset(){ this.data={best:0,unlocked:1,muted:this.data.muted,stars:[],times:[],fx:this.data.fx,vol:this.data.vol,amb:this.data.amb,keys:this.data.keys}; this.save(); }
};
Store.load();

/* ============================== LEVELS ============================== */
function lvl(W, fn){
  const H = 12, g = [];
  for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const f=(r,a,b,ch)=>{for(let c=a;c<=b;c++) g[r][c]=ch;};
  const p=(r,c,ch)=>{g[r][c]=ch;};
  fn(f,p);
  return g.map(r=>r.join(''));
}
/* Legend: # brick  ^ fire  ~ water  w weeds  S start  D exit door
   G blue gem  R ruby  O gold ring  T trophy  J jetpack  P revolver  A ammo box  E spider  U ufo */
const LEVELS = [
  { name:'THE BURNING CELLAR',
    theme:{brick:'#a8452a', mortar:'#4a1b10', bg:0x140a10, back:0x6b4a4a, amb:0xb59090, key:0xffd9a8},
    grid: lvl(56,(f,p)=>{
      f(11,0,55,'#'); f(11,14,15,'^'); f(11,30,32,'^'); f(11,43,43,'^');
      p(10,2,'S'); f(10,5,6,'G'); f(9,14,15,'G');
      f(9,8,11,'#'); f(8,8,11,'G');
      f(9,18,21,'#'); p(8,19,'R'); p(8,20,'R');
      f(7,23,27,'#'); f(6,23,27,'G');
      f(5,29,34,'#'); p(4,33,'T'); f(4,29,31,'G');
      p(10,38,'#'); p(10,39,'#'); p(9,39,'#'); p(10,40,'#'); p(8,39,'O');
      p(9,43,'R'); p(10,47,'E'); f(10,50,51,'G'); p(10,53,'D');
    })},
  { name:'THE FLOODED CAVERNS',
    theme:{brick:'#3b5fa8', mortar:'#14213f', bg:0x07101c, back:0x4a5f86, amb:0x8aa4d6, key:0xbfe0ff},
    grid: lvl(60,(f,p)=>{
      f(11,0,59,'#'); f(11,10,12,'~'); f(11,26,29,'~'); f(11,38,54,'~');
      p(10,2,'S'); f(10,5,6,'G'); f(9,10,12,'G'); f(10,15,16,'G');
      p(10,20,'^'); p(10,23,'E');
      f(9,27,28,'#'); p(8,27,'R'); p(8,28,'R');
      p(10,32,'J');
      f(9,35,37,'#'); f(8,35,37,'G');
      f(7,39,41,'#'); f(6,39,41,'G');
      f(5,43,45,'#'); f(4,43,45,'G');
      f(3,47,49,'#'); p(2,48,'T'); p(2,47,'O'); p(2,49,'O');
      f(5,51,52,'#'); p(4,51,'R'); p(4,52,'R');
      f(7,54,55,'#'); f(6,54,55,'G');
      p(10,58,'D');
    })},
  { name:'THE HAUNTED DEPTHS',
    theme:{brick:'#6a3fa0', mortar:'#241040', bg:0x0d0716, back:0x5d4a80, amb:0xa890d6, key:0xe4ccff},
    grid: lvl(64,(f,p)=>{
      f(11,0,63,'#'); f(11,12,13,'^'); f(11,29,34,'^'); f(11,40,42,'^');
      p(10,2,'S'); f(10,24,25,'w');
      f(9,8,10,'#'); f(8,8,10,'G');
      f(9,16,18,'#'); f(8,16,18,'G'); p(10,38,'E');
      f(7,20,23,'#'); f(6,20,23,'G');
      f(5,25,28,'#'); f(4,25,28,'G'); p(4,26,'P');
      f(3,30,33,'#'); p(2,32,'T'); p(2,30,'O'); p(2,33,'O');
      f(5,35,37,'#'); p(4,36,'R');
      f(7,39,41,'#'); f(6,39,41,'G');
      f(9,43,45,'#'); p(8,44,'R');
      f(10,47,48,'G'); p(10,46,'A'); p(10,52,'E'); p(10,57,'E'); p(5,49,'U'); p(6,55,'U');
      f(10,59,60,'G'); p(10,61,'D');
    })}
];

/* ---- levels 4..50 are generated from a fixed seed, so each level is always the same ---- */
function mulberry(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return((t^t>>>14)>>>0)/4294967296; }; }
const ADJ=['EMBER','FROZEN','MOSSY','CRIMSON','HOLLOW','SUNKEN','GLOOMY','RUSTY','SHADOW','CRYSTAL','THUNDER','VELVET'];
const NOUN=['CELLAR','TUNNELS','CAVERNS','VAULTS','DEPTHS','RUINS','CRYPT','MINES','HALLS','PASSAGE'];
const RICH_THEMES=[
  { brick:'#d48c3b', mortar:'#6e3d12', bg:0x221208, back:0x9e6e3a, amb:0xffd8a8, key:0xffe4a3, dust:0xffd27a, sand:true },  /* Desert Dunes */
  { brick:'#c96832', mortar:'#5c240c', bg:0x1b0b08, back:0x8a4730, amb:0xf2b591, key:0xffcc99, dust:0xffa060, sand:true },  /* Sunset Canyon */
  { brick:'#2a9d8f', mortar:'#0f423d', bg:0x081a1c, back:0x367570, amb:0x9ef0e8, key:0xd4fff9, dust:0x7ff5ea, sand:false }, /* Turquoise Oasis */
  { brick:'#e0b050', mortar:'#785316', bg:0x1f1606, back:0x997a38, amb:0xffe6a6, key:0xfff0b8, dust:0xffe08a, sand:true },  /* Golden Pyramid */
  { brick:'#3b8c52', mortar:'#14381f', bg:0x07180c, back:0x3f704c, amb:0x9be8b0, key:0xd2ffe0, dust:0x88f59a, sand:false }, /* Emerald Ruins */
  { brick:'#8e4ec6', mortar:'#321452', bg:0x140822, back:0x66408f, amb:0xd4b0ff, key:0xecd6ff, dust:0xc792ff, sand:false }, /* Royal Amethyst */
  { brick:'#3672c9', mortar:'#122d5c', bg:0x061224, back:0x3d5c94, amb:0xa3c8ff, key:0xd6e8ff, dust:0x7ec8ff, sand:false }, /* Cobalt Depths */
  { brick:'#d44d68', mortar:'#5c1426', bg:0x1e0810, back:0x8a3a4c, amb:0xffb0c2, key:0xffd9e2, dust:0xff8aa6, sand:false }, /* Rose Quartz */
  { brick:'#c95b2a', mortar:'#571d08', bg:0x1c0806, back:0x7d3a24, amb:0xffb891, key:0xffd4b3, dust:0xff8838, sand:true },  /* Volcanic Ember */
  { brick:'#2f8c7a', mortar:'#103b33', bg:0x061a16, back:0x3a6e64, amb:0x9ee8da, key:0xccfff5, dust:0x6ff0d8, sand:false }, /* Jade Temple */
  { brick:'#b87642', mortar:'#522f14', bg:0x1a0f06, back:0x825938, amb:0xf2c9a2, key:0xffe4c4, dust:0xf2c480, sand:true },  /* Sandstone Crypt */
  { brick:'#5c6bc0', mortar:'#222959', bg:0x0a0d22, back:0x4b548f, amb:0xb8c2ff, key:0xe0e6ff, dust:0x96a8ff, sand:false }  /* Obsidian Twilight */
];
function genTheme(n){
  return RICH_THEMES[((n%RICH_THEMES.length)+RICH_THEMES.length)%RICH_THEMES.length];
}
/* A level must be beatable: walk/jump/climb from the Start to the Trophy (a jetpack may be needed) and on to the Door.
   Conservative jump model in tiles: up 2 -> 3 across, up 1 or level -> 4 across, falling further -> a little more.
   Ladders (L) allow vertical climbing; secret walls (H) are passable; crumbling blocks (C) are solid enough to jump off.
   Quicksand (Q) can be crossed briefly, so keep pits short in genLevel(). */
function levelSolvable(g){
  const H=g.length, W=g[0].length, id=(c,r)=>r*W+c;
  const hasSwitch=g.some(row=>row.includes('Y'));
  const solid=(c,r)=>c<0||c>=W||r<0||r>=H||g[r][c]==='#'||g[r][c]==='C'||g[r][c]==='Q'||(g[r][c]==='Z'&&!hasSwitch);
  const isLad=(c,r)=>c>=0&&c<W&&r>=0&&r<H&&g[r][c]==='L';
  const isSpr=(c,r)=>c>=0&&c<W&&r>=0&&r<H&&g[r][c]==='=';
  const ok=(c,r)=>c>=0&&c<W&&r>=1&&r<H-1&&!solid(c,r)&&!solid(c,r-1)&&(solid(c,r+1)||isLad(c,r))&&!'^~w'.includes(g[r][c]);
  const stand=[]; for(let r=1;r<H-1;r++) for(let c=0;c<W;c++) if(ok(c,r)) stand.push([c,r]);
  const maxDx=dy=>dy>=2?3:dy>=0?4:Math.min(7,4-dy);
  const reach=(from,jet)=>{ const seen=new Set([id(...from)]), q=[from];
    while(q.length){ const [c,r]=q.shift();
      const onSpring=isSpr(c,r);
      if(isLad(c,r)){
        const steps=[[c,r-1],[c,r+1],[c-1,r],[c+1,r],[c-1,r-1],[c+1,r-1]];
        for(const [nc,nr] of steps){
          if(nc>=0&&nc<W&&nr>=1&&nr<H-1&&!solid(nc,nr)&&!seen.has(id(nc,nr))&&(isLad(nc,nr)||ok(nc,nr))){
            seen.add(id(nc,nr)); q.push([nc,nr]);
          }
        }
      }
      for(const [c2,r2] of stand){ const dy=r-r2; const upLim=jet?9:(onSpring?6:2);
        if(dy>upLim||seen.has(id(c2,r2))) continue;
        let lim=jet?9:(onSpring?6:maxDx(dy));
        if(!jet&&!onSpring&&r2===r){ for(let cc=Math.min(c,c2)+1;cc<Math.max(c,c2);cc++) if('^~w'.includes(g[r][cc])){ lim--; break; } }
        if(Math.abs(c2-c)>lim) continue; seen.add(id(c2,r2)); q.push([c2,r2]); } }
    return seen; };
  const find=ch=>{ for(let r=0;r<H;r++){ const c=g[r].indexOf(ch); if(c>=0) return [c,r]; } return null; };
  const near=(set,[c,r])=>{ for(let dr=0;dr<=3;dr++) for(let dc=-1;dc<=1;dc++) if(set.has(id(c+dc,r+dr))) return true; return false; };
  const S=find('S'), T=find('T'), D=find('D'); if(!S||!T||!D) return false;
  const fromS=reach(S); let afterT=near(fromS,T)?fromS:null;
  if(!afterT) for(let r=0;r<H&&!afterT;r++) for(let c=0;c<W&&!afterT;c++) if(g[r][c]==='J'&&near(fromS,[c,r]))
    for(let dr=0;dr<=3&&!afterT;dr++) if(ok(c,r+dr)){ const js=reach([c,r+dr],true); if(near(js,T)) afterT=js; }
  return !!afterT && near(afterT,D);
}
/* Each level must be beatable and its monster count must sit in a band that rises smoothly with the level number,
   so neighbouring levels never swing from crowded to empty. */
const CAMPAIGN_LEN=50, BATCH_SIZE=10, ENDLESS_SEED=Math.floor(Math.random()*1e9);
function monsterBand(n){ const t=3+(Math.min(n,80)-4)*0.17; return [Math.floor(t-1), Math.ceil(t+3)]; }
function pickArchetype(n,seed){
  if(n>=15&&n%5===0) return n%10===0?'tower5':'tower4';  /* epic 4F/5F boss towers! */
  const order=['classic','multi','catacomb','tower4','quicksand','skyvault','tower5'];
  if(seed) return order[Math.abs(Math.floor(seed))%order.length];
  return order[(n-4)%order.length];
}
function genLevel(n,seedOverride){            /* n = 4..∞ (1-based) */
  const [lo,hi]=monsterBand(n); let fallback=null;
  const kind=pickArchetype(n,seedOverride?seedOverride:0);
  const run=(k)=>{
    const s=seedOverride?(seedOverride+k*104729):(k);
    if(kind==='multi') return buildMultiFloorLevel(n,s);
    if(kind==='catacomb') return buildCatacombLevel(n,s);
    if(kind==='tower4') return buildTowerLevel(n,4,s);
    if(kind==='tower5') return buildTowerLevel(n,5,s);
    if(kind==='quicksand') return buildQuicksandGauntlet(n,s);
    if(kind==='skyvault') return buildSkyVault(n,s);
    return buildLevel(n,s);
  };
  for(let k=0;k<200;k++){
    const L=run(k); if(!levelSolvable(L.grid)) continue;
    const m=L.grid.join('').replace(/[^EUBKFX]/g,'').length;
    if(m>=lo&&m<=hi) return L; if(!fallback) fallback=L;
  }
  return fallback||run(0);
}
/* 4-Floor (H=19) & 5-Floor (H=23) vertical Dangerous Dave towers with smooth vertical scrolling,
   alternating ladder shafts, mid-level checkpoints (I), spring pads (=), and lever/gate puzzles (Y/Z)! */
function buildTowerLevel(n,floors,attempt){
  floors=floors===5?5:4;
  const R=mulberry(n*26113+floors*97+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1));
  const FH=5, H=floors*FH+2;                         /* 4F -> H=22, 5F -> H=27 (4 full tiles headroom per floor!) */
  const isBoss=(n>=15&&n%5===0);
  const W=Math.min(76, 46 + (floors-4)*8 + (isBoss?8:0));
  const g=[]; for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<W) g[r][c]=ch; };
  /* Standing rows from bottom (floor 0) to top (floor floors-1) */
  const standRows=[];
  for(let f=0;f<floors;f++) standRows.push(H-2-f*FH);
  for(let c=0;c<W;c++){
    set(H-1,c,'#');                                  /* bottom cave floor */
    for(let f=1;f<floors;f++) set(standRows[f]+1,c,'#');
  }
  /* Alternating vertical ladder shafts connecting adjacent floors */
  const ladderCols=[];
  for(let f=0;f<floors-1;f++){
    const leftSide=(f%2===0);
    const sc=leftSide?ri(W-13,W-7):ri(6,12);
    ladderCols.push(sc);
    const rBot=standRows[f], rTop=standRows[f+1];
    set(rTop+1,sc,'.'); set(rTop+1,sc+1,'.');        /* open floor slab */
    for(let r=rTop;r<=rBot;r++) set(r,sc,'L');
    /* Add a fast spring pad shortcut on the opposite side of the lower floor with an OPEN shaft above it! */
    const spCol=leftSide?ri(12,18):ri(W-18,W-12);
    if(Math.abs(spCol-sc)>4 && g[rBot][spCol]==='.' && g[rBot+1][spCol]==='#'){
      set(rBot,spCol,'=');
      set(rTop+1,spCol,'.'); set(rTop+1,spCol+1,'.'); /* open shaft above spring so it launches you to the next floor! */
    }
  }
  const nearLad=(r,c)=>ladderCols.some(sc=>Math.abs(c-sc)<=2);
  /* Start & Revolver on Floor 1 (bottom) */
  set(standRows[0],3,'S');
  set(standRows[0],5,'P');
  /* Mid-level checkpoint brazier on Floor 2/3! */
  const cpFloor=Math.floor(floors/2);
  const cpCol=Math.floor(W*0.5);
  set(standRows[cpFloor],nearLad(standRows[cpFloor],cpCol)?cpCol+3:cpCol,'I');
  /* Trophy on upper-mid or top floor; Exit Door on top floor */
  const tFloor=floors-1;
  const tCol=Math.floor(W*0.42);
  set(standRows[tFloor],nearLad(standRows[tFloor],tCol)?tCol+3:tCol,'T');
  const dCol=(floors%2===0)?5:W-6;
  set(standRows[floors-1],dCol,'D');
  /* Lever switch (Y) + Locked Gate (Z) guarding Exit Door on select floors */
  const swFloor=Math.max(1,floors-2);
  const swCol=Math.floor(W*0.58);
  const gCol=dCol<W/2?dCol+3:dCol-3;
  if(Math.abs(gCol-tCol)>2 && g[standRows[floors-1]][gCol]==='.'){
    set(standRows[swFloor],nearLad(standRows[swFloor],swCol)?swCol+3:swCol,'Y');
    set(standRows[floors-1],gCol,'Z');
    set(standRows[floors-1]-1,gCol,'Z');
    set(standRows[floors-1]-2,gCol,'#');
  }
  /* Gems, hazards & quicksand across every floor */
  for(let f=0;f<floors;f++){
    const r=standRows[f];
    for(let c=8;c<W-8;c+=7){
      if(nearLad(r,c)||g[r][c]!=='.'||g[r+1][c]!=='#') continue;
      if(R()<0.42) set(r,c,R()<0.35?'R':'G');
    }
    if(f<floors-1){
      const hc=ri(15,W-16);
      if(!nearLad(r,hc)&&!nearLad(r,hc+1)&&g[r][hc]==='.'&&g[r+1][hc]==='#'){
        const useQ=R()<0.4;
        set(r+1,hc,useQ?'Q':(f%2?'~':'^'));
        if(R()<0.5&&g[r+1][hc+1]==='#'&&!nearLad(r,hc+1)) set(r+1,hc+1,g[r+1][hc]);
      }
    }
    if(f>=1&&f<floors-1){
      const cc=ri(16,W-18);
      if(!nearLad(r,cc)&&g[r+1][cc]==='#') set(r+1,cc,'C');
    }
  }
  /* Ammo on multiple floors */
  for(let f=0;f<floors;f+=2){
    const r=standRows[f];
    for(let c=10;c<W-10;c++) if(!nearLad(r,c)&&g[r][c]==='.'&&g[r+1][c]==='#'){ set(r,c,'A'); break; }
  }
  /* Monsters distributed up the tower */
  const [lo,hi]=monsterBand(n); const want=Math.min(hi,Math.max(lo,floors+1));
  let placed=0, tries=0;
  while(placed<want&&tries<90){
    tries++;
    const f=ri(0,floors-1), r=standRows[f], c=ri(9,W-10);
    if(nearLad(r,c)||g[r][c]!=='.'||g[r+1][c]!=='#') continue;
    if(f===0&&c<12) continue;
    if(f>=2&&n>=8&&R()<0.3&&g[r-1][c]==='.') set(r-1,c,'B');
    else if(f>=1&&n>=12&&R()<0.28) set(r,c,'K');
    else if(f>=1&&n>=10&&R()<0.25) set(r-1,c,'F');
    else set(r,c,'E');
    placed++;
  }
  if(n%5===1) set(standRows[1],W-10,'+');
  if(isBoss){
    const br=standRows[floors-1], bc=Math.floor(W*0.65);
    set(br+1,bc,'#'); set(br+1,bc-1,'#'); set(br+1,bc+1,'#');
    set(br,bc,'X');
  }
  /* Ensure Start, Trophy, Door, Checkpoint, Switch are unobstructed */
  for(let r=0;r<H;r++) for(let c=0;c<W;c++){
    if('STDIY'.includes(g[r][c])){
      if(r+1<H&&g[r+1][c]!=='#') set(r+1,c,'#');
      if(r>0&&'^~wEUBKFXH'.includes(g[r-1][c])) set(r-1,c,'.');
    }
  }
  return { name:(isBoss?'[BOSS] ':'')+ADJ[n%12]+' TOWER ('+floors+'F)', theme:genTheme(n+floors), speed:1+Math.min(n,80)*0.012, ufoFire:n>=6, isBoss, multi:true, tower:true, floors, grid:g.map(r=>r.join('')) };
}
function ensureLevel(idx){
  if(idx<0) idx=0;
  if(!LEVELS[idx]){
    const n=idx+1;
    LEVELS[idx]=genLevel(n, ENDLESS_SEED+n*7919);
    LEVELS[idx].endless=true;
    LEVELS[idx].name=(LEVELS[idx].isBoss?'[BOSS] ':'')+'\u221e '+ADJ[(n+Math.floor(ENDLESS_SEED/7))%ADJ.length]+' '+NOUN[(n*3+Math.floor(ENDLESS_SEED/13))%NOUN.length];
  }
  return LEVELS[idx];
}
/* Archetype 3: 3-Tier Catacomb / Tower (Ground row 10, Mid row 6, Upper row 2 -> 3 distinct stories!) */
function buildCatacombLevel(n,attempt){
  const R=mulberry(n*17389+41+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1));
  const H=12, tier=n<=15?1:n<=30?2:3, W=Math.min(104,54+tier*12);
  const g=[]; for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<W) g[r][c]=ch; };
  for(let c=0;c<W;c++){ set(11,c,'#'); if(c>2&&c<W-3){ set(7,c,'#'); set(3,c,'#'); } }
  /* Alternating vertical ladder shafts: left-side & right-side climb between 1F <-> 2F <-> 3F */
  const s1=8+ri(0,5), s2=Math.floor(W*0.48)+ri(-2,2), s3=W-10-ri(0,4);
  for(const sc of [s1,s3]){ set(7,sc,'.'); set(7,sc+1,'.'); for(let r=6;r<=10;r++) set(r,sc,'L'); }
  for(const sc of [s2,Math.max(12,s3-12)]){ set(3,sc,'.'); set(3,sc+1,'.'); for(let r=2;r<=6;r++) set(r,sc,'L'); }
  const near=c=>[s1,s2,s3,Math.max(12,s3-12)].some(sc=>Math.abs(c-sc)<=2);
  /* Hazards on each tier */
  for(let c=12;c<W-12;c+=9){
    if(near(c)) continue;
    if(R()<0.5){ set(11,c,R()<0.5?'Q':'^'); if(!near(c+1)) set(11,c+1,g[11][c]); }
    else { set(7,c,'C'); if(!near(c+1)) set(7,c+1,'C'); }
  }
  /* Gems on all 3 tiers */
  for(let c=6;c<W-6;c+=6){ if(near(c)) continue; const r=[10,6,2][ri(0,2)]; if(g[r][c]==='.'&&g[r+1][c]==='#') set(r,c,R()<0.35?'R':'G'); }
  /* Framed secret alcove on Ground Floor */
  const hc=Math.min(W-10,Math.max(14,Math.floor(W*0.32)));
  if(!near(hc)&&!near(hc+1)){
    set(11,hc,'#'); set(11,hc+1,'#'); set(10,hc,'H'); set(9,hc,'H'); set(8,hc,'#');
    set(10,hc+1,n%9===0?'V':'O'); set(9,hc+1,'R'); set(8,hc+1,'#');
  }
  set(10,3,'S'); set(10,5,'P');
  set(2,Math.floor(W*0.5)+5,'T');
  set(6,W-5,'D');
  /* Monsters on all 3 floors */
  const [lo,hi]=monsterBand(n); const want=Math.min(hi,Math.max(lo,3+tier)); let p=0, tr=0;
  while(p<want&&tr<60){ tr++; const r=[10,6,2][ri(0,2)], c=ri(10,W-9);
    if(near(c)||g[r][c]!=='.'||g[r+1][c]!=='#') continue;
    set(r,c,(r===2&&n>=8)?'B':(r===6&&n>=12?'K':'E')); p++; }
  set(10,s1-2,'A'); set(6,s2+2,'A');
  if(n>=6&&n%4===0) set(2,W-12,'+');
  for(let r=0;r<H;r++) for(let c=0;c<W;c++) if('STD'.includes(g[r][c])){ set(r+1,c,'#'); if(r>0&&'^~wEUBKFXH'.includes(g[r-1][c])) set(r-1,c,'.'); }
  return { name:'THE '+ADJ[n%12]+' CATACOMB (3F)', theme:genTheme(n+2), speed:1+Math.min(n,80)*0.012, ufoFire:n>=6, multi:true, grid:g.map(r=>r.join('')) };
}
/* Archetype 4: Quicksand Canyon Gauntlet (desert theme, wide dunes, quicksand pits, oasis ledges, moving platforms) */
function buildQuicksandGauntlet(n,attempt){
  const R=mulberry(n*19423+53+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1));
  const H=12, tier=n<=15?1:n<=30?2:3, W=Math.min(110,64+tier*10);
  const g=[]; for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<W) g[r][c]=ch; };
  for(let c=0;c<W;c++) set(11,c,'#');
  set(10,2,'S'); set(10,4,'P');
  let x=7;
  while(x<W-12){
    const len=ri(2,3);
    for(let i=0;i<len;i++){ set(11,x+i,'Q'); set(10,x+i,'G'); } /* quicksand pit! */
    x+=len;
    const plat=ri(3,5);
    const raise=R()<0.55?ri(1,2):0;
    for(let i=0;i<plat;i++){
      for(let r=10-raise+1;r<H;r++) set(r,x+i,'#');
      if(i===1) set(10-raise,x+i,R()<0.4?'R':'G');
      if(raise>=1&&i===plat-1&&n>=10) set(5,x+i,'M');
    }
    if(R()<0.55){ set(10-raise,x+Math.floor(plat/2),'E'); }
    if(n>=8&&R()<0.35){ set(3,x+1,'B'); }
    if(R()<0.3){ set(10-raise-3,x+1,'O'); set(7-raise,x+1,'#'); set(7-raise,x+2,'#'); }
    x+=plat;
  }
  const tCol=Math.floor(W*0.62);
  set(7,tCol,'#'); set(7,tCol+1,'#'); set(7,tCol+2,'#'); set(6,tCol+1,'T');
  set(8,tCol-1,'#'); set(9,tCol-2,'#');
  set(10,W-4,'D');
  /* Oasis ladder bonus cache */
  const lc=Math.floor(W*0.3);
  if(g[10][lc]==='.'&&g[11][lc]==='#'){ for(let r=6;r<=10;r++) set(r,lc,'L'); set(5,lc,'O'); }
  set(10,Math.floor(W*0.35),'A');
  if(n>=12) set(10,Math.floor(W*0.75),'A');
  if(n%3===0) set(10,12,'J');
  for(let r=0;r<H;r++) for(let c=0;c<W;c++) if('STD'.includes(g[r][c])){ set(r+1,c,'#'); if(r>0&&'^~wEUBKFXH'.includes(g[r-1][c])) set(r-1,c,'.'); }
  const sandThemes=[0,1,3,8,10];
  const theme=RICH_THEMES[sandThemes[n%sandThemes.length]];
  return { name:ADJ[n%12]+' QUICKSAND CANYON', theme, speed:1+Math.min(n,80)*0.012, ufoFire:n>=6, grid:g.map(r=>r.join('')) };
}
/* Archetype 5: Sky Bridges & Crumbling Vault (elevated C bridges & M platforms over lava/water!) */
function buildSkyVault(n,attempt){
  const R=mulberry(n*22783+71+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1));
  const H=12, tier=n<=15?1:n<=30?2:3, W=Math.min(108,60+tier*10);
  const pit=n%2?'^':'~';
  const g=[]; for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<W) g[r][c]=ch; };
  for(let c=0;c<W;c++) set(11,c,c<7||c>W-8?'#':pit);
  set(10,2,'S'); set(10,4,'P');
  /* Entry ladder up to sky bridges */
  for(let r=6;r<=10;r++) set(r,6,'L');
  let x=8, row=7;
  while(x<W-12){
    const w=ri(3,5);
    const useC=R()<0.65;
    for(let i=0;i<w;i++){ set(row,x+i,useC?'C':'#'); if(i%2===1) set(row-1,x+i,R()<0.4?'R':'G'); }
    if(R()<0.35 && n>=10) set(Math.max(1,row-4),x+1,'F');
    else if(R()<0.35) set(Math.max(1,row-4),x+1,'U');
    if(R()<0.35 && x>14) set(row+2,x+1,'M');
    const gap=ri(1,2);
    x+=w+gap;
    row=Math.max(4,Math.min(8,row+ri(-1,1)));
  }
  const tCol=Math.floor(W*0.58);
  set(4,tCol,'#'); set(4,tCol+1,'#'); set(4,tCol+2,'#'); set(3,tCol+1,'T');
  for(let r=4;r<=8;r++) set(r,tCol-1,'L');
  /* Safe exit bridge */
  for(let c=W-10;c<W;c++) set(11,c,'#');
  for(let r=7;r<=10;r++) set(r,W-9,'L');
  set(10,W-4,'D');
  set(10,5,'A'); set(10,W-7,'A');
  if(n>=8&&n%2===0) set(10,3,'J');
  for(let r=0;r<H;r++) for(let c=0;c<W;c++) if('STD'.includes(g[r][c])){ set(r+1,c,'#'); if(r>0&&'^~wEUBKFXH'.includes(g[r-1][c])) set(r-1,c,'.'); }
  return { name:ADJ[n%12]+' SKY BRIDGES', theme:genTheme(n+5), speed:1+Math.min(n,80)*0.012, ufoFire:n>=6, grid:g.map(r=>r.join('')) };
}
/* Multi-floor Dangerous Dave style cavern: stacked Ground Floor (row 10) + Upper Floor (row 5)
   connected by climbable ladder/vine shafts (L) through the divider slab (row 6). */
function buildMultiFloorLevel(n,attempt){
  const R=mulberry(n*11317+29+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1));
  const H=12, tier=n<=10?1:n<=20?2:n<=35?3:4;
  const isBoss=(n>=15 && n%5===0);
  const pit=n%2?'^':'~';
  const W=Math.min(112, 62 + tier*10 + (isBoss?10:0));
  const g=[]; for(let r=0;r<H;r++) g.push(Array(W).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<W) g[r][c]=ch; };
  /* Solid outer floor (row 11) and 2nd-story divider floor (row 6) */
  for(let c=0;c<W;c++){ set(11,c,'#'); set(6,c,'#'); }
  /* Solid side boundaries? (world boundary is already solid) */
  /* Carve vertical ladder shafts connecting Ground (row 10) <-> Upper (row 5) */
  const shaftCount=2+(tier>=2?1:0)+(W>=86?1:0);
  const shafts=[];
  const seg=Math.floor((W-16)/shaftCount);
  for(let i=0;i<shaftCount;i++){
    const sc=10+i*seg+ri(0,Math.max(1,seg-6));
    shafts.push(sc);
    /* Open divider slab around ladder shaft (2 tiles wide so climbing & jumping off are roomy) */
    set(6,sc,'.'); set(6,sc+1,'.');
    for(let r=6;r<=10;r++) set(r,sc,'L');
    set(5,sc,'L'); /* slight top rung so stepping onto floor 2 feels effortless */
  }
  const nearShaft=c=>shafts.some(sc=>Math.abs(c-sc)<=2);
  /* Upper floor hazards & platforms (standing row 5, ceiling open rows 0..4 = 5 tiles headroom!) */
  const upperRooms=Math.max(2,shafts.length);
  for(let c=4;c<W-6;c++){
    if(nearShaft(c)) continue;
    if(c%6===2 && R()<0.45){ set(5,c,'G'); set(4,c,R()<0.35?'R':'G'); }
  }
  /* Small upper crumbling bridges or fire/water hazards on row 6 between shafts */
  for(let i=0;i<W-12;i+=11){
    const hc=i+7;
    if(nearShaft(hc)||nearShaft(hc+1)||hc<8||hc>W-12) continue;
    if(R()<0.55){
      /* ground floor hazard strip: fire/water pit or sinking quicksand! */
      const useSand=n>=4 && R()<0.45;
      if(useSand){
        set(11,hc,'Q'); if(!nearShaft(hc+1)) set(11,hc+1,'Q');
        set(10,hc,'G');
      } else {
        set(11,hc,pit); if(R()<0.5&&!nearShaft(hc+1)) set(11,hc+1,pit);
        set(9,hc,'G');
      }
    } else if(n>=10){
      /* crumbling floor section on 2nd story */
      set(6,hc,'C'); if(!nearShaft(hc+1)) set(6,hc+1,'C');
      set(5,hc,'R');
    } else {
      set(10,hc,R()<0.5?'^':'w'); set(8,hc,'G');
    }
  }
  /* Choose multi-floor objective flow (3 distinct classic styles!) */
  const mode=n%3;
  const sCol=3, dCol=W-4;
  if(mode===0){
    /* Start Ground -> climb to Upper Floor -> grab Trophy -> Upper Exit Door */
    set(10,sCol,'S'); set(10,sCol+2,'P');
    const tCol=shafts[shafts.length-1]+3;
    set(5,Math.min(W-8,Math.max(shafts[0]+3,tCol-6)),'T');
    set(5,dCol,'D');
    /* Bonus secret wall room on Ground Floor directly under the divider slab (framed!) */
    const hc=Math.min(W-8,Math.max(10,shafts[0]+4));
    if(!nearShaft(hc)&&!nearShaft(hc+1)){
      set(11,hc,'#'); set(11,hc+1,'#');
      for(let r=7;r<=10;r++){ if(r>=9) set(r,hc,'H'); else set(r,hc,'#'); }
      set(10,hc+1,[6,12,21,30,39,45].includes(n)?'V':'O'); set(9,hc+1,'R');
      set(8,hc+1,'#'); set(7,hc+1,'#');
    }
  } else if(mode===1){
    /* Start Ground -> climb to Upper Floor for Trophy -> descend to Ground Exit Door */
    set(10,sCol,'S'); set(10,sCol+2,'P');
    const tCol=Math.floor(W*0.52);
    set(5,nearShaft(tCol)?tCol+3:tCol,'T');
    set(10,dCol,'D');
    if(n>=9 && shafts.length>=2){
      /* framed secret alcove on Ground Floor with bonus ring/ruby */
      const hc=Math.max(12,shafts[0]+4);
      if(!nearShaft(hc)&&!nearShaft(hc+1)&&hc<dCol-6){
        set(11,hc,'#'); set(11,hc+1,'#');
        set(10,hc,'H'); set(9,hc,'H'); set(8,hc,'#'); set(7,hc,'#');
        set(10,hc+1,[6,12,21,30,39,45].includes(n)?'V':'O'); set(9,hc+1,'R');
        set(8,hc+1,'#'); set(7,hc+1,'#');
      }
    }
  } else {
    /* Start Upper Floor -> descend to Ground Floor for Trophy -> Upper or Ground Exit Door */
    set(5,sCol,'S'); set(5,sCol+2,'P');
    const tCol=Math.floor(W*0.56);
    set(10,nearShaft(tCol)?tCol+3:tCol,'T');
    set(5,dCol,'D');
  }
  /* Optional Ground-floor step-up ledges & gems */
  for(let c=6;c<W-8;c+=9){
    if(nearShaft(c)) continue;
    if(g[10][c]==='.'&&g[11][c]==='#'){ set(10,c,'G'); if(g[10][c+1]==='.'&&g[11][c+1]==='#') set(10,c+1,'G'); }
  }
  /* Monsters distributed across BOTH floors! */
  const [lo,hi]=monsterBand(n);
  const targetM=Math.min(hi,Math.max(lo,3+tier+ri(0,1)));
  let placed=0, tries=0;
  while(placed<targetM && tries<80){
    tries++;
    const upper=R()<0.5;
    const r=upper?5:10;
    const c=ri(9,W-10);
    if(nearShaft(c)||g[r][c]!=='.'||g[r+1][c]!=='#'||g[r-1][c]==='#') continue;
    if(upper && n>=8 && R()<0.35 && g[2][c]==='.' && g[3][c]==='.'){ set(2,c,'B'); placed++; }
    else if(upper && R()<0.45 && g[1][c]==='.' && g[2][c]==='.'){ set(1,c,'U'); placed++; }
    else if(upper && n>=10 && R()<0.3 && g[2][c]==='.'){ set(2,c,'F'); placed++; }
    else if(!upper && n>=12 && R()<0.35){ set(10,c,'K'); placed++; }
    else { set(r,c,'E'); placed++; }
  }
  /* Ammo boxes on both floors so player never runs dry */
  let a1=false, a2=false;
  for(let c=8;c<W-10&&!a1;c++) if(!nearShaft(c)&&g[10][c]==='.'&&g[11][c]==='#'){ set(10,c,'A'); a1=true; }
  for(let c=Math.floor(W*0.4);c<W-10&&!a2;c++) if(!nearShaft(c)&&g[5][c]==='.'&&g[6][c]==='#'){ set(5,c,'A'); a2=true; }
  /* Occasional 1-UP pickup on the upper floor */
  if(n>=5 && n%4===0){
    for(let c=W-9;c>10;c--) if(!nearShaft(c)&&g[5][c]==='.'&&g[6][c]==='#'){ set(5,c,'+'); break; }
  }
  /* Optional jetpack in tougher multi-floor levels */
  if(n%6===0){
    for(let c=10;c<W-14;c++) if(!nearShaft(c)&&g[10][c]==='.'&&g[11][c]==='#'){ set(10,c,'J'); break; }
  }
  /* Optional high moving platform on the upper deck for bonus gems */
  if(n>=12){
    const mc=Math.floor(W*0.36);
    if(!nearShaft(mc)&&g[3][mc]==='.'&&g[3][mc-1]==='.'&&g[3][mc+1]==='.'&&g[2][mc]==='.'){
      set(3,mc,'M'); set(2,mc,'O');
    }
  }
  /* Cavern Warden Boss on milestone levels */
  if(isBoss){
    const br=mode===1?10:5, bc=W-9;
    set(br+1,bc,'#'); set(br+1,bc-1,'#'); set(br+1,bc+1,'#');
    set(br,bc,'X');
  }
  /* Keep Start, Trophy, Door completely clear above & underneath */
  for(let r=0;r<H;r++) for(let c=0;c<W;c++){
    const ch=g[r][c];
    if(ch==='S'||ch==='T'||ch==='D'){
      if(r+1<H&&g[r+1][c]!=='#') set(r+1,c,'#');
      if(r>0&&'^~wEUBKFXH'.includes(g[r-1][c])) set(r-1,c,'.');
    }
  }
  return { name:(isBoss?'[BOSS] ':'')+ADJ[n%12]+' '+NOUN[(n*3)%10]+' (2F)', theme:genTheme(n), speed:1+(n-4)*0.012, ufoFire:n>=6, isBoss, multi:true, grid:g.map(r=>r.join('')) };
}
/* Biomes: each level mixes its own set of sections, so levels play differently and not only look different. */
const BIOMES=[
  ['flat','up','down','pit','pit','stones','enemy','hazstrip','ufo'],          /* hills */
  ['stones','stones','pit','hazstrip','hazstrip','bridge','enemy','up','down'], /* lava fields */
  ['tunnel','tunnel','ufo','enemy','up','down','pit','pillars','hazstrip'],     /* hollows */
  ['pillars','pillars','up','down','bridge','pit','ufo','stones']               /* drop-offs */
];
function buildLevel(n,attempt){
  const R=mulberry(n*7919+13+attempt*104729), ri=(a,b)=>a+Math.floor(R()*(b-a+1)), pick=a=>a[ri(0,a.length-1)];
  const H=12, MAXW=360;
  const g=[]; for(let r=0;r<H;r++) g.push(Array(MAXW).fill('.'));
  const set=(r,c,ch)=>{ if(r>=0&&r<H&&c>=0&&c<MAXW) g[r][c]=ch; };
  const ground=(c,top)=>{ for(let r=top+1;r<H;r++) set(r,c,'#'); };   /* solid column under standing row `top` */
  const pitAt=c=>set(11,c,pit);
  const tier=n<=10?1:n<=20?2:n<=35?3:4;           /* 4-10 tough, 11-20 harder, 21-35 hard, 36-50 expert */
  const pit=n%2?'^':'~';
  const biome=BIOMES[(n+1)%4];
  const segCount=8+Math.floor(tier*1.5)+ri(0,2);
  /* the trophy section */
  const tk = n<=5 ? 'tower' : (n>=9 && n%3===0) ? 'vault' : (n%3===1 ? 'island' : 'tower');
  const plan=[]; for(let i=0;i<segCount;i++) plan.push(pick(biome));
  plan[ri(Math.floor(segCount*0.55),segCount-1)]='tower';
  if(n>=20){ const ti=plan.indexOf('tower'); let j=ri(2,segCount-1); if(j===ti) j=(j+1)%segCount; if(j<2) j=2; if(j!==ti) plan[j]='tower2'; }
  for(let i=0;i<segCount;i++) if(plan[i]==='ufo'&&['stones','hazstrip'].some(k=>plan[i-1]===k||plan[i+1]===k)) plan[i]='enemy';
  const hostile=k=>k==='enemy'||k==='ufo'||k==='bridge';
  for(let i=0;i<2;i++) if(hostile(plan[i])) plan[i]=i?'pit':'flat';             /* a calm first two sections */
  if(!plan.some(hostile)){ let j=ri(2,segCount-1); while(plan[j]==='tower'||plan[j]==='tower2'){ j++; if(j>=segCount) j=2; } plan[j]='enemy'; }
  const firstMon=plan.findIndex(hostile);
  const gi=ri(1,Math.max(1,firstMon-1));                      /* the revolver lies before the first monster */
  const jet=tk!=='vault' && (n%5===0 || R()<0.3);             /* at most ONE jetpack per level */
  let ji=-1; if(jet){ ji=ri(1,segCount-1); if(ji===gi) ji=gi+1<segCount?gi+1:1; }
  /* seven openers, all on the ground row */
  const raise=(c,h)=>{ for(let k=0;k<h;k++) set(10-k,c,'#'); };
  const op=(n-4)%7; let x;
  if(op===0){ set(10,2,'S'); set(10,4,'G'); set(10,5,'G'); x=7; }
  else if(op===1){ for(let c=0;c<=5;c++) raise(c,2); set(8,2,'S'); set(8,3,'G'); set(8,4,'G'); set(8,5,'G'); x=8; }
  else if(op===2){ [3,3,2,2,1,1].forEach((h,c)=>raise(c,h)); set(7,1,'S'); set(8,2,'G'); set(8,3,'G'); set(9,4,'G'); set(9,5,'G'); x=8; }
  else if(op===3){ const tl=ri(8,11); for(let c=0;c<=tl;c++){ set(5,c,'#'); set(6,c,'#'); } set(10,2,'S'); set(10,4,'G'); set(10,5,'G'); set(10,tl-1,'G'); x=tl+3; }
  else if(op===4){ set(10,2,'S'); set(10,3,'G'); set(10,4,'G'); [6,7].forEach(c=>{ pitAt(c); set(9,c,'G'); }); x=9; }
  else if(op===5){ [1,2,3,3,3,2,1].forEach((h,i)=>raise(5+i,h)); set(10,2,'S'); set(10,3,'G'); set(10,4,'G'); set(7,7,'G'); set(7,8,'G'); set(7,9,'G'); x=13; }
  else { for(let c=0;c<=7;c++) set(6,c,'#'); set(10,2,'S'); set(10,4,'G'); set(10,5,'G'); x=10; }
  let fl=10;                                     /* the row the hero stands on; 10 = cave floor, 6 = highest */
  const monSegs=[];
  for(let si=0;si<plan.length;si++){
    let kind=plan[si];
    if((kind==='tower'||kind==='tower2')&&fl!==10){ ground(x,fl); ground(x+1,fl); x+=2; fl=10; }   /* drop back to the floor */
    if(kind==='up'&&fl<=7) kind='down';
    if(kind==='down'&&fl>=10) kind='up';
    if((kind==='tunnel')&&fl<6) kind='flat';
    const sx=x, sfl=fl;
    const lead=()=>{ ground(x,fl); ground(x+1,fl); x+=2; };   /* every section starts with 2 safe tiles */
    if(kind!=='tower'&&kind!=='tower2') lead();
    if(kind==='flat'){ const l=ri(3,5); for(let i=0;i<l;i++){ ground(x+i,fl); if(i%2) set(fl,x+i,'G'); } x+=l; }
    else if(kind==='up'){ const dh=Math.min(fl-6,ri(1,2)); fl-=dh; for(let i=0;i<3;i++) ground(x+i,fl); set(fl,x+1,'R'); x+=3; }
    else if(kind==='down'){ const dh=Math.min(10-fl,ri(1,3)); fl+=dh; for(let i=0;i<3;i++) ground(x+i,fl); set(fl,x+2,'G'); x+=3; }
    else if(kind==='pit'){
      const rise=fl>7&&R()<0.3?1:0, w=rise?2:ri(2,tier>=2?3:2+(R()<0.5?1:0));
      const useQ=fl===10 && R()<0.38;
      for(let i=0;i<w;i++){ set(11,x+i,useQ?'Q':pit); set(fl-(useQ?1:2),x+i,'G'); } x+=w; fl-=rise; }
    else if(kind==='stones'){
      const k=ri(2,2+tier); let h=fl;
      for(let j=0;j<k;j++){ const gw=(tier>=2&&R()<0.6)||R()<0.35?2:1; for(let i=0;i<gw;i++) pitAt(x+i); x+=gw;
        h=Math.max(6,Math.min(10,h+pick([0,0,-1,1]))); ground(x,h); set(h,x,'G'); x++; }
      const gw=ri(1,2); for(let i=0;i<gw;i++) pitAt(x+i); x+=gw; fl=h; }
    else if(kind==='hazstrip'){
      const hc=R()<0.5?'^':'w', w1=ri(1,2);
      for(let i=0;i<w1;i++){ ground(x+i,fl); set(fl,x+i,hc); set(fl-3,x+i,'G'); } x+=w1;
      if(tier>=2&&R()<0.6){ ground(x,fl); x++; const w2=ri(1,2); for(let i=0;i<w2;i++){ ground(x+i,fl); set(fl,x+i,hc); } x+=w2; } }
    else if(kind==='bridge'){
      for(let i=0;i<2;i++) pitAt(x+i); x+=2;
      const bw=ri(5,7); for(let i=0;i<bw;i++){ set(fl+1,x+i,'#'); pitAt(x+i); }
      if(tier>=2||R()<0.5){ set(fl,x+Math.floor(bw/2),'E'); monSegs.push([sx,sfl]); } else set(fl,x+Math.floor(bw/2),'R');
      x+=bw; for(let i=0;i<2;i++) pitAt(x+i); x+=2; }
    else if(kind==='enemy'){
      const l=ri(9,12), cnt=1+(tier>=2||n>=4?1:0)+(tier>=4?1:0); monSegs.push([sx,sfl]);
      for(let i=0;i<l;i++) ground(x+i,fl);
      for(let j=0;j<cnt;j++) set(fl,x+3+j*3,'E');
      set(fl-2,x+2,'G'); set(fl-2,x+l-2,'G'); x+=l; }
    else if(kind==='ufo'){
      const l=10; monSegs.push([sx,sfl]); for(let i=0;i<l;i++) ground(x+i,fl);
      set(Math.max(1,fl-5),x+4,'U'); if(tier>=3) set(Math.max(1,fl-5),x+8,'U');
      if(tier>=2){ set(fl,x+6,R()<0.5?'^':'w'); }
      set(fl,x+2,'G'); set(fl,x+3,'G'); x+=l; }
    else if(kind==='tunnel'){
      const l=ri(6,9); for(let i=0;i<l;i++){ ground(x+i,fl); set(fl-2,x+i,'#'); if(fl-3>=0) set(fl-3,x+i,'#'); if(i%2) set(fl,x+i,'G'); } x+=l; }
    else if(kind==='pillars'){
      const k=ri(2,3+Math.floor(tier/2)); let h=fl;
      for(let j=0;j<k;j++){ const gw=R()<0.5?1:2; for(let i=0;i<gw;i++) pitAt(x+i); x+=gw;
        h=Math.max(6,Math.min(10,h+pick([-2,-1,1,2]))); ground(x,h); ground(x+1,h); set(h,x+1,j%2?'R':'G'); x+=2; }
      const gw=ri(1,2); for(let i=0;i<gw;i++) pitAt(x+i); x+=gw; fl=h; }
    else if(kind==='tower' && tk==='island'){
      const k=tier===1?3:tier<=3?4:5, s0=x+3; const rowsA=[9];
      for(let j=1;j<k;j++){ const r=rowsA[j-1], opts=[r-2,r,r+2].filter(v=>v>=5&&v<=9); rowsA.push(pick(opts)); }
      for(let j=0;j<k;j++){ set(rowsA[j],s0+4*j,'#'); set(rowsA[j],s0+4*j+1,'#'); if(j<k-1) set(rowsA[j]-1,s0+4*j,j%2?'G':'R'); }
      const L0=s0+4*(k-1); for(let c=x+2;c<=L0+2;c++) pitAt(c);
      for(let c=x;c<x+2;c++) ground(c,10); ground(L0+3,10); ground(L0+4,10); ground(L0+5,10);
      set(rowsA[k-1]-1,L0,'T'); x=L0+6; }
    else if(kind==='tower' && tk==='vault'){
      /* a high platform only the jetpack reaches; the level's single jetpack waits just before it */
      const v=x+4; for(let i=0;i<14;i++) ground(x+i,10);
      for(let i=0;i<5;i++) set(3,v+i,'#');
      set(2,v+2,'T'); set(2,v,'R'); set(2,v+4,'R'); set(10,x+1,'J');
      if(n>=35) set(0,v+2,'U');
      x+=14; }
    else { /* staircase of ledges: the trophy on top, or a decoy ring on the second one */
      const k=tier>=2?4:3, rows=[9,7,5,3], st=x+2; for(let i=0;i<4*k+4;i++) ground(x+i,10);
      for(let j=0;j<k;j++) for(let i=0;i<3;i++){ set(rows[j],st+4*j+i,'#'); if(!(kind==='tower'&&j===k-1&&i===1)) set(rows[j]-1,st+4*j+i,j%2?'G':'R'); }
      set(rows[k-1]-1,st+4*(k-1)+1,kind==='tower'?'T':'O'); x+=4*k+4; }
    if(si===gi && g[sfl][sx]==='.') set(sfl,sx,'P');
    if(si===ji){ const jc=g[sfl][sx+1]==='.'?sx+1:(g[sfl][sx]==='.'?sx:-1); if(jc>=0) set(sfl,jc,'J'); }
    /* newer monsters, only after the revolver: bats (dive), totems (fireballs), wisps (slowing frost) */
    if(si>gi&&kind!=='tower'&&kind!=='tower2'){
      const topAt=c=>{ for(let r=0;r<H;r++) if(g[r][c]!=='.'&&!'GROPAJ'.includes(g[r][c])) return r; return H; };
      const airAbove=(c,r0,r1)=>{ for(let r=r0;r<=r1;r++) if(g[r][c]!=='.') return false; return true; };
      const mid=sx+2+Math.floor((x-sx-2)/2);
      if(n>=8&&['flat','enemy','up','down','ufo'].includes(kind)&&R()<0.3+0.06*tier){
        const c=mid+ri(-1,1), t=topAt(c), r=t-5; if(r>=1&&airAbove(c,r-1,t-1)){ set(r,c,'B'); monSegs.push([sx,sfl]); } }
      if(n>=12&&['flat','enemy','down'].includes(kind)&&R()<0.4+0.08*tier){
        const c=x-1; if(g[fl][c]==='.'&&g[fl+1][c]==='#'&&g[fl-1][c]==='.'){ set(fl,c,'K'); monSegs.push([sx,sfl]); } }
      if(n>=10&&['pit','stones','pillars','bridge'].includes(kind)&&R()<0.3+0.06*tier){
        const c=mid, base=Math.min(topAt(c),fl+1,sfl+1), r=base-6; if(r>=1&&airAbove(c,r-1,base-1)){ set(r,c,'F'); monSegs.push([sx,sfl]); } }
    }
  }
  if(fl!==10){ ground(x,fl); ground(x+1,fl); x+=2; fl=10; }
  if(!g.some(r=>r.includes('T'))) set(10,x-4,'T');
  /* ammo: 6 bullets cover 1-2 monsters; 1 box for 3-4 monsters, 2 for 5+ */
  const monCount=g.reduce((t,row)=>t+row.filter(ch=>'EUBKF'.includes(ch)).length,0);
  if(monCount>=3){
    const boxes=monCount>=5?2:1;
    const seenX=new Set(); for(let i=monSegs.length-1;i>=0;i--){ if(seenX.has(monSegs[i][0])) monSegs.splice(i,1); else seenX.add(monSegs[i][0]); }
    const picks=[monSegs.length>1?1:0]; if(boxes>1){ const j=monSegs.length>2?monSegs.length-1:0; if(j!==picks[0]) picks.push(j); }   /* boxes in different sections */
    for(const j of picks){ const [mx,mf]=monSegs[j]; if(g[mf][mx+1]==='.') set(mf,mx+1,'A'); else if(g[mf][mx]==='.') set(mf,mx,'A'); }
  }
  /* Late-game & classic variety: ladders, crumbling/moving bonus ledges, secret alcoves, warp portals, 1-UPs, bosses */
  /* Secret walls in open-ground levels only when cleanly framed by a solid roof cap (#) and flat ground */
  if(n>=7 && n%4===3){
    const wantWarp=[7,11,19,23,31,35,43,47].includes(n);
    for(let off=0;off<18;off++){
      const sc=Math.min(x-8,Math.max(14,Math.floor(x*0.36)+off));
      const flat=g[11][sc-1]==='#'&&g[11][sc]==='#'&&g[11][sc+1]==='#'&&g[11][sc+2]==='#';
      const open=g[10][sc]==='.'&&g[9][sc]==='.'&&g[8][sc]==='.'&&g[10][sc+1]==='.'&&g[9][sc+1]==='.'&&g[8][sc+1]==='.'&&g[10][sc+2]==='.'&&g[9][sc+2]==='.';
      if(flat&&open){
        set(8,sc,'#'); set(8,sc+1,'#'); set(8,sc+2,'#');   /* solid roof cap frames the alcove */
        set(10,sc,'H'); set(9,sc,'H');
        set(10,sc+1,wantWarp?'V':'O'); set(9,sc+1,'R');
        set(10,sc+2,'H'); set(9,sc+2,'H');
        break;
      }
    }
  }
  if(n>=13){
    /* bonus vine/ladder climbing up to a crumbling or elevated treasure cache */
    const lc=Math.min(x-5,Math.max(18,Math.floor(x*0.58)));
    if(g[10][lc]==='.'&&g[9][lc]==='.'&&g[8][lc]==='.'&&g[7][lc]==='.'&&g[6][lc]==='.'&&g[11][lc]==='#'){
      for(let r=7;r<=10;r++) set(r,lc,'L');
      if(g[6][lc]==='.') set(6,lc,'O');
      if(lc+1<x-2&&g[7][lc+1]==='.'){ set(7,lc+1,'C'); if(g[6][lc+1]==='.') set(6,lc+1,'R'); }
      if(lc-1>8&&g[7][lc-1]==='.'){ set(7,lc-1,'C'); if(g[6][lc-1]==='.') set(6,lc-1,'G'); }
    }
  }
  if(n>=13 && n%2===1){
    /* optional floating moving platform high above the path for extra score */
    const mc=Math.min(x-8,Math.max(16,Math.floor(x*0.44)));
    if(g[6][mc]==='.'&&g[6][mc-1]==='.'&&g[6][mc+1]==='.'&&g[5][mc]==='.'){
      set(6,mc,'M'); set(5,mc,'R');
    }
  }
  if(n>=5 && n%4===1){
    /* rare 1-UP extra life pickup */
    for(let c=x-5;c>10;c--){ if(g[10][c]==='.'&&g[11][c]==='#'&&g[9][c]==='.'){ set(10,c,'+'); break; } }
  }
  const isBoss=(n>=15 && n%5===0);
  /* three endings (milestone boss levels get a wider flat arena before the exit door) */
  const en=(n*2+1+Math.floor(n/3))%3; let W;
  if(isBoss){
    W=x+16;
    for(let c=x;c<W;c++) ground(c,10);
    set(10,x+6,'X');                                       /* Cavern Warden Boss! */
    set(10,x+2,'A');                                       /* extra ammo before the boss */
    set(10,W-3,'D');
  }
  else if(en===0){ W=x+7; set(10,W-3,'D'); set(10,W-5,'G'); set(10,W-6,'G'); }
  else if(en===1){ W=x+11; for(let i=0;i<3;i++) raise(x+2+i,i+1); for(let i=5;i<=8;i++) raise(x+i,3); set(9,x+2,'G'); set(8,x+3,'G'); set(7,x+5,'G'); set(7,x+7,'D'); }
  else { W=x+12; [3,4].forEach(i=>{ pitAt(x+i); set(9,x+i,'G'); }); set(10,x+7,'G'); set(10,x+8,'G'); set(10,x+9,'D'); }
  for(let c=0;c<W;c++) if(g[11][c]==='.') g[11][c]='#';
  return { name:(isBoss?'[BOSS] ':'')+'THE '+ADJ[n%12]+' '+NOUN[(n*3)%10], theme:genTheme(n), speed:1+(n-4)*0.012, ufoFire:n>=6, isBoss, grid:g.map(r=>r.slice(0,W).join('')) };
}
for(let n=4;n<=CAMPAIGN_LEN;n++) LEVELS.push(genLevel(n));
Store.data.unlocked=Math.max(1,Math.min(999,Store.data.unlocked));

/* ============================== AUDIO ============================== */
let ac=null, masterGain=null, jetNode=null, jetGain=null, ambOsc=null, ambGain=null, dripT=4;
let muted=!!Store.data.muted;
function applyVol(){
  if(masterGain&&ac){ try{ masterGain.gain.setTargetAtTime(muted?0:Store.data.vol,ac.currentTime,0.03); }catch(e){} }
  if(ambGain&&ac){ try{ ambGain.gain.setTargetAtTime(!muted&&Store.data.amb&&state==='play'?0.032:0,ac.currentTime,0.15); }catch(e){} }
}
function initAudio(){ try{
  if(!ac){
    ac=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=ac.createGain(); masterGain.gain.value=muted?0:Store.data.vol; masterGain.connect(ac.destination);
    /* filtered noise loop for jetpack thruster */
    const buf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate), ch=buf.getChannelData(0);
    for(let i=0;i<ch.length;i++) ch[i]=Math.random()*2-1;
    const src=ac.createBufferSource(); src.buffer=buf; src.loop=true;
    const filt=ac.createBiquadFilter(); filt.type='bandpass'; filt.frequency.value=520; filt.Q.value=0.9;
    jetGain=ac.createGain(); jetGain.gain.value=0;
    src.connect(filt); filt.connect(jetGain); jetGain.connect(masterGain); src.start(); jetNode=src;
    /* subtle cave ambience drone */
    ambOsc=ac.createOscillator(); ambOsc.type='sine'; ambOsc.frequency.value=58;
    const af=ac.createBiquadFilter(); af.type='lowpass'; af.frequency.value=140;
    ambGain=ac.createGain(); ambGain.gain.value=0;
    ambOsc.connect(af); af.connect(ambGain); ambGain.connect(masterGain); ambOsc.start();
  }
  if(ac.state==='suspended') ac.resume();
  applyVol();
}catch(e){} }
function updateAudioLoops(dt,jetActive){
  if(!ac) return;
  if(jetGain){ try{ jetGain.gain.setTargetAtTime(!muted&&jetActive?0.09:0,ac.currentTime,0.04); }catch(e){} }
  if(ambGain){
    const wantAmb=!muted&&Store.data.amb&&state==='play';
    try{ ambGain.gain.setTargetAtTime(wantAmb?0.032:0,ac.currentTime,0.2); }catch(e){}
    if(wantAmb){ dripT-=dt; if(dripT<=0){ dripT=3.5+Math.random()*5; const f=680+Math.random()*380; beep(f,.09,'sine',.018,f*0.45); } }
  }
}
function beep(freq,dur,type,vol,slide,delay){
  if(!ac||muted) return;
  try{
    const t=ac.currentTime+(delay||0), o=ac.createOscillator(), g=ac.createGain();
    o.type=type||'square'; o.frequency.setValueAtTime(freq,t);
    if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),t+dur);
    g.gain.setValueAtTime(vol||0.05,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(masterGain||ac.destination); o.start(t); o.stop(t+dur+0.02);
  }catch(e){}
}
const SFX={
  jump:()=>beep(280,.16,'square',.04,420),
  gem:()=>{beep(880,.08,'square',.05);beep(1320,.12,'square',.05,0,.07);},
  ring:()=>{beep(988,.08,'triangle',.07);beep(1480,.1,'triangle',.07,0,.07);beep(1976,.16,'triangle',.07,0,.14);},
  power:()=>{[440,554,659,880].forEach((f,i)=>beep(f,.1,'square',.05,0,i*.07));},
  trophy:()=>{[523,659,784,1047,1319].forEach((f,i)=>beep(f,.16,'square',.06,0,i*.09));},
  shoot:()=>beep(900,.1,'sawtooth',.04,-700),
  hit:()=>beep(300,.12,'square',.05,-200),
  die:()=>{[500,420,340,260,180].forEach((f,i)=>beep(f,.16,'sawtooth',.06,-40,i*.12));},
  win:()=>{[523,659,784,659,784,1047].forEach((f,i)=>beep(f,.18,'square',.06,0,i*.12));},
  no:()=>beep(160,.2,'square',.05),
  lock:()=>{ beep(1320,.06,'square',.035); beep(1320,.06,'square',.035,0,.12); },
  batDive:()=>{ beep(640,.14,'sawtooth',.035,-360); beep(520,.12,'triangle',.025,-280,.08); },
  totemFire:()=>{ beep(140,.22,'sawtooth',.055,-80); beep(90,.2,'square',.03,-35,.04); },
  wispCast:()=>{ beep(1480,.1,'sine',.035,240); beep(1960,.14,'sine',.025,-120,.06); },
  oneUp:()=>{ [523,659,784,1047,1319,1568].forEach((f,i)=>beep(f,.09,'triangle',.065,0,i*.06)); },
  warp:()=>{ [260,390,520,780,1040,1560].forEach((f,i)=>beep(f,.09,'sine',.05,120,i*.05)); },
  crumble:()=>{ beep(190,.09,'square',.035,-90); beep(120,.12,'sawtooth',.03,-50,.06); },
  bossHit:()=>{ beep(220,.14,'sawtooth',.06,-110); beep(150,.18,'square',.04,-60,.03); },
  sand:()=>{ beep(110,.08,'sawtooth',.022,-35); },
  spring:()=>{ beep(240,.12,'triangle',.06,640); beep(480,.14,'square',.04,420,.05); },
  stomp:()=>{ beep(380,.08,'square',.06,-180); beep(560,.1,'triangle',.05,240,.04); },
  checkpoint:()=>{ [523,659,784,1047].forEach((f,i)=>beep(f,.09,'triangle',.055,0,i*.06)); },
  lever:()=>{ beep(320,.08,'square',.05,-140); beep(620,.12,'triangle',.05,220,.07); }
};
function syncMuteUi(){
  const hm=$('hMute'), pm=$('pMute'), pa=$('pAmb');
  if(hm){ hm.textContent=muted?'SND OFF':'SND ON'; hm.classList.toggle('off',muted); }
  if(pm) pm.textContent='SOUND: '+(muted?'OFF':'ON');
  if(pa) pa.textContent='AMBIENCE: '+(Store.data.amb?'ON':'OFF');
}
function toggleMute(){
  muted=!muted; Store.data.muted=muted; Store.save(); applyVol(); syncMuteUi();
  toast(muted?'SOUND OFF':'SOUND ON',900);
}

/* ============================== THREE SETUP ============================== */
const canvas=document.getElementById('c');
let renderer, glLost=false;
try{ renderer=new THREE.WebGLRenderer({canvas,antialias:true}); }
catch(e){ fatal('This browser or device has 3D graphics (WebGL) turned off.<br>Turn on hardware acceleration, or try another browser.'); return; }
canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); glLost=true; if(state==='play'||state==='interlude') pauseGame(); toast('GRAPHICS PAUSED<br>RESTORING...',2400); },false);
canvas.addEventListener('webglcontextrestored',()=>{
  glLost=false;
  try{
    if(levelGroup){ const L=customMode?null:LEVELS[lvlIdx]; if(L){ const th=L.theme; if(TILE_MAT.map) TILE_MAT.map.dispose(); TILE_MAT.map=brickTexture(th.brick,th.mortar); TILE_MAT.needsUpdate=true; if(BACK_MAT.map) BACK_MAT.map.dispose(); BACK_MAT.map=brickTexture(th.brick,th.mortar); BACK_MAT.map.repeat.set((W+16)/2,(H+10)/2); BACK_MAT.needsUpdate=true; } }
    if(typeof renderer.compile==='function') renderer.compile(scene,camera);
    menuRenderT=0; toast('GRAPHICS RESTORED',1400);
  }catch(_){}
},false);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(46,1,0.1,200);
const ambient=new THREE.AmbientLight(0xffffff,0.75);
const keyLight=new THREE.DirectionalLight(0xffffff,0.7); keyLight.position.set(-6,14,18);
const heroLight=new THREE.PointLight(0xffc880,0.9,14,1.6);
scene.add(ambient,keyLight,heroLight);

function fitDist(){
  const a=camera.aspect, t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const tilesW=16+6*Math.max(0,Math.min(1,(a-0.75)/0.5));          /* blends smoothly from portrait to landscape */
  const touchRoom=document.body.classList.contains('touch')?3:0;     /* HUD on top + touch pad at the bottom */
  const needH=(13.5+touchRoom)/(2*t), needW=tilesW/(2*t*a);
  return Math.max(needH,needW);
}
let menuRenderT=0;
function resize(){
  const w=window.innerWidth,h=window.innerHeight;
  const coarsePtr=typeof window.matchMedia==='function'&&window.matchMedia('(pointer:coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,coarsePtr?1.5:2));
  renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); menuRenderT=0;
}
window.addEventListener('resize',resize); resize();

/* Shared geometries and materials: built once, reused by every level, never disposed.
   Keeping them alive also keeps their compiled shaders, so a new level does not stutter while shaders rebuild. */
const KEEP=new Map();
function keep(o){ (o.userData||(o.userData={})).keep=true; return o; }
const kept=o=>!!(o&&o.userData&&o.userData.keep);
function geo(type,...a){ const k=type+'|'+a.join(','); let g=KEEP.get(k); if(!g){ g=keep(new THREE[type](...a)); KEEP.set(k,g); } return g; }
function mat(type,params){ if(params.map) return new THREE[type](params);
  const k=type+'|'+JSON.stringify(params); let m=KEEP.get(k); if(!m){ m=keep(new THREE[type](params)); KEEP.set(k,m); } return m; }
function freeMesh(m){ if(m.parent) m.parent.remove(m); if(m.geometry&&!kept(m.geometry)) m.geometry.dispose(); if(m.material&&!kept(m.material)) m.material.dispose(); }
/* one door light that stays in the scene, so the light count (part of every shader) never changes */
const doorLight=new THREE.PointLight(0x4dff8a,0,6,1.5); scene.add(doorLight);
/* textures */
function brickTexture(brick,mortar){
  const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  x.fillStyle=mortar; x.fillRect(0,0,64,64);
  for(let r=0;r<4;r++){
    const off=(r%2)*16;
    for(let k=-1;k<3;k++){
      const bx=k*32+off, by=r*16;
      const col=new THREE.Color(brick); const s=0.82+Math.random()*0.32; col.multiplyScalar(s);
      x.fillStyle='#'+col.getHexString(); x.fillRect(bx+2,by+2,28,12);
      x.fillStyle='rgba(255,255,255,.14)'; x.fillRect(bx+2,by+2,28,2);
      x.fillStyle='rgba(0,0,0,.2)'; x.fillRect(bx+2,by+12,28,2);
    }
  }
  const t=new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
function labelTexture(text,fg,bg){
  const c=document.createElement('canvas'); c.width=128; c.height=48; const x=c.getContext('2d');
  x.fillStyle=bg; x.fillRect(0,0,128,48); x.strokeStyle=fg; x.lineWidth=4; x.strokeRect(2,2,124,44);
  x.fillStyle=fg; x.font='bold 30px monospace'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(text,64,26);
  return new THREE.CanvasTexture(c);
}

/* ============================== AVATAR ============================== */
const hero={mats:[]};
function buildHero(){
  const g=new THREE.Group();
  const hmat=c=>{ const m=new THREE.MeshLambertMaterial({color:c}); hero.mats.push(m); return m; };
  const box=(w,h,d,c,x,y,z,par)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),hmat(c));m.position.set(x,y,z);(par||g).add(m);return m;};
  const SKIN=0xf0b98a, CAP=0xf2c200, JACK=0x1f8f8f, PANTS=0x4a3a8f;
  function leg(x){const p=new THREE.Group();p.position.set(x,0.62,0);g.add(p);
    box(0.2,0.48,0.22,PANTS,0,-0.24,0,p); box(0.22,0.14,0.32,0x1d1d1d,0,-0.55,0.05,p); return p;}
  hero.legL=leg(-0.11); hero.legR=leg(0.11);
  box(0.5,0.5,0.3,JACK,0,0.88,0); box(0.51,0.07,0.31,0xe0e0ee,0,0.66,0); box(0.12,0.1,0.02,0xe0e0ee,0,0.66,0.16);
  function arm(x){const p=new THREE.Group();p.position.set(x,1.1,0);g.add(p);
    box(0.15,0.4,0.17,JACK,0,-0.18,0,p); box(0.13,0.13,0.15,SKIN,0,-0.43,0,p); return p;}
  hero.armL=arm(-0.33); hero.armR=arm(0.33);
  hero.head=new THREE.Group(); hero.head.position.set(0,1.31,0); g.add(hero.head);
  box(0.36,0.34,0.34,SKIN,0,0,0,hero.head);
  box(0.06,0.07,0.02,0x111111,-0.08,0.02,0.175,hero.head); box(0.06,0.07,0.02,0x111111,0.08,0.02,0.175,hero.head);
  box(0.12,0.03,0.02,0x8a3b2b,0,-0.09,0.175,hero.head);
  box(0.4,0.13,0.38,CAP,0,0.2,0,hero.head); box(0.38,0.04,0.22,CAP,0,0.14,0.26,hero.head);
  /* jetpack */
  hero.jet=new THREE.Group(); hero.jet.position.set(0,0.9,-0.24); g.add(hero.jet); hero.jet.visible=false;
  box(0.18,0.46,0.14,0xc9c9d4,-0.12,0,0,hero.jet); box(0.18,0.46,0.14,0xc9c9d4,0.12,0,0,hero.jet);
  box(0.4,0.1,0.16,0xd62222,0,0.2,0,hero.jet);
  hero.flame=new THREE.Mesh(new THREE.ConeGeometry(0.11,0.5,8),new THREE.MeshBasicMaterial({color:0xffa800}));
  hero.flame.rotation.x=Math.PI; hero.flame.position.set(0,-0.45,0); hero.jet.add(hero.flame);
  hero.flame2=hero.flame.clone(); hero.flame.position.x=-0.12; hero.flame2.position.set(0.12,-0.45,0); hero.jet.add(hero.flame2);
  hero.flame.visible=hero.flame2.visible=false;
  /* gun */
  hero.gun=new THREE.Group(); hero.armR.add(hero.gun);
  const rev=buildRevolver(); rev.scale.setScalar(1.5); hero.gun.add(rev);
  hero.flash=new THREE.Mesh(new THREE.SphereGeometry(0.13,8,6),new THREE.MeshBasicMaterial({color:0xffe27a,transparent:true,opacity:0.95}));
  hero.flash.scale.set(1,1,1.8); hero.flash.position.set(0,0.03,0.8); hero.flash.visible=false; hero.gun.add(hero.flash);
  hero.gun.rotation.x=Math.PI/2;           /* barrel follows the arm direction */
  hero.gun.position.set(0,-0.625,0.225); hero.gun.visible=false;
  hero.root=g; hero.yaw=Math.PI/2-0.45;
  /* blob shadow */
  hero.shadow=new THREE.Mesh(new THREE.CircleGeometry(0.4,16),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:0.35,depthWrite:false}));
  hero.shadow.rotation.x=-Math.PI/2; scene.add(hero.shadow);
  scene.add(g);
}
buildHero();

/* particles */
const parts=[];
const partGeo=keep(new THREE.BoxGeometry(0.12,0.12,0.12));
function spawn(x,y,color,n,spd){
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(partGeo,mat('MeshBasicMaterial',{color}));
    m.position.set(x,y,0.2);
    const a=Math.random()*Math.PI*2, s=(spd||4)*(0.4+Math.random()*0.8);
    scene.add(m); parts.push({m,vx:Math.cos(a)*s,vy:Math.sin(a)*s+2,vz:(Math.random()-.5)*s,life:0.7+Math.random()*0.4,t:0});
  }
}
/* a floating "+points" label where a monster dies */
const pops=[], popMats={};
function popMat(label,col){
  if(!popMats[label]){ const c=document.createElement('canvas'); c.width=192; c.height=48; const x=c.getContext('2d');
    if(x){ x.font='bold 30px monospace'; x.textAlign='center'; x.textBaseline='middle'; x.lineWidth=6; x.strokeStyle='#2a1200'; x.strokeText(label,96,26); x.fillStyle=col; x.fillText(label,96,26); }
    const t=keep(new THREE.CanvasTexture(c)); popMats[label]=keep(new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false})); }
  return popMats[label];
}
function popScore(x,y,pts,mult){
  const label='+'+pts+(mult?' x'+(mult+1):''), col=mult?['#ffd23f','#ffa23f','#ff6a3f','#ff3f8a'][mult]:'#ffd23f';
  const m=new THREE.Mesh(geo('PlaneGeometry',1.6,0.42),popMat(label,col)); m.position.set(x,y,0.6); scene.add(m); pops.push({m,t:0});
}
function updateParts(dt){
  for(let i=pops.length-1;i>=0;i--){ const p=pops[i]; p.t+=dt; p.m.position.y+=dt*1.4; p.m.scale.setScalar(p.t<0.15?0.6+p.t*2.7:Math.max(0.01,1-(p.t-0.6)/0.4));
    if(p.t>=1){ scene.remove(p.m); pops.splice(i,1); } }
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i]; p.t+=dt; p.vy-=16*dt;
    p.m.position.x+=p.vx*dt; p.m.position.y+=p.vy*dt; p.m.position.z+=p.vz*dt;
    p.m.rotation.x+=dt*6; p.m.rotation.y+=dt*5;
    p.m.scale.setScalar(Math.max(0.01,1-p.t/p.life));
    if(p.t>=p.life){ scene.remove(p.m); parts.splice(i,1); }
  }
}

/* ============================== GAME STATE ============================== */
const LIFE_STEP=20000;
const P={x:0,y:0,vx:0,vy:0,face:1,onGround:false,coyote:0,jbuf:0,fuel:0,gun:false,fireCd:0,hw:0.28,h:1.5,jetting:false,jetOn:false,climbing:false,shootT:0,ammo:0,emptyCd:0,hadJet:false,safeT:0,respawnSafe:false,jumpScale:1,fireHeld:false,jetHeld:false,slowT:0,sinkT:0,sandSfxCd:0,stepDustCd:0};
let state='title', lvlIdx=0, score=0, lives=3, nextLifeScore=LIFE_STEP, levelStartScore=0, hasTrophy=false, levelTime=0, dailyMode=false;
let W=0,H=0, solidGrid=[], ladderGrid=[], items=[], hazards=[], enemies=[], bullets=[], door=null, startPos={x:2,y:1}, checkpointPos=null;
let warps=[], platforms=[], crumbles=[], secretWalls=[], quicksands=[], checkpoints=[], switches=[], gates=[], springs=[], gatesOpen=false, dustPts=null, dustSand=false, activeBoss=null;
let levelGroup=null, dieT=0, clearT=0, time=0, doorMsgCd=0, pauseRequested=false;
const input={left:false,right:false,down:false,jump:false,fire:false,jet:false};
function addScore(pts){
  if(!pts) return;
  score+=pts;
  while(score>=nextLifeScore){
    nextLifeScore+=LIFE_STEP;
    lives++;
    SFX.oneUp();
    toast('1-UP!<br>EXTRA LIFE! ('+lives+')',2200);
    spawn(P.x,P.y+1.2,0x6dff8a,20,5);
  }
}

const $=id=>document.getElementById(id);
const hud={score:$('hScore'),level:$('hLevel'),time:$('hTime'),lives:$('hLives'),trophy:$('hTrophy'),gun:$('hGun'),chill:$('hChill'),chillT:$('hChillT'),boss:$('hBoss'),bossFill:$('bossfill'),fuelwrap:$('fuelwrap'),fuelLab:$('fuelLab'),fuel:$('fuel'),arrow:$('objArrow')};
function fmtTime(sec){ const s=Math.max(0,Math.floor(sec||0)); return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'); }
const toastEl=$('toast'); let toastTimer=0;
function toast(msg,ms){ toastEl.innerHTML=msg; toastEl.style.opacity=1; clearTimeout(toastTimer); toastTimer=setTimeout(()=>toastEl.style.opacity=0,ms||1800); }
function updateTouchCtx(){
  const bf=$('bF'), bj=$('bJet'), bd=$('bD');
  if(bf) bf.style.display=P.gun?'':'none';
  if(bj){ bj.style.display=P.fuel>0?'':'none'; bj.classList.toggle('active',P.jetOn); }
  if(bd) bd.style.display=(P.jetOn||onLadder())?'':'none';
}
function updateHud(){
  hud.score.textContent=String(score).padStart(6,'0');
  hud.level.textContent=dailyMode?'DAILY':customMode?'CUSTOM':state==='interlude'?('\u2192 '+(interNext+1)+(interNext>=CAMPAIGN_LEN?' \u221e':' / '+CAMPAIGN_LEN)):((lvlIdx+1)+(lvlIdx>=CAMPAIGN_LEN?' \u221e':' / '+CAMPAIGN_LEN));
  if(hud.time) hud.time.textContent=fmtTime(levelTime);
  hud.lives.textContent=lives;
  hud.trophy.innerHTML=state==='interlude'?'<b class="ok">BONUS TUNNEL</b>':hasTrophy?'TROPHY: <b class="ok">GOT IT - GO TO THE DOOR!</b>':'TROPHY: <b>NOT YET</b>';
  hud.gun.style.display=P.gun?'block':'none';
  if(P.gun){ const n=P.ammo, pips='●'.repeat(Math.min(6,n))+'○'.repeat(Math.max(0,6-n)); hud.gun.innerHTML='<b>AMMO</b> <span style="letter-spacing:2px">'+pips+'</span>'+(n>6?' +'+(n-6):'')+' [X]'; }
  if(hud.chill){
    const ch=P.slowT>0&&state==='play';
    hud.chill.style.display=ch?'block':'none';
    if(ch&&hud.chillT) hud.chillT.textContent=P.slowT.toFixed(1)+'s';
  }
  if(hud.boss){
    const showB=!!(activeBoss&&activeBoss.alive&&state==='play');
    hud.boss.style.display=showB?'flex':'none';
    if(showB&&hud.bossFill) hud.bossFill.style.width=Math.max(0,Math.min(100,activeBoss.hp/activeBoss.maxHp*100))+'%';
  }
  hud.fuelwrap.style.display=P.fuel>0?'flex':'none';
  hud.fuelwrap.classList.toggle('on',P.jetOn);
  if(hud.fuelLab) hud.fuelLab.textContent=P.jetOn?'JET ON':'JET [SHIFT]';
  hud.fuel.style.width=Math.max(0,Math.min(100,P.fuel/FUEL_MAX*100))+'%';
  syncMuteUi();
  updateTouchCtx();
}

/* the jetpack bar is refreshed every frame so it drains smoothly instead of jumping */
let lastFuelPct=-1, lastChillTxt='';
function updateFuelHud(){
  const on=P.fuel>0;
  if(hud.fuelwrap.style.display!==(on?'flex':'none')) hud.fuelwrap.style.display=on?'flex':'none';
  hud.fuelwrap.classList.toggle('on',P.jetOn);
  if(hud.fuelLab){ const lt=P.jetOn?'JET ON':'JET [SHIFT]'; if(hud.fuelLab.textContent!==lt) hud.fuelLab.textContent=lt; }
  if(hud.chill){
    const ch=P.slowT>0&&state==='play';
    if(hud.chill.style.display!==(ch?'block':'none')) hud.chill.style.display=ch?'block':'none';
    if(ch&&hud.chillT){ const ct=P.slowT.toFixed(1)+'s'; if(ct!==lastChillTxt){ hud.chillT.textContent=ct; lastChillTxt=ct; } }
  }
  updateTouchCtx();
  if(!on){ lastFuelPct=-1; return; }
  const pct=Math.max(0,Math.min(100,P.fuel/FUEL_MAX*100));
  if(Math.abs(pct-lastFuelPct)>0.05){ hud.fuel.style.width=pct.toFixed(1)+'%'; lastFuelPct=pct; }
  hud.fuel.style.opacity=pct<20?(0.55+0.45*Math.abs(Math.sin(time*8))).toFixed(2):'1';
}

const ov=$('overlay'); let overlayShownAt=0;
function showOverlay(title,sub,body,go){
  $('oTitle').innerHTML=title; $('oSub').innerHTML=sub; $('oBody').innerHTML=body; $('oGo').innerHTML=go; ov.style.display='flex'; $('hud').style.visibility='hidden'; refreshMenu();
  overlayShownAt=performance.now(); $('oNew').style.display=state==='over'?'':'none';
}
function hideOverlay(){ ov.style.display='none'; $('hud').style.visibility='visible'; }

/* ============================== LEVEL BUILD ============================== */
const GOLD=()=>mat('MeshPhongMaterial',{color:0xffc928,emissive:0x6b4300,shininess:90,flatShading:true});
function gemMat(c){return mat('MeshPhongMaterial',{color:c,emissive:c,emissiveIntensity:0.35,shininess:100,flatShading:true});}

/* A revolver built from primitives: barrel, six-chamber drum, frame, hammer, wooden grip, trigger guard.
   It points along +z with the grip hanging down (-y). */
function buildRevolver(){
  const g=new THREE.Group();
  const steel=mat('MeshPhongMaterial',{color:0xc9ceda,shininess:130,specular:0xffffff});
  const dark=mat('MeshPhongMaterial',{color:0x2b2f38,shininess:60});
  const wood=mat('MeshPhongMaterial',{color:0x7a4a22,shininess:25});
  const brass=mat('MeshPhongMaterial',{color:0xd9a521,shininess:110});
  const add=(geo,mat,x,y,z,rx)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); if(rx) m.rotation.x=rx; g.add(m); return m; };
  const cyl=(r,h,seg)=>geo('CylinderGeometry',r,r,h,seg||16);
  const box=(w,h,d)=>geo('BoxGeometry',w,h,d);
  add(cyl(0.032,0.36),steel,0,0.02,0.24,Math.PI/2);            /* barrel */
  add(cyl(0.044,0.05),steel,0,0.02,0.43,Math.PI/2);            /* muzzle ring */
  add(box(0.012,0.032,0.026),dark,0,0.07,0.41);                /* front sight */
  add(cyl(0.014,0.2,10),dark,0,-0.035,0.25,Math.PI/2);         /* ejector rod */
  add(box(0.075,0.1,0.22),steel,0,0,0.0);                      /* frame */
  add(cyl(0.07,0.11,20),steel,0,0,0.07,Math.PI/2);             /* drum */
  for(let i=0;i<6;i++){ const a=i/6*Math.PI*2; add(cyl(0.017,0.118,8),dark,Math.cos(a)*0.045,Math.sin(a)*0.045,0.07,Math.PI/2); } /* 6 chambers */
  add(box(0.05,0.026,0.32),steel,0,0.062,0.12);                /* top strap */
  const hammer=add(box(0.025,0.07,0.035),dark,0,0.095,-0.1); hammer.rotation.x=-0.5;
  const grip=add(box(0.078,0.21,0.088),wood,0,-0.15,-0.13); grip.rotation.x=0.3;
  const cap=add(box(0.084,0.026,0.094),brass,0,-0.25,-0.16); cap.rotation.x=0.3;
  add(box(0.012,0.012,0.11),dark,0,-0.078,0.0);                /* trigger guard: bottom */
  add(box(0.012,0.06,0.012),dark,0,-0.05,0.055);               /* front */
  add(box(0.012,0.04,0.012),dark,0,-0.05,-0.055);              /* back */
  add(box(0.01,0.042,0.012),dark,0,-0.04,-0.012);              /* trigger */
  return g;
}

function makeItemMesh(ch){
  const g=new THREE.Group();
  if(ch==='G'){ const m=new THREE.Mesh(geo('OctahedronGeometry',0.27),gemMat(0x3fb0ff)); m.scale.y=1.3; g.add(m); }
  else if(ch==='R'){ const m=new THREE.Mesh(geo('OctahedronGeometry',0.3,0),gemMat(0xff2f55)); m.scale.set(1.1,1.5,1.1); g.add(m); }
  else if(ch==='O'){ const m=new THREE.Mesh(geo('TorusGeometry',0.22,0.07,8,18),GOLD()); g.add(m);
    const s=new THREE.Mesh(geo('OctahedronGeometry',0.12),gemMat(0x7dffb0)); s.position.y=0.28; g.add(s); }
  else if(ch==='T'){
    const gm=GOLD();
    const cup=new THREE.Mesh(geo('CylinderGeometry',0.32,0.14,0.46,14),gm); cup.position.y=0.55; g.add(cup);
    const stem=new THREE.Mesh(geo('CylinderGeometry',0.05,0.07,0.2,8),gm); stem.position.y=0.22; g.add(stem);
    const base=new THREE.Mesh(geo('BoxGeometry',0.42,0.08,0.28),gm); base.position.y=0.06; g.add(base);
    [-1,1].forEach(s=>{const h=new THREE.Mesh(geo('TorusGeometry',0.12,0.035,6,12),gm); h.position.set(s*0.34,0.58,0); g.add(h);});
  }
  else if(ch==='J'){
    const a=mat('MeshPhongMaterial',{color:0xc9c9d4,shininess:80}), b=mat('MeshPhongMaterial',{color:0xd62222});
    [-0.14,0.14].forEach(x=>{const c=new THREE.Mesh(geo('CylinderGeometry',0.11,0.11,0.55,10),a);c.position.set(x,0.5,0);g.add(c);
      const t=new THREE.Mesh(geo('ConeGeometry',0.11,0.18,10),b);t.position.set(x,0.84,0);g.add(t);});
    const s=new THREE.Mesh(geo('BoxGeometry',0.42,0.1,0.2),b); s.position.y=0.5; g.add(s);
  }
  else if(ch==='P'){ const r=buildRevolver(); r.scale.setScalar(1.9); r.position.y=0.62; g.add(r); }
  else if(ch==='A'){
    const crate=new THREE.Mesh(geo('BoxGeometry',0.42,0.22,0.26),mat('MeshPhongMaterial',{color:0x4d5b2e,shininess:30})); crate.position.y=0.13; g.add(crate);
    const bm=mat('MeshPhongMaterial',{color:0xd9a521,shininess:110});
    for(let i=0;i<3;i++){ const b=new THREE.Mesh(geo('CylinderGeometry',0.035,0.035,0.1,10),bm); b.position.set(-0.12+i*0.12,0.29,0); g.add(b); }
    const band=new THREE.Mesh(geo('BoxGeometry',0.43,0.04,0.27),mat('MeshPhongMaterial',{color:0xc9c9d4})); band.position.y=0.13; g.add(band);
  }
  else if(ch==='+'){
    const hm=mat('MeshPhongMaterial',{color:0x4dff8a,emissive:0x14803a,shininess:100});
    const ring=new THREE.Mesh(geo('TorusGeometry',0.28,0.06,8,18),hm); ring.position.y=0.45; g.add(ring);
    const bar1=new THREE.Mesh(geo('BoxGeometry',0.32,0.1,0.1),hm); bar1.position.y=0.45; g.add(bar1);
    const bar2=new THREE.Mesh(geo('BoxGeometry',0.1,0.32,0.1),hm); bar2.position.y=0.45; g.add(bar2);
  }
  return g;
}
/* monster points rise with seniority: the later a monster first appears, the more it is worth */
const MONSTER_PTS={spider:100,ufo:200,bat:300,wisp:400,totem:500,boss:1500};
const ITEMDEF={G:{pts:100,r:0.4},R:{pts:200,r:0.42},O:{pts:300,r:0.42},T:{pts:1000,r:0.5},J:{pts:500,r:0.5},P:{pts:500,r:0.5},A:{pts:0,r:0.4},'+':{pts:250,r:0.46}};

function makeLadder(){
  const g=new THREE.Group();
  const lm=mat('MeshLambertMaterial',{color:0x45a84a,emissive:0x103814});
  [-0.32,0.32].forEach(x=>{ const p=new THREE.Mesh(geo('BoxGeometry',0.09,1.0,0.09),lm); p.position.set(x,0.5,0.06); g.add(p); });
  [0.2,0.55,0.88].forEach(y=>{ const r=new THREE.Mesh(geo('BoxGeometry',0.72,0.08,0.08),lm); r.position.set(0,y,0.06); g.add(r); });
  return g;
}
function makeWarp(){
  const g=new THREE.Group();
  const outer=new THREE.Mesh(geo('TorusGeometry',0.42,0.09,10,22),new THREE.MeshBasicMaterial({color:0x9b5cff}));
  outer.position.y=0.7; g.add(outer);
  const inner=new THREE.Mesh(geo('CircleGeometry',0.38,20),new THREE.MeshBasicMaterial({color:0x5ce1ff,transparent:true,opacity:0.7,side:THREE.DoubleSide}));
  inner.position.y=0.7; g.add(inner);
  g.userData.outer=outer; g.userData.inner=inner;
  return g;
}
function makeBoss(){
  const g=new THREE.Group();
  const armor=new THREE.MeshPhongMaterial({color:0x48224a,emissive:0x220820,shininess:110});
  const coreM=new THREE.MeshBasicMaterial({color:0xff4422});
  const body=new THREE.Mesh(geo('BoxGeometry',1.15,1.25,0.9),armor); body.position.y=0.72; g.add(body);
  const crown=new THREE.Mesh(geo('ConeGeometry',0.58,0.55,6),mat('MeshPhongMaterial',{color:0xffb830,emissive:0x552200,shininess:90})); crown.position.y=1.6; g.add(crown);
  const eyeL=new THREE.Mesh(geo('BoxGeometry',0.2,0.14,0.08),coreM); eyeL.position.set(-0.26,0.95,0.46); g.add(eyeL);
  const eyeR=new THREE.Mesh(geo('BoxGeometry',0.2,0.14,0.08),coreM); eyeR.position.set(0.26,0.95,0.46); g.add(eyeR);
  const core=new THREE.Mesh(geo('OctahedronGeometry',0.26),coreM); core.position.set(0,0.52,0.46); g.add(core);
  [-0.7,0.7].forEach(x=>{ const sh=new THREE.Mesh(geo('BoxGeometry',0.34,0.55,0.6),armor); sh.position.set(x,0.85,0); g.add(sh); });
  g.userData.core=core; g.userData.body=body;
  return g;
}

function makeSpider(){
  const g=new THREE.Group();
  const bm=mat('MeshLambertMaterial',{color:0x3a1a5a});
  const body=new THREE.Mesh(geo('SphereGeometry',0.36,14,10),bm); body.scale.set(1,0.72,1); body.position.y=0.3; g.add(body);
  const em=mat('MeshBasicMaterial',{color:0xff2a2a});
  [-1,1].forEach(s=>{const e=new THREE.Mesh(geo('SphereGeometry',0.07,8,6),em);e.position.set(s*0.14,0.38,0.3);g.add(e);});
  g.userData.legs=[];
  const lm=mat('MeshLambertMaterial',{color:0x22103a});
  for(let i=0;i<3;i++)[-1,1].forEach(s=>{
    const p=new THREE.Group(); p.position.set(s*0.3,0.28,(i-1)*0.2); const l=new THREE.Mesh(geo('BoxGeometry',0.34,0.05,0.05),lm); l.position.x=s*0.17; p.add(l); g.add(p); g.userData.legs.push({p,s,i});
  });
  return g;
}
function makeUfo(){
  const g=new THREE.Group();
  const disk=new THREE.Mesh(geo('SphereGeometry',0.46,16,10),mat('MeshPhongMaterial',{color:0xb9c2d4,shininess:100,emissive:0x1b2230}));
  disk.scale.y=0.3; g.add(disk);
  const dome=new THREE.Mesh(geo('SphereGeometry',0.24,12,8,0,Math.PI*2,0,Math.PI/2),mat('MeshPhongMaterial',{color:0x6ef0ff,emissive:0x1a8fa0,transparent:true,opacity:0.85}));
  dome.position.y=0.06; g.add(dome);
  g.userData.lights=[];
  for(let i=0;i<6;i++){ const l=new THREE.Mesh(geo('SphereGeometry',0.05,6,6),mat('MeshBasicMaterial',{color:0xffe14a})); g.add(l); g.userData.lights.push(l); }
  return g;
}
/* Cinder Bat: a small ember-red bat with flapping wings and glowing eyes */
function makeBat(){
  const g=new THREE.Group();
  const body=new THREE.Mesh(geo('SphereGeometry',0.2,12,8),mat('MeshLambertMaterial',{color:0x6a1a2a})); body.position.y=0.22; g.add(body);
  [-1,1].forEach(s=>{ const ear=new THREE.Mesh(geo('ConeGeometry',0.06,0.14,6),mat('MeshLambertMaterial',{color:0x4a1020})); ear.position.set(s*0.1,0.42,0); g.add(ear);
    const eye=new THREE.Mesh(geo('SphereGeometry',0.04,6,6),mat('MeshBasicMaterial',{color:0xffa020})); eye.position.set(s*0.08,0.26,0.17); g.add(eye); });
  g.userData.wings=[];
  const wm=mat('MeshLambertMaterial',{color:0x3a0c18});
  [-1,1].forEach(s=>{ const p=new THREE.Group(); p.position.set(s*0.14,0.24,0); const w=new THREE.Mesh(geo('BoxGeometry',0.46,0.03,0.26),wm); w.position.x=s*0.23; p.add(w); g.add(p); g.userData.wings.push({p,s}); });
  return g;
}
/* Kiln Totem: a squat clay idol that spits fireballs along the floor */
function makeTotem(){
  const g=new THREE.Group();
  const base=new THREE.Mesh(geo('BoxGeometry',0.62,0.28,0.62),mat('MeshLambertMaterial',{color:0x4e3b2e})); base.position.y=0.14; g.add(base);
  const mid=new THREE.Mesh(geo('CylinderGeometry',0.22,0.26,0.4,10),mat('MeshLambertMaterial',{color:0x7a4e30})); mid.position.y=0.48; g.add(mid);
  const head=new THREE.Mesh(geo('BoxGeometry',0.5,0.34,0.5),mat('MeshLambertMaterial',{color:0x96603a})); head.position.y=0.85; g.add(head);
  const mouthMat=new THREE.MeshPhongMaterial({color:0x401000,emissive:0xff5a10,emissiveIntensity:0.3});
  const mouth=new THREE.Mesh(geo('BoxGeometry',0.3,0.1,0.06),mouthMat); mouth.position.set(0,0.78,0.26); g.add(mouth);
  [-1,1].forEach(s=>{ const eye=new THREE.Mesh(geo('BoxGeometry',0.08,0.06,0.04),mat('MeshBasicMaterial',{color:0xffd23f})); eye.position.set(s*0.12,0.92,0.26); g.add(eye); });
  g.userData.mouth=mouthMat;
  return g;
}
/* Frost Wisp: a floating ice spirit; its bolts chill the hero and slow him down */
function makeWisp(){
  const g=new THREE.Group();
  const core=new THREE.Mesh(geo('SphereGeometry',0.17,12,8),mat('MeshBasicMaterial',{color:0xd8f8ff})); core.position.y=0.3; g.add(core);
  const halo=new THREE.Mesh(geo('SphereGeometry',0.3,14,10),new THREE.MeshBasicMaterial({color:0x7fd8ff,transparent:true,opacity:0.3})); halo.position.y=0.3; g.add(halo);
  g.userData.shards=[];
  for(let i=0;i<3;i++){ const sh=new THREE.Mesh(geo('OctahedronGeometry',0.07),mat('MeshPhongMaterial',{color:0xe6fbff,emissive:0x3a90b0})); g.add(sh); g.userData.shards.push(sh); }
  g.userData.halo=halo;
  return g;
}
function makeFire(){
  const g=new THREE.Group();
  g.userData.flames=[];
  [[-0.25,0.22],[0,0.3],[0.25,0.2]].forEach(([x,r],i)=>{
    const c=new THREE.Mesh(geo('ConeGeometry',r,0.9,7),mat('MeshBasicMaterial',{color:i===1?0xffd23f:0xff6a1a,transparent:true,opacity:0.92}));
    c.position.set(x,0.42,0); g.add(c); g.userData.flames.push(c);
  });
  return g;
}
function makeWeeds(){
  const g=new THREE.Group(); const m=mat('MeshLambertMaterial',{color:0x6be04a,emissive:0x1d5a12});
  for(let i=0;i<5;i++){ const c=new THREE.Mesh(geo('ConeGeometry',0.07,0.8,5),m); c.position.set(-0.4+i*0.2,0.38,(i%2)*0.1-0.05); c.rotation.z=(i-2)*0.15; g.add(c);}
  return g;
}
let _doorSign=null;
function doorSignMat(){ if(!_doorSign){ _doorSign=keep(new THREE.MeshBasicMaterial({map:labelTexture('EXIT','#6dff8a','#10281a')})); keep(_doorSign.map); } return _doorSign; }
function makeDoor(){
  /* a recessed stone doorway set BEHIND the hero's depth plane, so the hero walks in front of it */
  const g=new THREE.Group();
  const d=new THREE.Group(); d.position.z=-0.55; g.add(d);
  const stone=mat('MeshLambertMaterial',{color:0x4a4a5e});
  [-0.5,0.5].forEach(x=>{ const post=new THREE.Mesh(geo('BoxGeometry',0.16,2.0,0.45),stone); post.position.set(x,1.0,0); d.add(post); });
  const lintel=new THREE.Mesh(geo('BoxGeometry',1.16,0.2,0.45),stone); lintel.position.set(0,2.0,0); d.add(lintel);
  const panel=new THREE.Mesh(geo('BoxGeometry',0.84,1.9,0.08),new THREE.MeshPhongMaterial({color:0x3a2210,emissive:0x000000})); panel.position.set(0,0.95,-0.05); d.add(panel);
  const sign=new THREE.Mesh(geo('PlaneGeometry',0.9,0.34),doorSignMat()); sign.position.set(0,2.4,0.1); d.add(sign);
  g.userData.panel=panel; g.userData.light=doorLight;
  return g;
}

function sandTexture(){
  const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  x.fillStyle='#c99238'; x.fillRect(0,0,64,64);
  for(let y=0;y<64;y+=6){
    x.fillStyle=y%12===0?'#e0b254':'#ad7624';
    x.beginPath(); x.moveTo(0,y);
    for(let px=0;px<=64;px+=8) x.lineTo(px,y+Math.sin(px/8)*2);
    x.lineTo(64,y+4); x.lineTo(0,y+4); x.closePath(); x.fill();
  }
  for(let i=0;i<70;i++){
    x.fillStyle=i%2?'#f2cb72':'#7a5014';
    x.fillRect(Math.floor(Math.random()*64),Math.floor(Math.random()*64),2,2);
  }
  const t=new THREE.CanvasTexture(c); t.magFilter=THREE.NearestFilter; t.wrapS=t.wrapT=THREE.RepeatWrapping; return t;
}
let _sandTex=null;
function makeQuicksand(){
  if(!_sandTex) _sandTex=keep(sandTexture());
  const g=new THREE.Group();
  const body=new THREE.Mesh(geo('BoxGeometry',1,0.92,1.8),new THREE.MeshLambertMaterial({color:0xffffff,map:_sandTex,emissive:0x2b1b05}));
  body.position.y=0.46; g.add(body);
  const surf=new THREE.Mesh(geo('PlaneGeometry',1,1.6),new THREE.MeshBasicMaterial({color:0xf0c25d,transparent:true,opacity:0.7,side:THREE.DoubleSide}));
  surf.rotation.x=-Math.PI/2; surf.position.y=0.95; g.add(surf);
  g.userData.body=body; g.userData.surf=surf; g.userData.tex=_sandTex;
  return g;
}
function makeCheckpoint(){
  const g=new THREE.Group();
  const post=new THREE.Mesh(geo('BoxGeometry',0.14,0.85,0.14),mat('MeshLambertMaterial',{color:0x6a6e82})); post.position.y=0.42; g.add(post);
  const bowl=new THREE.Mesh(geo('CylinderGeometry',0.24,0.12,0.16,8),mat('MeshPhongMaterial',{color:0x4a4a5e})); bowl.position.y=0.88; g.add(bowl);
  const flameM=new THREE.MeshBasicMaterial({color:0x555566});
  const flame=new THREE.Mesh(geo('ConeGeometry',0.16,0.44,7),flameM); flame.position.y=1.12; g.add(flame);
  g.userData.flame=flame; g.userData.flameMat=flameM;
  return g;
}
function makeSwitch(){
  const g=new THREE.Group();
  const base=new THREE.Mesh(geo('BoxGeometry',0.46,0.14,0.34),mat('MeshLambertMaterial',{color:0x4e5266})); base.position.y=0.07; g.add(base);
  const arm=new THREE.Group(); arm.position.set(0,0.14,0);
  const rod=new THREE.Mesh(geo('BoxGeometry',0.08,0.58,0.08),mat('MeshLambertMaterial',{color:0xc9ceda})); rod.position.y=0.29; arm.add(rod);
  const knobM=new THREE.MeshBasicMaterial({color:0xff4b3a});
  const knob=new THREE.Mesh(geo('SphereGeometry',0.12,10,8),knobM); knob.position.y=0.58; arm.add(knob);
  arm.rotation.z=0.45; g.add(arm);
  g.userData.arm=arm; g.userData.knobMat=knobM;
  return g;
}
function makeGate(){
  const g=new THREE.Group();
  const gm=new THREE.MeshPhongMaterial({color:0xd98a2b,emissive:0x552200,shininess:80,transparent:true,opacity:0.95});
  const frame=new THREE.Mesh(geo('BoxGeometry',0.82,1.0,0.28),gm); frame.position.y=0.5; g.add(frame);
  [-0.22,0,0.22].forEach(x=>{ const bar=new THREE.Mesh(geo('BoxGeometry',0.08,1.0,0.34),mat('MeshLambertMaterial',{color:0x2a1808})); bar.position.set(x,0.5,0); g.add(bar); });
  g.userData.mat=gm;
  return g;
}
function makeSpring(){
  const g=new THREE.Group();
  const coil=new THREE.Mesh(geo('CylinderGeometry',0.28,0.32,0.24,10),mat('MeshPhongMaterial',{color:0xc9ceda,shininess:100})); coil.position.y=0.12; g.add(coil);
  const cap=new THREE.Mesh(geo('CylinderGeometry',0.42,0.38,0.16,12),mat('MeshPhongMaterial',{color:0xff4b6e,emissive:0x661224,shininess:90})); cap.position.y=0.3; g.add(cap);
  g.userData.cap=cap;
  return g;
}
function solidAt(cx,cy){
  const r=H-1-cy;
  if(cx<0||cx>=W||r<0||r>=H) return true;
  if(solidGrid[r][cx]) return true;
  for(const cr of crumbles) if(!cr.gone && cr.cx===cx && cr.cy===cy) return true;
  if(!gatesOpen) for(const gt of gates) if(gt.cx===cx && gt.cy===cy) return true;
  return false;
}
function quicksandAt(cx,cy){
  for(const q of quicksands) if(q.cx===cx && q.cy===cy) return q;
  return null;
}
function onQuicksand(){
  const cy=Math.floor(P.y-0.08);
  return !!(quicksandAt(Math.floor(P.x-0.18),cy)||quicksandAt(Math.floor(P.x+0.18),cy));
}
function ladderAt(cx,cy){
  const r=H-1-cy;
  if(cx<0||cx>=W||r<0||r>=H) return false;
  return !!(ladderGrid[r]&&ladderGrid[r][cx]);
}
function onLadder(){
  return ladderAt(Math.floor(P.x),Math.floor(P.y+0.15))||ladderAt(Math.floor(P.x),Math.floor(P.y+0.85));
}

/* free the GPU memory of a removed level: every geometry, material and texture once */
const TILE_MAT=keep(new THREE.MeshLambertMaterial({map:brickTexture('#884422','#331100')}));
const BACK_MAT=keep(new THREE.MeshLambertMaterial({map:brickTexture('#884422','#331100')}));
const DUST_MAT=keep(new THREE.PointsMaterial({color:0xffffff,size:0.07,transparent:true,opacity:0.45}));
function disposeGroup(g){
  const seen=new Set();
  g.traverse(o=>{
    if(o.geometry&&!kept(o.geometry)&&!seen.has(o.geometry)){ seen.add(o.geometry); o.geometry.dispose(); }
    const mats=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);
    for(const m of mats){ if(seen.has(m)||kept(m)) continue; seen.add(m);
      if(m.map&&!seen.has(m.map)){ seen.add(m.map); m.map.dispose(); } m.dispose(); }
  });
}
/* How far a monster may roam from where it was placed: its own section only.
   Spiders stay on safe floor (no hazards, no gaps, no low tunnels); UFOs stay where the space above and below is open. */
function patrolRange(rows,r,c,kind){
  const Wd=rows[0].length, Hd=rows.length, at=(rr,cc)=>rr<0||rr>=Hd||cc<0||cc>=Wd?'#':rows[rr][cc];
  if(kind==='spider'){
    const ok=cc=>at(r,cc)!=='#'&&at(r,cc)!=='K'&&!'^~w'.includes(at(r,cc))&&at(r+1,cc)==='#'&&at(r-1,cc)!=='#'&&at(r-2,cc)!=='#';
    let a=c,b=c; while(a-1>=c-6&&ok(a-1)) a--; while(b+1<=c+6&&ok(b+1)) b++;
    const edge=cc=>at(r+1,cc)!=='#'||'^~w'.includes(at(r,cc));    /* a gap or hazard next to the stretch: leave the landing tile free */
    if(edge(a-1)&&a<c) a++; if(edge(b+1)&&b>c) b--;
    return [a,b];
  }
  let guard=false; for(let dr=1;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) if(at(r+dr,c+dc)==='T') guard=true;   /* trophy guard stays close */
  const reach=guard?2:5, open=cc=>(guard||at(r-1,cc)!=='#')&&at(r,cc)!=='#'&&at(r+1,cc)!=='#';
  let a=c,b=c; while(a-1>=c-reach&&open(a-1)) a--; while(b+1<=c+reach&&open(b+1)) b++;
  const amp=guard?0.2:(open(c)&&at(r-1,c)!=='#'?0.9:0.25);
  return [a,b,amp];
}
function loadLevel(n,custom){
  lvlIdx=n; const L=custom||ensureLevel(n), rows=L.grid; H=rows.length; W=rows[0].length;
  clearEnemyShots();                                  /* free shots/beams first, so disposeGroup never frees them twice */
  if(levelGroup){ scene.remove(levelGroup); disposeGroup(levelGroup); }
  levelGroup=new THREE.Group(); scene.add(levelGroup);
  const th=L.theme;
  scene.background=new THREE.Color(th.bg); scene.fog=new THREE.Fog(th.bg,22,60);
  ambient.color.setHex(th.amb); keyLight.color.setHex(th.key);
  doorLight.intensity=0; solidGrid=[]; ladderGrid=[]; items=[]; hazards=[]; enemies=[]; bullets=[]; warps=[]; platforms=[]; crumbles=[]; secretWalls=[]; quicksands=[]; checkpoints=[]; switches=[]; gates=[]; springs=[]; gatesOpen=false; checkpointPos=null; activeBoss=null; door=null; hasTrophy=false; doorMsgCd=0; levelTime=0;
  /* tiles */
  const tiles=[];
  for(let r=0;r<H;r++){ solidGrid.push([]); ladderGrid.push([]); for(let c=0;c<W;c++){ const ch=rows[r][c]; const s=ch==='#'||ch==='Q'; solidGrid[r].push(s); ladderGrid[r].push(ch==='L'); if(ch==='#') tiles.push([c,H-1-r]); } }
  for(let r=-4;r<H+4;r++) for(let c=-4;c<W+4;c++){ if(c<0||c>=W||r<0||r>=H) tiles.push([c,H-1-r]); }
  if(TILE_MAT.map) TILE_MAT.map.dispose(); TILE_MAT.map=brickTexture(th.brick,th.mortar);
  const inst=new THREE.InstancedMesh(geo('BoxGeometry',1,1,2),TILE_MAT,tiles.length);
  const d=new THREE.Object3D(), col=new THREE.Color();
  tiles.forEach((t,i)=>{ d.position.set(t[0]+0.5,t[1]+0.5,0); d.updateMatrix(); inst.setMatrixAt(i,d.matrix);
    const s=0.82+Math.random()*0.3; col.setRGB(s,s,s); inst.setColorAt(i,col); });
  inst.instanceMatrix.needsUpdate=true; if(inst.instanceColor) inst.instanceColor.needsUpdate=true;
  inst.frustumCulled=false; levelGroup.add(inst);
  /* back wall */
  if(BACK_MAT.map) BACK_MAT.map.dispose(); BACK_MAT.map=brickTexture(th.brick,th.mortar); BACK_MAT.map.repeat.set((W+16)/2,(H+10)/2); BACK_MAT.color.setHex(th.back);
  const back=new THREE.Mesh(new THREE.PlaneGeometry(W+16,H+10),BACK_MAT);
  back.position.set(W/2,H/2,-1.0); levelGroup.add(back);
  /* ambient biome dust / blowing desert sand */
  dustSand=!!th.sand;
  const dCount=dustSand?220:140;
  const pg=new THREE.BufferGeometry(), pv=[];
  for(let i=0;i<dCount;i++) pv.push(Math.random()*W,Math.random()*H,-0.8+Math.random()*3.8);
  pg.setAttribute('position',new THREE.Float32BufferAttribute(pv,3));
  DUST_MAT.color.setHex(th.dust||(dustSand?0xffd27a:0xffffff));
  DUST_MAT.size=dustSand?0.11:0.075;
  DUST_MAT.opacity=dustSand?0.62:0.48;
  dustPts=new THREE.Points(pg,DUST_MAT);
  levelGroup.add(dustPts);
  /* entities */
  for(let r=0;r<H;r++) for(let c=0;c<W;c++){
    const ch=rows[r][c], y0=H-1-r, cx=c+0.5;
    if(ch==='S'){ startPos={x:cx,y:y0}; }
    else if(ch==='L'){ const m=makeLadder(); m.position.set(cx,y0,0); levelGroup.add(m); }
    else if(ch==='H'){
      /* secret wall: shimmer subtly, and fade open to 22% opacity as the hero steps close / walks through */
      const hm=new THREE.Mesh(geo('BoxGeometry',1,1,1.88),new THREE.MeshLambertMaterial({color:0xffe8c8,map:TILE_MAT.map,transparent:true,opacity:0.74,emissive:0x2a183f}));
      hm.position.set(cx,y0+0.5,0); levelGroup.add(hm);
      secretWalls.push({m:hm,cx,cy:y0+0.5,ph:c*0.7+r*1.1});
    }
    else if(ch==='V'){ const m=makeWarp(); m.position.set(cx,y0,0); levelGroup.add(m); warps.push({x:cx,y:y0,m,used:false}); }
    else if(ch==='M'){
      const m=new THREE.Mesh(geo('BoxGeometry',1.6,0.38,1.5),mat('MeshPhongMaterial',{color:0x7f8ca8,emissive:0x1e283b,shininess:80}));
      m.position.set(cx,y0+0.8,0); levelGroup.add(m);
      platforms.push({m,x0:cx,x:cx,y:y0+0.8,px:cx,dx:0,w:1.6,h:0.38,amp:1.6,spd:1.5*(L.speed||1),ph:Math.random()*6});
    }
    else if(ch==='I'){
      const m=makeCheckpoint(); m.position.set(cx,y0,0); levelGroup.add(m);
      checkpoints.push({m,x:cx,y:y0,lit:false});
    }
    else if(ch==='Y'){
      const m=makeSwitch(); m.position.set(cx,y0,0); levelGroup.add(m);
      switches.push({m,x:cx,y:y0,on:false});
    }
    else if(ch==='Z'){
      const m=makeGate(); m.position.set(cx,y0,0); levelGroup.add(m);
      gates.push({m,cx:c,cy:y0,y0});
    }
    else if(ch==='='){
      const m=makeSpring(); m.position.set(cx,y0,0); levelGroup.add(m);
      springs.push({m,x:cx,y:y0,bounceT:0});
    }
    else if(ch==='Q'){
      const m=makeQuicksand(); m.position.set(cx,y0,0); levelGroup.add(m);
      quicksands.push({m,cx:c,cy:y0,x:cx,y:y0,ph:c*0.9+r*0.5});
    }
    else if(ch==='C'){
      const m=new THREE.Mesh(geo('BoxGeometry',1,1,1.7),new THREE.MeshLambertMaterial({color:0xb89668,emissive:0x221608}));
      m.position.set(cx,y0+0.5,0); levelGroup.add(m);
      crumbles.push({m,cx:c,cy:y0,x0:cx,y0:y0+0.5,t:0,state:'solid',respawnT:0});
    }
    else if(ch==='X'){
      const m=makeBoss(); m.position.set(cx,y0,0); levelGroup.add(m);
      const maxHp=5+Math.floor(Math.max(0,n-15)/15);
      const b={kind:'boss',m,x0:cx,y0:y0,x:cx,y:y0,xmin:Math.max(1.5,cx-5.5),xmax:Math.min(W-4.5,cx+5.5),dir:-1,sp:2.2*(L.speed||1),w:1.1,h:1.45,hp:maxHp,maxHp,fireT:1.8,warn:0,hopT:2.8,vy:0,alive:true,ph:0};
      enemies.push(b); activeBoss=b;
    }
    else if(ITEMDEF[ch]){ const m=makeItemMesh(ch); m.position.set(cx,y0+(('GRO'.indexOf(ch)>=0)?0.5:0.02),0); levelGroup.add(m);
      items.push({ch,m,baseY:m.position.y,x:cx,y:y0+0.5,r:ITEMDEF[ch].r,pts:ITEMDEF[ch].pts,taken:false,ph:Math.random()*6}); }
    else if(ch==='^'){ const m=makeFire(); m.position.set(cx,y0,0); levelGroup.add(m);
      hazards.push({x0:c+0.18,x1:c+0.82,y0:y0,y1:y0+0.75,m,kind:'fire',ph:Math.random()*6}); }
    else if(ch==='w'){ const m=makeWeeds(); m.position.set(cx,y0,0); levelGroup.add(m);
      hazards.push({x0:c+0.1,x1:c+0.9,y0:y0,y1:y0+0.7,m,kind:'weed',ph:Math.random()*6}); }
    else if(ch==='~'){
      const h={x0:c+0.05,x1:c+0.95,y0:y0,y1:y0+0.8,m:null,kind:'water',ph:Math.random()*6};
      if(c===0||rows[r][c-1]!=='~'){                       /* first tile of a pool builds the mesh for the whole pool */
        let n=1; while(c+n<W&&rows[r][c+n]==='~') n++;
        const wm=mat('MeshPhongMaterial',{color:0x2a8cff,transparent:true,opacity:0.72,emissive:0x0a2a66,shininess:120});   /* one shared water material */
        if(n===1){ h.m=new THREE.Mesh(geo('BoxGeometry',1,0.8,1.4),wm); h.m.position.set(cx,y0+0.4,0.2); }
        else {                                             /* a pool of 2+ tiles gets rolling waves on its surface */
          h.m=new THREE.Mesh(new THREE.BoxGeometry(n,0.8,1.4,n*6,1,1),wm); h.m.position.set(c+n/2,y0+0.4,0.2);
          const pos=h.m.geometry.attributes&&h.m.geometry.attributes.position;
          if(pos){ const top=[]; for(let i=0;i<pos.count;i++) if(pos.getY(i)>0.39) top.push(i); h.wave={pos,top}; }
        }
        levelGroup.add(h.m);
      }
      hazards.push(h); }
    else if(ch==='D'){ const m=makeDoor(); m.position.set(cx,y0,0); levelGroup.add(m); door={x:cx,y:y0,m,open:false}; doorLight.position.set(cx,y0+1.2,1.2); }
    else if(ch==='E'){ const m=makeSpider(); m.position.set(cx,y0,0); levelGroup.add(m);
      const [a,b]=patrolRange(rows,r,c,'spider');
      enemies.push({kind:'spider',m,x0:cx,y0:y0,x:cx,y:y0,xmin:a+0.4,xmax:b+0.6,dir:Math.random()<.5?-1:1,sp:1.9*(L.speed||1),w:0.7,h:0.6,alive:true,ph:Math.random()*6}); }
    else if(ch==='U'){ const m=makeUfo(); levelGroup.add(m);
      const [a,b,amp]=patrolRange(rows,r,c,'ufo');
      enemies.push({kind:'ufo',m,x0:cx,y0:y0+0.5,x:cx,y:y0+0.5,xmin:a+0.5,xmax:b+0.5,amp,dir:Math.random()<.5?-1:1,sp:2.3*(L.speed||1),w:0.85,h:0.4,alive:true,ph:Math.random()*6,
        fireEvery:L.ufoFire?[5,10]:0, fireT:2+Math.random()*4, beam:null}); }
    else if(ch==='B'){ const m=makeBat(); levelGroup.add(m);
      enemies.push({kind:'bat',m,x0:cx,y0:y0+0.2,x:cx,y:y0+0.2,hx:cx,hy:y0+0.2,mode:'idle',cd:1,warn:0,tx:0,ty:0,dir:1,sp:6*(L.speed||1),w:0.6,h:0.45,alive:true,ph:Math.random()*6}); }
    else if(ch==='K'){ const m=makeTotem(); m.position.set(cx,y0,0); levelGroup.add(m);
      enemies.push({kind:'totem',m,x0:cx,y0:y0,x:cx,y:y0,dir:1,sp:0,w:0.6,h:1.05,hp:2,warn:0,fireT:1.5+Math.random()*2,alive:true,ph:0}); }
    else if(ch==='F'){ const m=makeWisp(); levelGroup.add(m);
      const [a,b,amp]=patrolRange(rows,r,c,'ufo');
      enemies.push({kind:'wisp',m,x0:cx,y0:y0+0.2,x:cx,y:y0+0.2,xmin:Math.max(a+0.5,cx-3),xmax:Math.min(b+0.5,cx+3),amp:Math.min(amp,0.35),dir:Math.random()<.5?-1:1,sp:1.2*(L.speed||1),w:0.6,h:0.6,warn:0,fireT:2+Math.random()*3,alive:true,ph:Math.random()*6}); }
  }
  levelStartScore=score;
  if(!custom||custom.grid!==INTER_GRID){ deathsThisLevel=0; gemsInLevel=items.filter(i=>'GRO'.includes(i.ch)).length; }
  combo.n=0; combo.t=0;
  resetPlayer(true);
  updateHud();
  if(typeof renderer.compile==='function') renderer.compile(scene,camera);   /* build any new shaders now, not mid-play */
}

function resetPlayer(full){
  const sp=(!full&&checkpointPos)?checkpointPos:startPos;
  P.x=sp.x; P.y=sp.y; P.vx=P.vy=0; P.safeT=full?0.8:2.0; P.respawnSafe=!full; P.jumpScale=1; P.fireHeld=false; P.jetHeld=false; P.slowT=0; P.sinkT=0; P.sandSfxCd=0; P.stepDustCd=0; P.face=1; P.onGround=false; P.coyote=0; P.jbuf=0; P.fireCd=0; P.shootT=0; P.jetting=false; P.jetOn=false; P.climbing=false;
  if(full){ P.fuel=0; P.gun=false; P.ammo=0; P.hadJet=false; hero.jet.visible=false; hero.gun.visible=false; hero.flame.visible=hero.flame2.visible=false; }
  hero.root.visible=true; hero.root.rotation.set(0,Math.PI/2-0.45,0); hero.yaw=Math.PI/2-0.45;
  camSnap=true;
}
function restartLevel(){
  /* Classic-style: keep score, collected gems, trophy, gun and jetpack; only the hero and living monsters reset */
  bullets.forEach(b=>freeMesh(b.m)); bullets=[]; clearEnemyShots();
  for(const cr of crumbles){ cr.state='solid'; cr.gone=false; cr.t=0; cr.respawnT=0; cr.m.visible=true; cr.m.position.set(cr.x0,cr.y0,0); }
  enemies.forEach(e=>{ if(e.alive){e.x=e.x0;e.y=e.y0;e.fireT=e.kind==='boss'?1.8:5+Math.random()*5; if(e.kind==='bat'){ e.mode='idle'; e.hx=e.x0; e.hy=e.y0; e.cd=1.5; } e.warn=0; if(e.kind==='totem') e.hp=2; if(e.kind==='boss'){ e.hp=e.maxHp; e.vy=0; } } }); /* killed monsters stay dead */
  resetPlayer(false);
  if(P.hadJet){ P.fuel=FUEL_MAX; hero.jet.visible=true; }
  if(P.gun) P.ammo=Math.max(P.ammo,6);              /* never stuck without bullets after a death */   /* a found jetpack is refuelled on respawn, so a wasted tank can never trap you */
  hideOverlay(); updateHud(); toast('TRY AGAIN!',1200); enterPlay();
}
/* Between levels: the hero walks through a short torch-lit tunnel (in the next level's colours) and picks up bonus gems. */
const INTER_GRID=(()=>{ const W=34, rows=[];
  for(let r=0;r<12;r++){ let row='';
    for(let c=0;c<W;c++) row+= r<=4||r===11 ? '#' : (r===10&&c===2 ? 'S' : (r===10&&c>=7&&c<=25&&c%3===1&&c!==16 ? 'G' : (r===8&&c===16 ? 'O' : '.')));
    rows.push(row); }
  return rows; })();
let interNext=-1, interT=0, interJumped=false;
/* combo: kills and gems within 2 s of each other build x2, x3, x4 */
const combo={n:0,t:0};
function comboPoints(base){ if(combo.t>0) combo.n=Math.min(3,combo.n+1); else combo.n=0; combo.t=2; return base*(1+combo.n); }
let deathsThisLevel=0, gemsInLevel=0;
function startInterlude(next){
  const nextL=ensureLevel(next);
  interNext=next; interT=0; interJumped=false;
  loadLevel(lvlIdx,{name:'',theme:nextL.theme,grid:INTER_GRID});
  state='interlude'; updateHud();
  const bonus=next===CAMPAIGN_LEN?'<br><span style="color:#6ef0ff">50 CAVES CLEARED! ENTERING ENDLESS MODE!</span>':'';
  toast('LEVEL '+(next)+' CLEAR!'+bonus+'<br>NEXT: LEVEL '+(next+1)+' - '+nextL.name,3200);
}
function updateInterlude(dt){
  interT+=dt;
  input.left=input.fire=false; input.right=true; input.jump=interJumped&&P.vy>0;   /* hold the hop: a full jump reaches the ring */
  if(!interJumped&&P.x>13.2){ interJumped=true; P.jbuf=0.12; }      /* a hop for the ring */
  updatePlayer(dt); checkItems();
  if(interT>3.8||P.x>INTER_GRID[0].length-3) endInterlude();
}
function endInterlude(){
  Object.keys(input).forEach(k=>input[k]=false); const next=interNext; interNext=-1;
  const nextL=ensureLevel(next);
  loadLevel(next); enterPlay(); padSync();             /* fingers still on the pad keep working */ toast('LEVEL '+(next+1)+'<br>'+nextL.name,2200);
}
/* back to play after an animation; a pause asked for during the animation happens now */
function enterPlay(){ state='play'; if(pauseRequested){ pauseRequested=false; pauseGame(); } }
function requestPause(){ if(state==='play'||state==='interlude') pauseGame(); else if(state==='dying'||state==='clear'){ pauseRequested=true; toast('PAUSING...',900); } }

function startGame(n){
  n=n||0; const L=ensureLevel(n); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); initAudio(); customMode=false; dailyMode=false; pauseRequested=false; score=0; lives=3; nextLifeScore=LIFE_STEP; loadLevel(n); state='play'; hideOverlay(); toast('LEVEL '+(n+1)+'<br>'+L.name,2200);
}
function startDaily(){
  const d=new Date(), key=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
  const floors=(key%2===0)?5:4;
  const L=buildTowerLevel(12+(key%35),floors,key);
  L.name='DAILY TOWER ('+d.toISOString().slice(0,10)+')';
  if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
  initAudio(); customMode=false; dailyMode=true; pauseRequested=false; score=0; lives=3; nextLifeScore=LIFE_STEP;
  loadLevel(0,L); state='play'; hideOverlay(); toast(L.name+'<br>CLIMB '+floors+' FLOORS!',2400);
}

/* ============================== GAMEPLAY ============================== */
function die(){
  if(state!=='play') return;
  state='dying'; dieT=0; lives--; P.jetting=false; deathsThisLevel++; combo.n=0; combo.t=0; feel(0.32,0.35,0.1,[60,40,60]); P.vy=9; P.vx=0; SFX.die();
  spawn(P.x,P.y+0.8,0xff4040,18,6); spawn(P.x,P.y+0.8,0xffd23f,10,5);
  updateHud();
}
function overlap(ax0,ay0,ax1,ay1,bx0,by0,bx1,by1){ return ax0<bx1&&ax1>bx0&&ay0<by1&&ay1>by0; }

function moveX(dx){
  P.x+=dx;
  const y0=Math.floor(P.y+0.01), y1=Math.floor(P.y+P.h-0.01);
  if(dx>0){ const c=Math.floor(P.x+P.hw); for(let y=y0;y<=y1;y++) if(solidAt(c,y)){ P.x=c-P.hw-0.0001; P.vx=0; break; } }
  else if(dx<0){ const c=Math.floor(P.x-P.hw); for(let y=y0;y<=y1;y++) if(solidAt(c,y)){ P.x=c+1+P.hw+0.0001; P.vx=0; break; } }
}
function moveY(dy){
  P.y+=dy; P.onGround=false;
  const x0=Math.floor(P.x-P.hw+0.01), x1=Math.floor(P.x+P.hw-0.01);
  if(dy<=0){ const cy=Math.floor(P.y-0.002); for(let x=x0;x<=x1;x++) if(solidAt(x,cy)){ P.y=cy+1; P.vy=0; P.onGround=true; break; } }
  else { const cy=Math.floor(P.y+P.h); for(let x=x0;x<=x1;x++) if(solidAt(x,cy)){ P.y=cy-P.h-0.0001; P.vy=0; break; } }
}

function updatePlatforms(dt){
  for(const pl of platforms){
    pl.px=pl.x;
    pl.x=pl.x0+Math.sin(time*pl.spd+pl.ph)*pl.amp;
    pl.dx=pl.x-pl.px;
    pl.m.position.x=pl.x;
  }
}
function updateCrumble(dt){
  for(const cr of crumbles){
    if(cr.state==='solid'){
      const onTop=P.onGround&&Math.abs(P.y-(cr.cy+1))<0.08&&P.x+P.hw>cr.cx&&P.x-P.hw<cr.cx+1;
      if(onTop){ cr.state='shake'; cr.t=0.55; SFX.crumble(); }
    } else if(cr.state==='shake'){
      cr.t-=dt;
      cr.m.position.x=cr.x0+Math.sin(time*65)*0.07;
      cr.m.position.y=cr.y0-0.06*(1-cr.t/0.55);
      if(cr.t<=0){ cr.state='gone'; cr.gone=true; cr.respawnT=3.5; cr.m.visible=false; spawn(cr.x0,cr.y0,0xb89668,10,3.5); }
    } else {
      cr.respawnT-=dt;
      if(cr.respawnT<=0){ cr.state='solid'; cr.gone=false; cr.m.visible=true; cr.m.position.set(cr.x0,cr.y0,0); }
    }
  }
}
function checkWarps(){
  for(const w of warps){
    if(w.used) continue;
    if(overlap(P.x-0.25,P.y,P.x+0.25,P.y+1.4,w.x-0.4,w.y,w.x+0.4,w.y+1.4)){
      w.used=true; SFX.warp(); spawn(w.x,w.y+0.7,0x9b5cff,24,6); addScore(500);
      if(customMode){
        if(door){ P.x=door.x; P.y=door.y+0.1; P.vx=P.vy=0; camSnap=true; toast('WARP ZONE! +500',1800); }
        return;
      }
      const jumpTo=Math.min(998,lvlIdx+2);
      if(jumpTo>lvlIdx){
        const D=Store.data; D.unlocked=Math.max(D.unlocked,jumpTo+1); recordProgress(false);
        const jl=ensureLevel(jumpTo);
        state='interlude'; interNext=jumpTo; interT=0; interJumped=false;
        loadLevel(lvlIdx,{name:'',theme:jl.theme,grid:INTER_GRID});
        state='interlude'; updateHud();
        toast('SECRET WARP ZONE! +500<br>SKIPPING TO LEVEL '+(jumpTo+1),2800);
      } else toast('WARP BONUS! +500',1600);
      return;
    }
  }
}
const RUN=6.6, JUMP=13.8, GRAV=38, FUEL_MAX=7.5, JET_UP=5.4, JET_SIDE=6.2, STEP=1/120, SINK_TIME=2.5;
function updatePlayer(dt){
  const dir=(input.right?1:0)-(input.left?1:0);
  const slow=P.slowT>0; P.slowT-=dt; if(slow&&Math.random()<dt*10) spawn(P.x,P.y+0.6+Math.random()*0.8,0xbff0ff,1,1.2);
  const inSand=P.onGround&&!P.jetOn&&!P.climbing&&onQuicksand();
  if(inSand){
    const prevSink=P.sinkT;
    P.sinkT+=dt;
    P.sandSfxCd-=dt;
    if(prevSink<0.1) toast('QUICKSAND! JUMP OUT!',1100);
    if(P.sandSfxCd<=0){ P.sandSfxCd=0.35; SFX.sand(); spawn(P.x,P.y+0.08,0xe0b254,3,1.8); }
    if(P.sinkT>=SINK_TIME){ toast('SWALLOWED BY QUICKSAND!',1800); spawn(P.x,P.y+0.4,0xd9a441,22,4.5); die(); return; }
  } else {
    P.sinkT=Math.max(0,P.sinkT-dt*2.5);
  }
  const sinkFrac=Math.min(1,P.sinkT/SINK_TIME);
  const sandSpd=inSand?(0.55-0.28*sinkFrac):1;
  const sandJump=inSand?(0.78-0.22*sinkFrac):1;
  const wasGround=P.onGround, prevVy=P.vy;
  /* dedicated jetpack toggle (Shift / Q / #bJet) */
  if(input.jet && !P.jetHeld){
    P.jetHeld=true;
    if(P.fuel>0){ P.jetOn=!P.jetOn; if(P.jetOn){ P.climbing=false; toast('JETPACK ON',650); } }
    else P.jetOn=false;
  }
  if(!input.jet) P.jetHeld=false;
  if(P.fuel<=0) P.jetOn=false;

  const lad=onLadder();
  if(lad && !P.jetOn && (input.jump||input.down)) P.climbing=true;
  if(!lad || P.jetOn) P.climbing=false;

  if(P.climbing){
    P.vx=dir*RUN*0.58*(slow?0.5:1);
    const vdir=(input.jump?1:0)-(input.down?1:0);
    P.vy=vdir*4.8*(slow?0.7:1);
    if(dir) P.face=dir;
    P.onGround=false; P.jetting=false;
    const steps=2, sdt=dt/steps;
    for(let i=0;i<steps;i++){ moveX(P.vx*sdt); moveY(P.vy*sdt); }
    /* gentle hop when climbing past the top rung so stepping onto an upper floor feels effortless */
    if(vdir>0 && !ladderAt(Math.floor(P.x),Math.floor(P.y+0.85))){ P.climbing=false; P.vy=4.8; }
  } else if(P.jetOn && P.fuel>0){
    const tx=dir*JET_SIDE*(slow?0.5:1);
    const acc=36;
    if(P.vx<tx) P.vx=Math.min(tx,P.vx+acc*dt); else if(P.vx>tx) P.vx=Math.max(tx,P.vx-acc*dt);
    if(dir) P.face=dir;
    const vdir=(input.jump?1:0)-(input.down?1:0);
    const ty=vdir===1?JET_UP:vdir===-1?-4.4:0.15;
    P.vy+=(ty-P.vy)*Math.min(1,dt*10);
    P.fuel-=dt*(vdir===0?0.65:1); P.jetting=true; P.onGround=false;
    if(P.fuel<=0){ P.fuel=0; P.jetOn=false; P.jetting=false; hero.jet.visible=false; toast('JETPACK EMPTY!',1200); SFX.no(); }
    const steps=3, sdt=dt/steps;
    for(let i=0;i<steps;i++){ moveX(P.vx*sdt); moveY(P.vy*sdt); }
  } else {
    const target=dir*RUN*(slow?0.5:1)*sandSpd, acc=P.onGround?70:42;
    if(P.vx<target) P.vx=Math.min(target,P.vx+acc*dt); else if(P.vx>target) P.vx=Math.max(target,P.vx-acc*dt);
    if(dir) P.face=dir;
    if(P.onGround) P.coyote=0.1;
    if(P.jbuf>0 && (P.onGround||P.coyote>0)){ P.vy=JUMP*(slow?0.8:1)*sandJump*(P.jumpScale||1); P.jbuf=0; P.coyote=0; P.onGround=false; P.jumpScale=1; SFX.jump(); if(inSand) spawn(P.x,P.y+0.05,0xe0b254,7,2.8); }
    P.jbuf-=dt; if(!P.onGround) P.coyote-=dt;
    P.jetting=false;
    P.vy-=GRAV*dt;
    if(!input.jump && P.vy>0) P.vy-=55*dt;
    if(P.vy<-22) P.vy=-22;
    const prevY=P.y;
    const steps=3, sdt=dt/steps;
    for(let i=0;i<steps;i++){ moveX(P.vx*sdt); moveY(P.vy*sdt); }
    /* landing & running sand/dust puffs */
    if(!wasGround&&P.onGround&&prevVy<-4.5){ spawn(P.x,P.y+0.06,dustSand||inSand?0xe0b254:0xc8bfa8,5,2.2); }
    P.stepDustCd-=dt;
    if(P.onGround&&Math.abs(P.vx)>3.2&&P.stepDustCd<=0){ P.stepDustCd=dustSand?0.11:0.2; spawn(P.x-P.face*0.2,P.y+0.06,dustSand?0xe0b254:0xc8bfa8,1,1.3); }
    /* ride moving platforms */
    for(const pl of platforms){
      const top=pl.y+pl.h/2;
      if(P.vy<=0 && prevY>=top-0.18 && P.y<=top+0.05 && P.x+P.hw>pl.x-pl.w/2 && P.x-P.hw<pl.x+pl.w/2){
        P.y=top; P.vy=0; P.onGround=true; P.x+=pl.dx;
      }
    }
  }
  P.fireCd-=dt; P.shootT-=dt; P.emptyCd-=dt;
  if(input.fire && !P.fireHeld && P.gun && P.fireCd<=0){ P.fireHeld=true; shoot(); }
  if(!input.fire) P.fireHeld=false;
}
function shoot(){
  if(P.ammo<=0){
    P.fireCd=0.3; SFX.no();
    if(P.emptyCd<=0){ toast('OUT OF AMMO!',1000); P.emptyCd=1.2; }
    return;
  }
  if(solidAt(Math.floor(P.x+P.face*0.7),Math.floor(P.y+0.95))){ P.fireCd=0.3; SFX.no(); return; }   /* muzzle inside a wall */
  P.ammo--; P.fireCd=0.32; P.shootT=0.18; SFX.shoot(); updateHud();
  const m=new THREE.Mesh(geo('SphereGeometry',0.075,8,6),mat('MeshBasicMaterial',{color:0xffd94a}));
  m.scale.x=2.4; m.position.set(P.x+P.face*0.7,P.y+0.95,0); levelGroup.add(m);
  bullets.push({m,x:P.x+P.face*0.7,y:P.y+0.95,vx:P.face*19,t:0});
  spawn(P.x+P.face*0.7,P.y+0.95,0xffc040,4,2.5);
  if(P.ammo===0) toast('LAST BULLET USED!<br>FIND AN AMMO BOX',1500);
}
function updateBullets(dt){
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i]; b.t+=dt;
    const n=Math.max(1,Math.ceil(Math.abs(b.vx*dt)/0.4)); let dead=b.t>0.65;       /* about one screen of range */
    for(let k=0;k<n&&!dead;k++){ b.x+=b.vx*dt/n; if(solidAt(Math.floor(b.x),Math.floor(b.y))) dead=true; }
    b.m.position.x=b.x;
    if(!dead) for(const e of enemies){
      if(e.alive && overlap(b.x-0.17,b.y-0.45,b.x+0.17,b.y+0.35,e.x-e.w/2,e.y,e.x+e.w/2,e.y+e.h)){
        dead=true; if(e.hp>1){ e.hp--; if(e.kind==='boss'){ SFX.bossHit(); spawn(b.x,b.y,0xffb830,12,4.5); feel(0.11,0.16,0.02,20); updateHud(); } else { SFX.hit(); spawn(b.x,b.y,0xffa040,8,3); feel(0.07,0.12,0,15); } break; }
        if(e.beam) removeBeam(e);
        const pts=comboPoints(MONSTER_PTS[e.kind]||100);
        e.alive=false; e.m.visible=false; addScore(pts); popScore(e.x,e.y+e.h+0.3,pts,combo.n);
        if(e.kind==='boss'){ activeBoss=null; SFX.win(); spawn(e.x,e.y+0.8,0xffb830,36,7); toast('BOSS DEFEATED! +'+pts,2400); }
        else { SFX.hit(); spawn(e.x,e.y+0.3,{ufo:0x6ef0ff,bat:0xff5060,totem:0xff9a40,wisp:0xbff0ff}[e.kind]||0xb06aff,14,5); }
        feel(0.14,0.18,0.05,25); updateHud(); break;
      }
    }
    if(dead){ freeMesh(b.m); bullets.splice(i,1); }
  }
}
function updateEnemies(dt){
  for(const e of enemies){
    if(!e.alive) continue;
    if(e.kind==='spider'||e.kind==='ufo'||e.kind==='wisp'){
      if(!e.beam&&!(e.warn>0)) e.x+=e.dir*e.sp*dt;
      if(e.x<e.xmin){ e.x=e.xmin; e.dir=1; } else if(e.x>e.xmax){ e.x=e.xmax; e.dir=-1; }
    }
    if(e.kind==='bat') updateBat(e,dt);
    else if(e.kind==='totem'){ if(P.safeT<=0) totemFire(e,dt); }
    else if(e.kind==='boss') updateBoss(e,dt);
    else if(e.kind==='wisp'){ e.y=e.y0+Math.sin(time*3+e.ph)*e.amp; if(P.safeT<=0) wispFire(e,dt); }
    else if(e.kind==='spider'){
      for(const o of enemies) if(o!==e&&o.alive&&o.kind==='spider'&&Math.abs(o.y-e.y)<0.5&&Math.abs(o.x-e.x)<0.75&&Math.sign(o.x-e.x)===e.dir){ e.dir*=-1; break; }
    } else {
      if(!e.beam) e.y=e.y0+Math.sin(time*2.2+e.ph)*e.amp;
      if(e.fireEvery&&P.safeT<=0) ufoFire(e,dt);
    }
    if(overlap(P.x-0.2,P.y+0.1,P.x+0.2,P.y+1.4,e.x-e.w/2+0.08,e.y+0.05,e.x+e.w/2-0.08,e.y+e.h)){
      if(e.kind==='wisp'){ if(P.slowT<=0){ toast('CHILLED! SLOWED DOWN',1200); spawn(P.x,P.y+0.8,0xbff0ff,12,3); } P.slowT=3; continue; }
      /* head-stomp on spiders when falling from above */
      if(e.kind==='spider' && P.vy<-1.2 && P.y>e.y+e.h*0.3){
        const pts=comboPoints(MONSTER_PTS.spider||100);
        e.alive=false; e.m.visible=false; P.vy=11.5; P.onGround=false;
        addScore(pts); popScore(e.x,e.y+e.h+0.3,pts,combo.n);
        SFX.stomp(); feel(0.1,0.14,0.04,20); spawn(e.x,e.y+0.3,0xb06aff,14,4.5); updateHud(); continue;
      }
      /* true respawn contact immunity after a death */
      if(P.safeT>0 && P.respawnSafe) continue;
      die(); return; }
  }
}
/* UFO laser: every 5-10 s a UFO stops, locks onto the spot where the hero is right now and shows a thin aiming line.
   The line does not follow the hero. 0.8 s later the laser fires along that same line; step out of it to stay alive. */
let eshots=[];        /* active aiming lines / laser beams */
const LASER_AIM=0.8, LASER_ON=0.25;
function laserEnd(x0,y0,tx,ty){                       /* the line runs through the target until it meets a brick */
  const dx=tx-x0, dy=ty-y0, len=Math.hypot(dx,dy)||1, ux=dx/len, uy=dy/len;
  let x=x0, y=y0; for(let d=0;d<16;d+=0.1){ x=x0+ux*d; y=y0+uy*d; if(solidAt(Math.floor(x),Math.floor(y))) break; }
  return [x,y];
}
function ufoFire(e,dt){
  if(e.beam) return;                                  /* busy aiming or firing */
  e.fireT-=dt;
  if(e.fireT<=0&&Math.abs(P.x-e.x)<10&&e.y>P.y+1){
    const tx=P.x, ty=P.y+0.75, [x1,y1]=laserEnd(e.x,e.y-0.2,tx,ty), x0=e.x, y0=e.y-0.2;
    const len=Math.hypot(x1-x0,y1-y0), m=new THREE.Mesh(geo('BoxGeometry',1,1,1),new THREE.MeshBasicMaterial({color:0xfff4c0,transparent:true,opacity:0.8,depthWrite:false}));
    m.scale.set(len,0.08,0.08); SFX.lock(); m.position.set((x0+x1)/2,(y0+y1)/2,0.15); m.rotation.z=Math.atan2(y1-y0,x1-x0); levelGroup.add(m);
    e.beam={m,x0,y0,x1,y1,t:0,on:false}; eshots.push(e.beam);
    e.fireT=e.fireEvery[0]+Math.random()*(e.fireEvery[1]-e.fireEvery[0]);
  }
}
/* Cinder Bat: when the hero passes below, it locks onto that spot, dives at it, then flies home. */
function updateBat(e,dt){
  e.cd-=dt;
  if(e.mode==='idle'){
    e.x=e.hx+Math.sin(time*1.5+e.ph)*0.4; e.y=e.hy+Math.sin(time*3+e.ph)*0.12;
    if(e.cd<=0&&P.safeT<=0&&Math.abs(P.x-e.x)<4.5&&P.y<e.y-0.5){ e.mode='dive'; e.tx=P.x; e.ty=P.y+0.5; e.warn=0.35; SFX.batDive(); }
  } else if(e.mode==='dive'){
    if(e.warn>0){ e.warn-=dt; return; }
    const dx=e.tx-e.x, dy=e.ty-e.y, d=Math.hypot(dx,dy);
    if(d<0.15){ e.mode='back'; return; }
    const st=Math.min(d,e.sp*dt), nx=e.x+dx/d*st, ny=e.y+dy/d*st;
    if(solidAt(Math.floor(nx),Math.floor(ny+0.2))) e.mode='back'; else { e.x=nx; e.y=ny; }
  } else {
    const dx=e.hx-e.x, dy=e.hy-e.y, d=Math.hypot(dx,dy);
    if(d<0.15){ e.mode='idle'; e.cd=2.5; return; }
    const st=Math.min(d,e.sp*0.55*dt); e.x+=dx/d*st; e.y+=dy/d*st;
  }
}
/* Projectiles fired by totems (fire: deadly) and wisps (frost: slows the hero for 3 s). */
let projs=[];
function addProj(x,y,vx,vy,kind){
  const m=new THREE.Mesh(geo('SphereGeometry',kind==='fire'?0.17:0.14,10,8),mat('MeshBasicMaterial',{color:kind==='fire'?0xff7020:0xbff0ff}));
  m.position.set(x,y,0.1); levelGroup.add(m); projs.push({m,x,y,vx,vy,t:0,kind});
}
function updateBoss(e,dt){
  e.x+=e.dir*e.sp*dt;
  if(e.x<e.xmin){ e.x=e.xmin; e.dir=1; } else if(e.x>e.xmax){ e.x=e.xmax; e.dir=-1; }
  e.hopT-=dt;
  if(e.hopT<=0&&e.y<=e.y0+0.02){ e.vy=9.5; e.hopT=2.4+Math.random()*1.4; SFX.bossHit(); }
  if(e.vy!==0||e.y>e.y0){ e.vy-=26*dt; e.y+=e.vy*dt; if(e.y<=e.y0){ e.y=e.y0; e.vy=0; feel(0.1,0.14,0,20); } }
  if(P.safeT<=0){
    if(e.warn>0){ e.warn-=dt;
      if(e.warn<=0){
        const d=Math.sign(P.x-e.x)||-1;
        addProj(e.x+d*0.6,e.y+0.75,d*6.8,0.0,'fire');
        addProj(e.x+d*0.6,e.y+0.75,d*5.8,2.2,'fire');
        SFX.totemFire();
      }
    } else {
      e.fireT-=dt;
      if(e.fireT<=0&&Math.abs(P.x-e.x)<12){ e.warn=0.55; e.fireT=2.2+Math.random()*0.9; }
    }
  }
}
function totemFire(e,dt){
  if(e.warn>0){ e.warn-=dt; e.m.userData.mouth.emissiveIntensity=1.2+Math.sin(time*40)*0.5;
    if(e.warn<=0){ e.m.userData.mouth.emissiveIntensity=0.3; const d=Math.sign(P.x-e.x)||1; addProj(e.x+d*0.45,e.y+0.75,d*6,0,'fire'); SFX.totemFire(); }
    return; }
  e.fireT-=dt;
  if(e.fireT<=0&&Math.abs(P.x-e.x)<10&&Math.abs(P.y-e.y)<3){ e.warn=0.5; e.fireT=3+Math.random(); }
}
function wispFire(e,dt){
  if(e.warn>0){ e.warn-=dt; e.m.userData.halo.scale.setScalar(1.4);
    if(e.warn<=0){ e.m.userData.halo.scale.setScalar(1); const tx=P.x, ty=P.y+0.75, dx=tx-e.x, dy=ty-(e.y+0.3), d=Math.hypot(dx,dy)||1; addProj(e.x,e.y+0.3,dx/d*5,dy/d*5,'frost'); SFX.wispCast(); }
    return; }
  e.fireT-=dt;
  if(e.fireT<=0&&Math.abs(P.x-e.x)<9){ e.warn=0.45; e.fireT=4+Math.random()*2; }
}
function updateEnemyShots(dt){
  for(let i=projs.length-1;i>=0;i--){
    const b=projs[i]; b.x+=b.vx*dt; b.y+=b.vy*dt; b.t+=dt; b.m.position.set(b.x,b.y,0.1);
    let dead=b.t>4||solidAt(Math.floor(b.x),Math.floor(b.y));
    if(!dead&&state==='play'&&overlap(P.x-0.22,P.y+0.1,P.x+0.22,P.y+1.4,b.x-0.15,b.y-0.15,b.x+0.15,b.y+0.15)){
      dead=true;
      if(b.kind==='fire') die();
      else { if(P.slowT<=0) toast('CHILLED! SLOWED DOWN',1200); P.slowT=3; spawn(P.x,P.y+0.8,0xbff0ff,12,3); }
    }
    if(dead){ spawn(b.x,b.y,b.kind==='fire'?0xff7020:0xbff0ff,5,2); freeMesh(b.m); projs.splice(i,1); }
  }
  for(const e of enemies){ const b=e.beam; if(!b) continue;
    b.t+=dt;
    if(!b.on&&b.t>=LASER_AIM){ b.on=true; b.m.material.opacity=0.95; b.m.material.color.setHex(0xff6040); b.m.scale.y=b.m.scale.z=0.16; SFX.shoot(); spawn(b.x1,b.y1,0xff5a2a,8,3); }
    else if(!b.on){ b.m.material.opacity=0.55+0.45*Math.abs(Math.sin(b.t*18)); b.m.material.color.setHex(Math.sin(b.t*18)>0?0xfff4c0:0xff4040); }
    if(b.on&&state==='play'){   /* does the fixed beam touch the hero? */
      for(let k=0;k<=20;k++){ const x=b.x0+(b.x1-b.x0)*k/20, y=b.y0+(b.y1-b.y0)*k/20;
        if(overlap(P.x-0.22,P.y+0.1,P.x+0.22,P.y+1.4,x-0.1,y-0.1,x+0.1,y+0.1)){ die(); break; } } }
    if(b.t>=LASER_AIM+LASER_ON||!e.alive){ removeBeam(e); }
  }
}
function removeBeam(e){ const b=e.beam; if(!b) return; freeMesh(b.m); eshots.splice(eshots.indexOf(b),1); e.beam=null; }
function clearEnemyShots(){ for(const e of enemies) if(e.beam) removeBeam(e); eshots=[];
  projs.forEach(b=>freeMesh(b.m)); projs=[]; }
function checkItems(){
  for(const it of items){
    if(it.taken) continue;
    if(overlap(P.x-0.25,P.y,P.x+0.25,P.y+1.5,it.x-it.r,it.y-it.r,it.x+it.r,it.y+it.r)){
      it.taken=true; it.m.visible=false;
      if('GRO'.includes(it.ch)&&state==='play'){ const pts=comboPoints(it.pts); addScore(pts); if(combo.n>0) popScore(it.x,it.y+0.6,pts,combo.n); }
      else addScore((it.ch==='J'&&P.hadJet)?0:it.pts);
      if(it.ch==='T'){ hasTrophy=true; SFX.trophy(); spawn(it.x,it.y+0.3,0xffd23f,30,7); toast('TROPHY!<br>NOW GO TO THE DOOR',2400); if(door){ door.open=true; door.m.userData.light.intensity=1.4; door.m.userData.panel.material.color.setHex(0x2fe06a); door.m.userData.panel.material.emissive.setHex(0x14803a);} }
      else if(it.ch==='J'){ P.fuel=FUEL_MAX; P.hadJet=true; P.jetOn=false; hero.jet.visible=true; SFX.power(); spawn(it.x,it.y,0xff9a2a,16,5); toast('JETPACK!<br>PRESS SHIFT / Q TO FLY',2400); }
      else if(it.ch==='P'){ P.gun=true; P.ammo=Math.min(12,P.ammo+6); hero.gun.visible=true; SFX.power(); spawn(it.x,it.y,0xcfd6e6,16,5); toast('REVOLVER!<br>6 BULLETS - PRESS X TO SHOOT',2400); }
      else if(it.ch==='A'){ P.ammo=Math.min(12,P.ammo+6); SFX.power(); spawn(it.x,it.y,0xd9a521,12,4); toast(P.gun?'+6 BULLETS':'AMMO FOUND - NEED A REVOLVER',1400); }
      else if(it.ch==='+'){ lives++; SFX.oneUp(); spawn(it.x,it.y+0.3,0x4dff8a,20,5); toast('1-UP!<br>EXTRA LIFE ('+lives+')',2200); }
      else if(it.ch==='O'){ SFX.ring(); spawn(it.x,it.y,0xffd23f,12,4); }
      else { SFX.gem(); spawn(it.x,it.y,it.ch==='R'?0xff4466:0x55c0ff,8,3.5); }
      updateHud();
    }
  }
}
function checkInteractables(dt){
  for(const cp of checkpoints){
    if(cp.lit) continue;
    if(overlap(P.x-0.3,P.y,P.x+0.3,P.y+1.4,cp.x-0.45,cp.y,cp.x+0.45,cp.y+1.5)){
      cp.lit=true; checkpointPos={x:cp.x,y:cp.y};
      cp.m.userData.flameMat.color.setHex(0x6ef0ff);
      SFX.checkpoint(); spawn(cp.x,cp.y+1.0,0x6ef0ff,18,4); toast('CHECKPOINT SAVED!',1600);
    }
  }
  for(const sw of switches){
    if(sw.on) continue;
    if(overlap(P.x-0.3,P.y,P.x+0.3,P.y+1.4,sw.x-0.45,sw.y,sw.x+0.45,sw.y+1.2)){
      sw.on=true; gatesOpen=true;
      sw.m.userData.arm.rotation.z=-0.45;
      sw.m.userData.knobMat.color.setHex(0x6dff8a);
      SFX.lever(); spawn(sw.x,sw.y+0.6,0x6dff8a,16,4);
      toast('SWITCH FLIPPED!<br>GATES OPENED',1800);
    }
  }
  for(const sp of springs){
    if(sp.bounceT>0){ sp.bounceT-=dt; sp.m.userData.cap.position.y=0.3+Math.sin(sp.bounceT*28)*0.12; }
    else sp.m.userData.cap.position.y=0.3;
    if(P.vy<=0.5 && overlap(P.x-0.25,P.y-0.05,P.x+0.25,P.y+0.55,sp.x-0.45,sp.y,sp.x+0.45,sp.y+0.55)){
      P.vy=22.0; P.onGround=false; P.coyote=0; sp.bounceT=0.35;
      SFX.spring(); spawn(sp.x,sp.y+0.35,0xff4b6e,10,3.5); feel(0.06,0.1,0,15);
    }
  }
}
function checkHazards(){
  for(const h of hazards){
    if(overlap(P.x-0.2,P.y+0.05,P.x+0.2,P.y+1.4,h.x0,h.y0,h.x1,h.y1)){ die(); return; }
  }
}
function checkDoor(dt){
  if(!door) return;
  if(P.onGround&&overlap(P.x-0.2,P.y,P.x+0.2,P.y+1.4,door.x-0.4,door.y,door.x+0.4,door.y+1.8)){
    if(hasTrophy){
      state='clear'; clearT=0; addScore(1000);
      let newBestTime=false;
      const allGems=items.filter(i=>'GRO'.includes(i.ch)&&i.taken).length>=gemsInLevel, got=1|(allGems?2:0)|(deathsThisLevel===0?4:0);
      if(!customMode&&!dailyMode){
        const st=Store.data.stars; while(st.length<=lvlIdx) st.push(0); st[lvlIdx]|=got;
        const tm=Store.data.times; while(tm.length<=lvlIdx) tm.push(0);
        if(!tm[lvlIdx]||levelTime<tm[lvlIdx]){ tm[lvlIdx]=+levelTime.toFixed(1); newBestTime=true; }
      }
      recordProgress(true); SFX.win(); updateHud(); spawn(door.x,door.y+1,0x6dff8a,30,7); feel(0.1,0.25,0,[30,30,30]);
      const n=(got&1)+((got>>1)&1)+((got>>2)&1);
      toast((dailyMode?'DAILY TOWER CLEAR!':'LEVEL COMPLETE!')+'<br>'+'\u2605'.repeat(n)+'\u2606'.repeat(3-n)+'<br><span style="font-size:10px">'+(allGems?'ALL GEMS':'MISSED GEMS')+' \u00b7 '+(deathsThisLevel?'DIED '+deathsThisLevel+'x':'NO DEATHS')+' \u00b7 '+fmtTime(levelTime)+(newBestTime?' (BEST!)':'')+'</span>',2800);
    } else if(doorMsgCd<=0){ toast('YOU NEED THE TROPHY FIRST!',1500); SFX.no(); doorMsgCd=2; }
  }
  doorMsgCd-=dt||1/60;
}

/* ============================== ANIMATION / RENDER ============================== */
let camSnap=true, camX=0, camY=6, camD=0;
function animateWorld(dt){
  time+=dt;
  for(const it of items){ if(it.taken) continue; it.m.rotation.y+=dt*2.2; it.m.position.y=it.baseY+Math.sin(time*3+it.ph)*0.07; }
  for(const h of hazards){
    if(h.kind==='fire'){ h.m.userData.flames.forEach((c,i)=>{ const s=0.75+0.4*Math.abs(Math.sin(time*9+h.ph+i*1.7)); c.scale.set(1,s,1); c.position.y=0.05+0.45*s; }); }
    else if(h.kind==='water'&&h.m){
      if(h.wave){ const p=h.wave.pos;                       /* waves roll along the pool */
        for(const i of h.wave.top){ const x=p.getX(i); p.setY(i,0.4+0.07*Math.sin(x*3.4-time*3.2)+0.03*Math.sin(x*7.1+time*2.1)); }
        p.needsUpdate=true; h.m.geometry.computeVertexNormals(); }
      else h.m.position.y=h.y0+0.4+Math.sin(time*3+h.ph)*0.03;
      h.m.material.opacity=0.68+0.06*Math.sin(time*4); }
    else if(h.kind==='weed'){ h.m.rotation.z=Math.sin(time*3+h.ph)*0.06; }
  }
  for(const cp of checkpoints){
    if(cp.lit){ cp.m.userData.flame.scale.set(1,0.85+0.3*Math.sin(time*11),1); }
  }
  for(const gt of gates){
    const targetOp=gatesOpen?0.0:0.95;
    gt.m.userData.mat.opacity+=(targetOp-gt.m.userData.mat.opacity)*Math.min(1,dt*8);
    gt.m.visible=gt.m.userData.mat.opacity>0.05;
  }
  for(const w of warps){ w.m.userData.outer.rotation.z+=dt*2.4; w.m.userData.inner.material.opacity=0.55+0.25*Math.sin(time*5); }
  for(const sw of secretWalls){
    const near=Math.hypot(P.x-sw.cx,(P.y+0.7)-sw.cy)<1.45;
    const target=near?0.22:(0.72+0.09*Math.sin(time*2.6+sw.ph));
    sw.m.material.opacity+=(target-sw.m.material.opacity)*Math.min(1,dt*10);
  }
  /* swirling quicksand surface & drifting sand/dust motes */
  if(_sandTex){ _sandTex.offset.y=(time*0.09)%1; _sandTex.offset.x=Math.sin(time*0.8)*0.05; }
  for(const q of quicksands){
    q.m.userData.surf.position.y=0.95+0.03*Math.sin(time*4+q.ph);
    q.m.userData.surf.material.opacity=0.55+0.2*Math.sin(time*3+q.ph);
    if(state==='play'&&Math.random()<dt*1.8) spawn(q.x+(Math.random()-0.5)*0.7,q.y+0.96,0xf0c25d,1,1.1);
  }
  if(dustPts&&dustPts.geometry&&dustPts.geometry.attributes.position){
    const pos=dustPts.geometry.attributes.position;
    const vx=dustSand?2.4:0.25, vy=dustSand?-0.35:0.15;
    for(let i=0;i<pos.count;i++){
      let x=pos.getX(i)+vx*dt, y=pos.getY(i)+(vy+Math.sin(time*1.5+i)*0.12)*dt;
      if(x>W) x=0; else if(x<0) x=W;
      if(y<0) y=H; else if(y>H) y=0;
      pos.setX(i,x); pos.setY(i,y);
    }
    pos.needsUpdate=true;
  }
  for(const e of enemies){
    if(!e.alive) continue;
    e.m.position.set(e.x,e.y,0);
    if(e.kind==='spider'){ e.m.rotation.y=e.dir>0?0.4:-0.4; e.m.userData.legs.forEach(l=>{ l.p.rotation.z=l.s*(0.2+0.35*Math.sin(time*14+l.i*1.3+(l.s>0?0:Math.PI))); }); }
    else if(e.kind==='bat'){ e.m.rotation.y=(P.x>e.x?0.5:-0.5); const f=e.mode==='dive'?28:14; e.m.userData.wings.forEach(w=>{ w.p.rotation.z=w.s*(0.2+0.6*Math.sin(time*f)); }); if(e.warn>0) e.m.position.x+=Math.sin(time*60)*0.04; }
    else if(e.kind==='totem'){ e.m.rotation.y=P.x>e.x?0.35:-0.35; }
    else if(e.kind==='boss'){ e.m.rotation.y=P.x>e.x?0.25:-0.25; e.m.userData.core.rotation.y+=dt*4; if(e.warn>0) e.m.userData.core.scale.setScalar(1.3+Math.sin(time*35)*0.25); else e.m.userData.core.scale.setScalar(1); }
    else if(e.kind==='wisp'){ e.m.userData.shards.forEach((sh,i)=>{ const a=time*2.5+i*2.09; sh.position.set(Math.cos(a)*0.36,0.3+Math.sin(time*4+i)*0.08,Math.sin(a)*0.36); sh.rotation.y+=dt*3; }); e.m.userData.halo.material.opacity=0.25+0.1*Math.sin(time*5+e.ph); }
    else { e.m.rotation.y+=dt*2; e.m.userData.lights.forEach((l,i)=>{ const a=time*3+i*Math.PI/3; l.position.set(Math.cos(a)*0.4,-0.02,Math.sin(a)*0.4); }); }
  }
  if(door && door.open){ door.m.userData.panel.material.emissiveIntensity=0.6+0.4*Math.sin(time*5); }
}

function animateHero(dt){
  const moving=Math.abs(P.vx)>0.6;
  const sw=Math.sin(time*15)*0.95;
  let lL=0,lR=0,aL=0,aR=0;
  if(state==='clear'){ aL=aR=-2.8+Math.sin(time*14)*0.4; lL=Math.sin(time*14)*0.3; lR=-lL; hero.root.rotation.y+=dt*6; }
  else if(!P.onGround){ if(P.jetting){ lL=0.3; lR=-0.2; aL=-0.4; aR=-0.4; } else { lL=0.55; lR=-0.4; aL=-2.6; aR=-2.4; } }
  else if(moving){ lL=sw; lR=-sw; aL=-sw*0.8; aR=sw*0.8; }
  else { aL=Math.sin(time*2)*0.04; aR=-aL; }
  if(P.gun && P.shootT>0) aR=-1.5-0.35*Math.max(0,P.shootT-0.08)/0.1;   /* raised arm, recoil kick */
  else if(P.gun && state==='play') aR=-1.3;   /* revolver held out in front, side-on to the camera */
  hero.flash.visible=P.gun&&P.shootT>0.11;
  hero.legL.rotation.x=lL; hero.legR.rotation.x=lR; hero.armL.rotation.x=aL; hero.armR.rotation.x=aR;
  hero.head.rotation.x=(P.onGround?0:-0.08);
  if(state!=='clear'){
    const target=P.face*(Math.PI/2-0.45);
    hero.yaw+=(target-hero.yaw)*Math.min(1,dt*14);
    hero.root.rotation.y=hero.yaw;
  }
  hero.flame.visible=hero.flame2.visible=P.jetting&&P.fuel>0;
  if(hero.flame.visible){ const s=0.8+Math.random()*0.7; hero.flame.scale.y=hero.flame2.scale.y=s; hero.flame.position.y=hero.flame2.position.y=-0.3-0.25*s; }
  const bob=(P.onGround&&moving&&P.sinkT<=0)?Math.abs(Math.sin(time*15))*0.05:0;
  const sinkDrop=P.sinkT>0?Math.min(1.18,(P.sinkT/SINK_TIME)*1.18):0;
  hero.root.position.set(P.x,P.y+bob-sinkDrop,0);
  if(state==='dying'){ hero.root.rotation.z+=dt*9; hero.root.position.y=P.y+0.4; }
  else hero.root.rotation.z=0;
  /* blob shadow */
  let fy=P.y; let cy=Math.floor(P.y+0.05); const cx=Math.floor(P.x);
  while(cy>=-1 && !solidAt(cx,cy)) cy--;
  fy=cy+1; const dist=Math.max(0,P.y-fy);
  hero.shadow.position.set(P.x,fy+0.02,0.1);
  const sc=Math.max(0.35,1-dist*0.1); hero.shadow.scale.set(sc,sc,sc); hero.shadow.material.opacity=Math.max(0.08,0.4-dist*0.04);
  hero.shadow.visible=state!=='dying';
  /* soft golden-white shimmer during P.safeT & icy blue emissive tint when chilled */
  hero.root.visible=true;
  const chilled=P.slowT>0&&state==='play', safeGlow=P.safeT>0&&state==='play';
  const safePulse=safeGlow?0.2+0.35*(0.5+0.5*Math.sin(time*12)):0;
  for(const hm of hero.mats){
    if(chilled){ hm.emissive.setHex(0x2b7cb8); hm.emissiveIntensity=1; }
    else if(safeGlow){ hm.emissive.setHex(0xffe699); hm.emissiveIntensity=safePulse; }
    else { hm.emissive.setHex(0x000000); hm.emissiveIntensity=0; }
  }
  heroLight.position.set(P.x,P.y+1.6,3.2);
}

function updateCamera(dt){
  const d=fitDist();
  const halfH=d*Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const halfW=halfH*camera.aspect;
  let tx=P.x; const minX=Math.min(W/2,halfW-1), maxX=Math.max(W/2,W-halfW+1);
  tx=Math.max(minX,Math.min(maxX,tx));
  let ty;
  if(H>13){
    /* Smooth vertical scrolling for 4-5 floor towers */
    const minY=Math.min(H/2,halfH-1), maxY=Math.max(H/2,H-halfH+0.5);
    ty=Math.max(minY,Math.min(maxY,P.y+0.8));
  } else {
    ty=H/2+0.4+(P.y-H/2)*0.22-(document.body.classList.contains('touch')?0.7:0);
  }
  if(camSnap||!camD){ camX=tx; camY=ty; camD=d; camSnap=false; }
  else { const k=1-Math.pow(0.0015,dt); camX+=(tx-camX)*k; camY+=(ty-camY)*k; camD+=(d-camD)*(1-Math.pow(0.02,dt)); }   /* zoom changes ease in */
  let sx=0, sy=0; if(shakeT>0){ shakeT-=dt; const k=shakeAmp*Math.max(0,shakeT/shakeDur); sx=(Math.random()*2-1)*k; sy=(Math.random()*2-1)*k; }
  camera.position.set(camX+sx,camY+1.4+sy,camD);
  if(scene.fog){ scene.fog.near=camD+4; scene.fog.far=camD+42; }      /* same look on portrait phones as on landscape */
  camera.lookAt(camX+sx,camY+sy,0);
}
/* Off-screen Trophy / Exit Door edge arrow (super helpful on tall 4-5 floor towers!) */
function updateObjArrow(){
  const el=hud.arrow; if(!el) return;
  if(state!=='play'){ el.style.display='none'; return; }
  let target=null, label='TROPHY', isDoor=false;
  if(!hasTrophy){
    const t=items.find(i=>i.ch==='T'&&!i.taken);
    if(t) target={x:t.x,y:t.y+0.4};
  } else if(door){
    target={x:door.x,y:door.y+0.9}; label='EXIT'; isDoor=true;
  }
  if(!target){ el.style.display='none'; return; }
  const v=new THREE.Vector3(target.x,target.y,0).project(camera);
  const onScreen=v.z<1&&v.x>-0.92&&v.x<0.92&&v.y>-0.88&&v.y<0.82;
  if(onScreen){ el.style.display='none'; return; }
  const w=window.innerWidth, h=window.innerHeight;
  let sx=(v.x*0.5+0.5)*w, sy=(-v.y*0.5+0.5)*h;
  if(v.z>1){ sx=w-sx; sy=h-sy; }
  const pad=54, cx=Math.max(pad,Math.min(w-pad,sx)), cy=Math.max(66,Math.min(h-92,sy));
  const ang=Math.atan2(target.y-P.y,target.x-P.x);
  const deg=Math.round(ang*180/Math.PI);
  const arr=deg>-35&&deg<=35?'\u25b6':deg>35&&deg<=145?'\u25b2':deg<-35&&deg>=-145?'\u25bc':'\u25c0';
  const dist=Math.round(Math.hypot(target.x-P.x,target.y-P.y));
  el.className=isDoor?'door':'';
  el.textContent=arr+' '+label+' '+dist+'m';
  el.style.left=cx+'px'; el.style.top=cy+'px';
  el.style.transform='translate(-50%,-50%)';
  el.style.display='block';
}

/* ============================== MAIN LOOP ============================== */
let last=performance.now(), physAcc=0, hitStopT=0, shakeT=0, shakeDur=0, shakeAmp=0;
/* screen shake, a tiny freeze on hits and phone vibration; all off when EFFECTS is off */
function feel(amp,dur,stop,buzz){
  if(!Store.data.fx) return;
  if(amp>shakeAmp*(shakeT/(shakeDur||1))){ shakeAmp=amp; shakeT=shakeDur=dur; }
  hitStopT=Math.max(hitStopT,stop||0);
  if(buzz&&typeof navigator.vibrate==='function'){ try{ navigator.vibrate(buzz); }catch(_){} }
}
function stepPlay(h){
  P.safeT-=h; levelTime+=h; if(combo.t>0){ combo.t-=h; if(combo.t<=0) combo.n=0; }
  updatePlatforms(h); updateCrumble(h); updatePlayer(h); updateEnemies(h);
  if(state==='play'){ updateBullets(h); updateEnemyShots(h); checkItems(); checkInteractables(h); checkHazards(); checkWarps(); }
  if(state==='play') checkDoor(h);
  if(P.y<-3&&state==='play') die();
}
function frame(now){
  requestAnimationFrame(frame);
  pollGamepad();
  const playing=state==='play'||state==='dying'||state==='clear'||state==='interlude';
  if(playing!==padShown){ padShown=playing; document.body.classList.toggle('playing',playing); if(!playing){ padFingers.clear(); padSync(); } }
  let dt=(now-last)/1000; last=now; if(dt>0.05) dt=0.05; if(dt<=0) dt=0.001;
  if(state==='play'||state==='interlude'){
    /* physics runs in fixed 1/120 s steps, so jumps, jetpack and timing windows are the same on every screen */
    if(hitStopT>0) hitStopT-=dt; else physAcc=Math.min(physAcc+dt,0.1);   /* hit-freeze pauses the physics clock, not the loop */
    while(physAcc>=STEP){ physAcc-=STEP;
      P.px=P.x; P.py=P.y; for(const e of enemies){ e.px=e.x; e.py=e.y; }    /* remember where things were, for smooth drawing */
      if(state==='play') stepPlay(STEP); else if(state==='interlude') updateInterlude(STEP); else { physAcc=0; break; } }
  } else if(state==='dying'){
    dieT+=dt; P.vy-=GRAV*dt; P.y+=P.vy*dt; updateBullets(dt);
    if(dieT>1.4){
      if(lives>0){ restartLevel(); }
      else if(customMode){ openEditor(); toast('OUT OF LIVES<br>BACK IN THE EDITOR',2200); }
      else { state='over'; pauseRequested=false; recordProgress(false); showOverlay('GAME OVER','FINAL SCORE '+String(score).padStart(6,'0'),'Your hero met a dangerous end.<br>Try again?',TAP()+' TO RETRY LEVEL '+(lvlIdx+1)); }
    }
  } else if(state==='clear'){
    clearT+=dt;
    if(clearT>1.8){
      if(customMode){ openEditor(); toast('LEVEL COMPLETE! SCORE '+score+'<br>BACK IN THE EDITOR',2600); }
      else if(dailyMode){ dailyMode=false; state='won'; pauseRequested=false; recordProgress(false); showOverlay('DAILY CLEAR!','TIME '+fmtTime(levelTime),'Final Score '+String(score).padStart(6,'0')+'<br>Come back tomorrow for a new Daily Tower!',TAP()+' TO PLAY AGAIN'); }
      else startInterlude(lvlIdx+1);
    }
  }
  updateAudioLoops(dt,state==='play'&&P.jetting&&P.fuel>0);
  /* draw positions blended between the last two physics steps, so 144 Hz screens move smoothly */
  const blend=(state==='play'||state==='interlude')?physAcc/STEP:1, saved=[];
  const lerpTo=(o,px,py)=>{ if(px===undefined||Math.abs(o.x-px)>1||Math.abs(o.y-py)>1) return; saved.push([o,o.x,o.y]); o.x=px+(o.x-px)*blend; o.y=py+(o.y-py)*blend; };
  if(blend<1){ lerpTo(P,P.px,P.py); for(const e of enemies) if(e.alive) lerpTo(e,e.px,e.py); }
  if(state!=='paused'){ animateWorld(dt); updateParts(dt); }       /* monsters must not jump ahead after a pause */
  updateFuelHud();
  if(hud.time&&state==='play'){ const ft=fmtTime(levelTime); if(hud.time.textContent!==ft) hud.time.textContent=ft; }
  if(state==='editor'||glLost) return;                            /* editor covers screen or WebGL context restoring */
  if(state!=='paused'&&(state!=='title'||levelGroup)){ animateHero(dt); updateCamera(dt); }
  updateObjArrow();
  for(const [o,x,y] of saved){ o.x=x; o.y=y; }                     /* back to the real physics positions */
  if(state==='title'||state==='over'||state==='won'||state==='paused'){ menuRenderT-=dt; if(menuRenderT>0) return; menuRenderT=0.1; }   /* ~10 fps behind menus */
  renderer.render(scene,camera);
}

/* ============================== INPUT, REBINDING & GAMEPAD ============================== */
const DEFAULT_KEYS={
  left:['ArrowLeft','KeyA'],
  right:['ArrowRight','KeyD'],
  down:['ArrowDown','KeyS'],
  jump:['ArrowUp','KeyW','Space'],
  fire:['KeyX','KeyZ','KeyJ','ControlLeft','ControlRight'],
  jet:['ShiftLeft','ShiftRight','KeyQ'],
  pause:['Escape','KeyP'],
  mute:['KeyM']
};
const KEY_LABELS={left:'MOVE LEFT',right:'MOVE RIGHT',down:'CLIMB / DESCEND',jump:'JUMP / CLIMB UP',fire:'SHOOT',jet:'JETPACK TOGGLE',pause:'PAUSE / MENU',mute:'SOUND TOGGLE'};
function getBinds(){
  const out={};
  for(const act in DEFAULT_KEYS){
    const custom=Store.data.keys&&Array.isArray(Store.data.keys[act])&&Store.data.keys[act].length?Store.data.keys[act]:null;
    out[act]=custom?custom.slice():DEFAULT_KEYS[act].slice();
  }
  return out;
}
function actionForCode(code){
  const binds=getBinds();
  for(const act in binds) if(binds[act].includes(code)) return act;
  return null;
}
function prettyCode(c){
  return String(c||'').replace(/^Key/,'').replace(/^Digit/,'').replace('ArrowLeft','←').replace('ArrowRight','→').replace('ArrowUp','↑').replace('ArrowDown','↓').replace('ControlLeft','L-CTRL').replace('ControlRight','R-CTRL').replace('ShiftLeft','L-SHIFT').replace('ShiftRight','R-SHIFT').replace('Space','SPACE').replace('Escape','ESC');
}
let rebindAct=null;
const keysPanel=$('keysPanel');
function renderKeysPanel(){
  const list=$('keysList'); if(!list) return;
  const binds=getBinds(); list.innerHTML='';
  for(const act in KEY_LABELS){
    const lab=document.createElement('div'); lab.className='klab'; lab.textContent=KEY_LABELS[act];
    const b=document.createElement('button'); b.className='pbtn'+(rebindAct===act?' listen':'');
    b.textContent=rebindAct===act?'PRESS A KEY...':binds[act].map(prettyCode).slice(0,2).join(' / ');
    b.addEventListener('click',()=>{ rebindAct=rebindAct===act?null:act; renderKeysPanel(); });
    list.appendChild(lab); list.appendChild(b);
  }
}
function openKeysPanel(){ if(!keysPanel) return; rebindAct=null; renderKeysPanel(); keysPanel.style.display='flex'; }
function closeKeysPanel(){ if(!keysPanel) return; rebindAct=null; keysPanel.style.display='none'; }
if(keysPanel){
  $('keysClose').addEventListener('click',closeKeysPanel);
  $('keysReset').addEventListener('click',()=>{ Store.data.keys=null; Store.save(); rebindAct=null; renderKeysPanel(); toast('CONTROLS RESET',1200); });
}
const gpState={left:false,right:false,down:false,jump:false,fire:false,jet:false,pause:false};
function pollGamepad(){
  if(typeof navigator==='undefined'||typeof navigator.getGamepads!=='function') return;
  let gp=null;
  try{ const list=navigator.getGamepads(); for(let i=0;i<list.length;i++) if(list[i]&&list[i].connected){ gp=list[i]; break; } }catch(_){ return; }
  if(!gp) return;
  const dz=0.28, ax=gp.axes[0]||0, ay=gp.axes[1]||0;
  const btn=i=>!!(gp.buttons[i]&&gp.buttons[i].pressed);
  const next={
    left:ax<-dz||btn(14),
    right:ax>dz||btn(15),
    down:ay>dz||btn(13),
    jump:btn(0)||ay<-0.55||btn(12),
    fire:btn(2)||btn(1)||btn(5)||btn(7),
    jet:btn(3)||btn(4)||btn(6),
    pause:btn(9)
  };
  if(next.pause&&!gpState.pause){
    if(state==='paused') resumeGame(); else if(state==='play'||state==='interlude') requestPause();
    else if(state==='title') startGame();
  }
  if(state==='play'||state==='interlude'){
    for(const k of ['left','right','down','jump','fire','jet']){
      if(next[k]!==gpState[k]){
        if(k==='jump'&&next[k]&&state==='play') P.jbuf=0.12;
        input[k]=next[k];
      }
    }
  } else if(state==='over'&&next.jump&&!gpState.jump&&performance.now()-overlayShownAt>600){
    startGame(lvlIdx);
  } else if(state==='title'&&next.jump&&!gpState.jump){
    startGame();
  }
  Object.assign(gpState,next);
}

window.addEventListener('keydown',e=>{
  if(rebindAct&&keysPanel&&keysPanel.style.display==='flex'){
    e.preventDefault();
    if(e.code==='Escape'){ rebindAct=null; renderKeysPanel(); return; }
    if(!Store.data.keys) Store.data.keys=getBinds();
    Store.data.keys[rebindAct]=[e.code];
    Store.save(); rebindAct=null; renderKeysPanel(); toast('BOUND '+prettyCode(e.code),1000);
    return;
  }
  if(pubPanel&&pubPanel.style.display==='flex'){ if(e.code==='Escape') closePubPanel(); else if(e.code==='Enter'&&e.target===$('pubTitle')) submitPublish(); return; }
  if(keysPanel&&keysPanel.style.display==='flex'){ if(e.code==='Escape') closeKeysPanel(); return; }
  if(lbPanel&&lbPanel.style.display==='flex'){ if(e.code==='Escape') closeLeaderboard(); return; }
  if(nickPanel&&nickPanel.style.display==='flex'){ if(e.code==='Escape') closeNickPanel(); else if(e.code==='Enter'&&e.target===$('nickIn')) submitNick(); return; }   /* typing a nickname */
  if(state==='editor'){
    if(e.target===eText){ if(e.code==='Escape') eText.blur(); return; }
    if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); edUndo(); return; }
    if(e.code==='Escape'){ edAutoSave(); exitEditor(); }
    return; }
  const menuUp=state==='title'||state==='over'||state==='won'||state==='paused';
  const enterOrSpace=e.code==='Enter'||e.code==='Space';
  /* a keyboard-focused menu button handles its own Enter/Space */
  if(menuUp&&enterOrSpace&&e.target&&e.target.closest&&e.target.closest('button')) return;
  const act=actionForCode(e.code);
  if(act||e.code==='Enter'||e.code==='ArrowDown'||e.code==='Space') e.preventDefault();
  initAudio();
  /* a held key's auto-repeat must not toggle menus, mute, or skip screens */
  if(e.repeat&&(enterOrSpace||act==='pause'||act==='mute'||e.code==='KeyE'||e.code==='KeyC'||e.code==='KeyN')&&state!=='play'&&state!=='dying'&&state!=='clear') return;
  if(e.repeat&&(act==='pause'||act==='mute')) return;
  if(act==='pause'){ if(state==='paused') resumeGame(); else requestPause(); return; }
  const endReady=performance.now()-overlayShownAt>600;     /* end screens ignore keys for a moment */
  if(e.code==='KeyE'&&(state==='title'||((state==='over'||state==='won')&&endReady))){ openEditor(); return; }
  if(e.code==='KeyC'&&(state==='title'||((state==='over'||state==='won')&&endReady))){ playCustom(true); return; }
  if(e.code==='KeyN'&&state==='over'&&endReady){ startGame(0); return; }
  if(act==='mute'){ toggleMute(); return; }
  if(enterOrSpace&&state==='title'){ startGame(); return; }
  if(enterOrSpace&&state==='over'){ if(endReady) startGame(lvlIdx); return; }   /* retry the level you lost on */
  if(enterOrSpace&&state==='won'){ if(endReady) startGame(); return; }
  if(state==='interlude'&&enterOrSpace){ if(interT>0.4) endInterlude(); return; }   /* skip the walk */
  if(!act||act==='pause'||act==='mute') return;
  if(state!=='play'&&state!=='dying'&&state!=='clear') return;
  if(act==='jump'&&!input.jump&&state==='play') P.jbuf=0.12;
  input[act]=true;
});
window.addEventListener('keyup',e=>{ const act=actionForCode(e.code); if(act&&act!=='pause'&&act!=='mute') input[act]=false; });
window.addEventListener('blur',()=>{ input.left=input.right=input.down=input.jump=input.fire=input.jet=false; requestPause(); });
ov.addEventListener('click',e=>{ if(e.target&&e.target.closest&&e.target.closest('button,a,#oLevels,#oAcct')) return; initAudio();
  if(state==='title') startGame(); else if((state==='over'||state==='won')&&performance.now()-overlayShownAt>600) startGame(state==='over'?lvlIdx:0); });

/* touch buttons */
/* Each finger holds one button. A finger can slide from one button to another (e.g. left to right). */
const PAD={bL:'left',bR:'right',bD:'down',bJ:'jump',bF:'fire',bJet:'jet'};
const padFingers=new Map();           /* pointerId -> key */
function padSync(){
  const held=new Set(padFingers.values());
  for(const id in PAD){ const k=PAD[id], on=held.has(k);
    if(on&&!input[k]){ if(k==='jump'&&state==='play') P.jbuf=0.12; input[k]=true; }
    else if(!on&&input[k]) input[k]=false;
    $(id).classList.toggle('on',on); }
}
function padKeyAt(x,y){
  const el=typeof document.elementFromPoint==='function'?document.elementFromPoint(x,y):null;
  const b=el&&el.closest?el.closest('#touch button'):null;
  return b?PAD[b.id]:null;
}
for(const id in PAD){
  const b=$(id);
  b.addEventListener('pointerdown',e=>{ e.preventDefault(); initAudio();
    try{ b.releasePointerCapture(e.pointerId); }catch(_){}      /* let the finger move to other buttons */
    if(state==='interlude'&&interT>0.4) endInterlude();
    /* Touch jump pressure / tap sensitivity on #bJ */
    if(b.id==='bJ'){
      let scale=1;
      const pr=typeof e.pressure==='number'?e.pressure:0.5;
      if(pr>0&&pr!==0.5){
        scale=Math.max(0.78,Math.min(1.16,0.78+pr*0.38));
      } else if(e.pointerType==='touch'&&(e.width>0||e.height>0)){
        const sz=Math.max(e.width||0,e.height||0);
        if(sz>20) scale=Math.max(0.84,Math.min(1.14,0.84+(sz-20)/40*0.3));
      }
      P.jumpScale=scale;
      b.classList.toggle('hard',scale>=1.06);
    }
    padFingers.set(e.pointerId,PAD[id]); padSync(); });
}
window.addEventListener('pointermove',e=>{
  if(!padFingers.has(e.pointerId)) return;
  const k=padKeyAt(e.clientX,e.clientY);
  if(k&&k!==padFingers.get(e.pointerId)){ padFingers.set(e.pointerId,k); padSync(); }
});
['pointerup','pointercancel'].forEach(t=>window.addEventListener(t,e=>{ if(padFingers.delete(e.pointerId)) padSync(); }));
function enableTouch(){ document.body.classList.add('touch'); }
const coarse=typeof window.matchMedia==='function'&&window.matchMedia('(pointer:coarse)').matches;
if(coarse||(!window.matchMedia&&('ontouchstart' in window||navigator.maxTouchPoints>0))){
  enableTouch();
  $('oBody').innerHTML='Grab the <b style="color:#ffd23f">TROPHY</b>, then reach the <b style="color:#6dff8a">EXIT DOOR</b>.<br>Collect gems. Avoid fire, water, weeds and monsters.<br><br><b>&#9664; &#9654;</b> move &nbsp; <b>&#9650;</b> jump/climb &nbsp; <b>JET</b> toggle jetpack &nbsp; <b>&#10040;</b> shoot &nbsp; <b>MENU</b> pause';
  $('oGo').innerHTML='TAP TO START';
} else {
  window.addEventListener('touchstart',enableTouch,{passive:true});
  window.addEventListener('keydown',()=>{ if(document.body.classList.contains('touch')) document.body.classList.remove('touch'); });   /* back to the keyboard */
}
const TAP=()=>document.body.classList.contains('touch')?'TAP':'PRESS ENTER OR CLICK';
let saveWarned=false, padShown=false;

/* ============================== PROGRESS + MENU ============================== */
let viewBatch=-1;
function recordProgress(cleared){
  if(customMode||dailyMode) return;
  const D=Store.data;
  D.best=Math.max(D.best,score);
  if(cleared){
    const prevU=D.unlocked;
    D.unlocked=Math.max(D.unlocked,Math.min(999,lvlIdx+2));
    if(Math.floor((D.unlocked-1)/BATCH_SIZE)>Math.floor((prevU-1)/BATCH_SIZE)) viewBatch=-1; /* jump to new batch of 10! */
  }
  if(!Store.save()&&!saveWarned){ saveWarned=true; toast('PROGRESS CANNOT BE SAVED<br>IN THIS BROWSER MODE',3000); }
  Account.schedule();
}
function refreshMenu(){
  const maxBatch=Math.floor((Math.max(1,Store.data.unlocked)-1)/BATCH_SIZE);
  const curBatch=(viewBatch>=0&&viewBatch<=maxBatch)?viewBatch:maxBatch;
  const start=curBatch*BATCH_SIZE, end=start+BATCH_SIZE;
  const totalStars=Store.data.stars.reduce((t,v)=>t+((v|0)&1)+(((v|0)>>1)&1)+(((v|0)>>2)&1),0);
  const endlessTag=Store.data.unlocked>CAMPAIGN_LEN?' (\u221e ENDLESS)':'';
  $('oBest').textContent='HIGH SCORE '+String(Store.data.best).padStart(6,'0')+'  -  UNLOCKED '+Store.data.unlocked+'/'+CAMPAIGN_LEN+endlessTag+'  -  \u2605 '+totalStars;
  const cont=$('oCont');
  if(cont){
    const showCont=state==='title'&&Store.data.unlocked>1;
    cont.style.display=showCont?'':'none';
    if(showCont) cont.textContent='CONTINUE LEVEL '+Store.data.unlocked;
  }
  const rb=$('oReset');
  if(rb&&!resetArmed) rb.textContent=Account.signedIn?'RESET PROGRESS':'RESET PROGRESS (LOCAL)';
  /* Batch tabs (shown once Level 10 is passed & Level 11+ is unlocked) */
  const bBox=$('oBatches');
  if(bBox){
    bBox.innerHTML='';
    if(maxBatch>0){
      bBox.style.display='flex';
      for(let bi=0;bi<=maxBatch;bi++){
        const tb=document.createElement('button');
        tb.className='pbtn'+(bi===curBatch?' sel':'');
        const lo=bi*BATCH_SIZE+1, hi=lo+BATCH_SIZE-1;
        tb.textContent=lo+'-'+hi+(lo>CAMPAIGN_LEN?' \u221e':'');
        tb.addEventListener('pointerdown',e=>e.stopPropagation());
        tb.addEventListener('click',()=>{ viewBatch=bi; refreshMenu(); });
        bBox.appendChild(tb);
      }
    } else bBox.style.display='none';
  }
  /* Show strictly 10 levels at a time */
  const box=$('oLevels'); box.innerHTML='';
  for(let i=start;i<end;i++){
    const b=document.createElement('button'); b.className='pbtn lv';
    const bt=Store.data.times&&Store.data.times[i];
    b.title=(i<CAMPAIGN_LEN&&LEVELS[i]?LEVELS[i].name:('ENDLESS LEVEL '+(i+1)))+(bt?' · Best '+fmtTime(bt):'');
    const sv=Store.data.stars[i]|0, ns=(sv&1)+((sv>>1)&1)+((sv>>2)&1);
    b.innerHTML=(i+1)+'<span class="st">'+(sv?'\u2605'.repeat(ns)+'\u2606'.repeat(3-ns):'&nbsp;')+'</span>';
    if(i>=Store.data.unlocked){ b.disabled=true; b.classList.add('lock'); }
    b.addEventListener('pointerdown',e=>e.stopPropagation());
    b.addEventListener('click',()=>{ initAudio(); startGame(i); });
    box.appendChild(b);
  }
}

/* ============================== OPTIONAL SIGN-IN (Google / GitHub) ==============================
   Only when the site runs with its Cloudflare API (/api/me answers). The browser save stays the main copy:
   signing in just keeps a permanent copy on the server and merges it (best score, most levels, every star). */
/* the game may live in a sub-folder (e.g. /ember-cavern/): its API sits next to it */
const BASE_PATH=(typeof location!=='undefined'&&location.pathname?location.pathname:'/').replace(/[^/]*$/,'')||'/';
const Account={ available:false, signedIn:false, provider:null, providers:[], timer:0, busy:false, nickname:null, suggestedNickname:null, email:null, updatesOptIn:false, askedNick:false,
  api(path,opt){ return fetch(BASE_PATH+'api/'+path,Object.assign({credentials:'same-origin',cache:'no-store'},opt||{})); },
  async init(){
    if(typeof fetch!=='function'||typeof location==='undefined'||!/^https?:$/.test(location.protocol)) return;
    const h=location.hash||'';
    if(h==='#signin=ok'||h==='#signin=failed'){ try{ history.replaceState(null,'',location.pathname+location.search); }catch(_){}
      toast(h==='#signin=ok'?'SIGNED IN<br>YOUR PROGRESS IS NOW SAVED':'SIGN-IN DID NOT WORK<br>PLEASE TRY AGAIN',2600); }
    try{ const r=await this.api('me'); if(!r.ok||!/json/.test(r.headers.get('content-type')||'')) return;
      const d=await r.json(); this.signedIn=!!d.signedIn; this.provider=d.provider||null;
      this.nickname=d.nickname||null; this.suggestedNickname=d.suggestedNickname||null; this.email=d.email||null; this.updatesOptIn=d.updatesOptIn===true;
      this.providers=Array.isArray(d.providers)?d.providers.filter(p=>p==='google'||p==='github'):[];
      this.available=this.signedIn||this.providers.length>0; renderAccount(); refreshMenu(); if(pubPanel&&pubPanel.style.display==='flex') syncPubAuthUi(); if(this.signedIn){ this.sync(); if(!this.nickname&&!this.askedNick){ this.askedNick=true; openNickPanel(); } } }catch(e){}
  },
  async sync(){
    if(!this.signedIn||this.busy) return; this.busy=true;
    try{ const D=Store.data;
      const r=await this.api('progress',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({best:D.best,unlocked:D.unlocked,stars:D.stars})});
      if(r.status===429) this.schedule(); else if(r.status===401){ this.signedIn=false; renderAccount(); } else if(r.ok) mergeProgress(await r.json());
    }catch(e){}                                         /* offline: the browser save keeps working; we retry later */
    this.busy=false;
  },
  schedule(){ if(!this.signedIn) return; clearTimeout(this.timer); this.timer=setTimeout(()=>this.sync(),2500); },
  async saveProfile(nickname,updatesOptIn){
    try{ const r=await this.api('profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({nickname,updatesOptIn})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok) return d.error||'Could not save - please try again.';
      this.nickname=d.nickname||null; this.updatesOptIn=d.updatesOptIn===true; renderAccount(); return '';
    }catch(e){ return 'You are offline - try again later.'; }
  },
  async resetProgress(){
    if(!this.signedIn) return true;
    try{ const r=await this.api('progress',{method:'DELETE'}); return r.ok; }catch(e){ return false; }
  },
  async publishLevel(payload){
    try{
      const r=await this.api('levels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
      const d=await r.json().catch(()=>({}));
      if(!r.ok) return { error:d.error||'Could not publish level - please try again.' };
      return { level:d };
    }catch(e){ return { error:'You are offline or this host has no publish API.' }; }
  },
  async logout(){ try{ await this.api('logout',{method:'POST'}); }catch(e){} this.signedIn=false; this.provider=null; this.nickname=null; renderAccount(); refreshMenu(); toast('SIGNED OUT',1400); },
  async deleteAccount(){
    try{ const r=await this.api('account',{method:'DELETE'});
      if(r.ok){ this.signedIn=false; this.provider=null; renderAccount(); refreshMenu(); toast('YOUR SAVED DATA WAS DELETED<br>THIS BROWSER KEEPS ITS OWN COPY',3000); }
      else toast('COULD NOT DELETE - PLEASE TRY AGAIN',1800);
    }catch(e){ toast('YOU ARE OFFLINE - TRY AGAIN LATER',1800); }
  }
};
function mergeProgress(d){
  if(!d||typeof d!=='object') return; const D=Store.data; let changed=false;
  const b=Math.floor(+d.best), u=Math.floor(+d.unlocked);
  if(Number.isFinite(b)&&b>D.best){ D.best=b; changed=true; }
  if(Number.isFinite(u)&&u>D.unlocked){ D.unlocked=Math.max(1,Math.min(999,u)); changed=true; }
  if(Array.isArray(d.stars)) d.stars.slice(0,200).forEach((v,i)=>{ const nv=(D.stars[i]|0)|((+v|0)&7); if(nv!==(D.stars[i]|0)){ while(D.stars.length<=i) D.stars.push(0); D.stars[i]=nv; changed=true; } });
  if(changed){ Store.save(); if(state==='title'||state==='over'||state==='won') refreshMenu(); }
}
let delArmed=0;
function renderAccount(){
  const box=$('oAcct'); if(!box) return;
  if(!Account.available){ box.style.display='none'; return; }
  box.style.display='flex'; box.innerHTML='';
  const add=(tag,cls,text)=>{ const el=document.createElement(tag); if(cls) el.className=cls; el.textContent=text; box.appendChild(el); return el; };
  const btn=(id,label,fn)=>{ const b=add('button','pbtn',label); b.id=id; b.addEventListener('pointerdown',e=>e.stopPropagation()); b.addEventListener('click',e=>{ e.stopPropagation(); fn(b); }); return b; };
  if(Account.signedIn){
    add('span','acct ok','\u2714 SAVED AS '+(Account.nickname?Account.nickname.toUpperCase():String(Account.provider||'').toUpperCase()));
    btn('aNick',Account.nickname?'CHANGE NAME':'PICK A NICKNAME',()=>openNickPanel());
    btn('aOut','SIGN OUT',()=>Account.logout());
    btn('aDel','DELETE MY DATA',b=>{
      if(!delArmed){ delArmed=setTimeout(()=>{ delArmed=0; b.textContent='DELETE MY DATA'; },3000); b.textContent='CLICK AGAIN TO DELETE'; return; }
      clearTimeout(delArmed); delArmed=0; Account.deleteAccount(); });
  } else {
    add('span','acct','KEEP YOUR PROGRESS FOREVER (OPTIONAL):');
    for(const p of Account.providers) btn('aIn_'+p,'SIGN IN WITH '+p.toUpperCase(),()=>{ location.href=BASE_PATH+'api/auth/'+p+'/start'; });
  }
  const a=add('a','plink','PRIVACY'); a.href='privacy.html';
  const tm=add('a','plink','TERMS'); tm.href='terms.html';
}
if(typeof window.addEventListener==='function') window.addEventListener('online',()=>Account.sync());
/* nickname + email-updates panel (shown once after the first sign-in, and from CHANGE NAME) */
const nickPanel=$('nickPanel');
function openNickPanel(){
  if(!nickPanel||!Account.signedIn) return;
  $('nickIn').value=Account.nickname||Account.suggestedNickname||'';
  $('nickOpt').checked=Account.updatesOptIn;
  $('nickOptRow').style.display=Account.email?'':'none';
  $('nickEmail').textContent=Account.email?'(to '+Account.email+')':'';
  $('nickMsg').textContent=''; nickPanel.style.display='flex';
  try{ $('nickIn').focus(); }catch(_){}
}
function closeNickPanel(){ if(nickPanel) nickPanel.style.display='none'; try{ $('nickIn').blur(); }catch(_){} }
async function submitNick(){
  const err=await Account.saveProfile($('nickIn').value,Account.email?$('nickOpt').checked:false);
  if(err){ $('nickMsg').textContent=err; return; }
  closeNickPanel(); toast('HELLO, '+Account.nickname.toUpperCase()+'!',1800);
}
if(nickPanel){
  $('nickSave').addEventListener('click',submitNick);
  $('nickLater').addEventListener('click',closeNickPanel);
}

/* leaderboard modal */
const lbPanel=$('lbPanel');
async function loadLeaderboard(){
  const body=$('lbBody'); if(!body) return;
  body.innerHTML='<div class="lab">Loading...</div>';
  if(typeof fetch!=='function'||!/^https?:$/.test(location.protocol)){ body.innerHTML='<div class="lab">Leaderboard requires online hosting with the Cloudflare API.</div>'; return; }
  try{
    const r=await Account.api('leaderboard');
    if(!r.ok||!/json/.test(r.headers.get('content-type')||'')){ body.innerHTML='<div class="lab">Leaderboard is unavailable on this host.</div>'; return; }
    const d=await r.json();
    const list=Array.isArray(d.entries)?d.entries:[];
    if(!list.length){ body.innerHTML='<div class="lab">No scores yet. Sign in and pick a nickname to appear here!</div>'; return; }
    const tbl=document.createElement('table'); tbl.className='lbtable';
    tbl.innerHTML='<thead><tr><th>#</th><th>PLAYER</th><th class="num">SCORE</th><th class="num">LVL</th><th class="num">\u2605</th></tr></thead><tbody></tbody>';
    const tb=tbl.querySelector('tbody');
    for(const row of list){
      const tr=document.createElement('tr');
      if(Account.nickname&&row.nickname&&row.nickname.toLowerCase()===Account.nickname.toLowerCase()) tr.className='me';
      const cells=[row.rank,row.nickname,String(row.best).padStart(6,'0'),row.unlocked,row.stars];
      cells.forEach((val,i)=>{ const td=document.createElement('td'); if(i>=2) td.className='num'; td.textContent=String(val); tr.appendChild(td); });
      tb.appendChild(tr);
    }
    body.innerHTML=''; body.appendChild(tbl);
  }catch(e){ body.innerHTML='<div class="lab">Could not load leaderboard (offline?).</div>'; }
}
function openLeaderboard(){ if(!lbPanel) return; lbPanel.style.display='flex'; loadLeaderboard(); }
function closeLeaderboard(){ if(lbPanel) lbPanel.style.display='none'; }
if(lbPanel){
  $('lbClose').addEventListener('click',closeLeaderboard);
  $('lbRefresh').addEventListener('click',loadLeaderboard);
}

/* ============================== LEVEL EDITOR ============================== */
let customMode=false;
const ED_KEY_BASE='emberCavern3D.customLevel', CS=34, ED_ROWS=12, ED_MINW=16, ED_MAXW=120;
function edKey(slot){ return slot===1?ED_KEY_BASE:ED_KEY_BASE+'.'+slot; }
const ED_THEMES=[
  LEVELS[0].theme, LEVELS[1].theme, LEVELS[2].theme,
  genTheme(4), genTheme(8), genTheme(12), genTheme(16), genTheme(20), genTheme(24), genTheme(28), genTheme(32), genTheme(36)
];
const TOOLS=[['#','Brick','#a8452a'],['^','Fire','#ff6a1a'],['~','Water','#2a8cff'],['Q','Quicksand','#d9a441'],['w','Weeds','#2f9a3a'],['L','Ladder','#45a84a'],['=','Spring','#ff4b6e'],['I','Checkpt','#6ef0ff'],['Y','Switch','#c9ceda'],['Z','Gate','#d98a2b'],['H','Secret','#886055'],['V','Warp','#9b5cff'],['M','Move','#7f8ca8'],['C','Crumble','#b89668'],['S','Start','#ffffff'],['D','Door','#6dff8a'],['T','Trophy','#ffc928'],['G','Gem','#3fb0ff'],['R','Ruby','#ff2f55'],['O','Ring','#ffd23f'],['+','1-UP','#4dff8a'],['J','Jetpack','#c9c9d4'],['P','Revolver','#8b92a1'],['A','Ammo','#c9a227'],['E','Spider','#8a3fd0'],['U','UFO','#6ef0ff'],['B','Bat','#d0405a'],['K','Totem','#c06a30'],['F','Wisp','#bff0ff'],['X','Boss','#9e2a66'],['.','Erase','#333344']];
const VALID='.#^~wSDTGROJPEUABKFLHVM+CXQIYZ=';
const ed={rows:[],W:40,tool:'#',theme:0,slot:1,ufoFire:true,speed:1,painting:false,erase:false,pan:false,last:null,undo:[]};
const TITLE0={title:$('oTitle').innerHTML,sub:$('oSub').innerHTML,body:$('oBody').innerHTML,go:$('oGo').innerHTML};
const edEl=$('editor'), ec=$('ec'), eMsg=$('eMsg'), eText=$('eText');
let edWarnAction='', edWarnTimer=0;
function edArmWarn(action,msg){
  if(edWarnAction===action){ clearTimeout(edWarnTimer); edWarnAction=''; return true; }
  edWarnAction=action; clearTimeout(edWarnTimer); edWarnTimer=setTimeout(()=>{ edWarnAction=''; },5000);
  edMsg('Warning: '+msg+' Click again to continue anyway.'); return false;
}
function edPopulateTemplates(){
  const sel=$('eTemplate'); if(!sel||sel.options.length) return;
  for(let i=0;i<CAMPAIGN_LEN;i++){
    const o=document.createElement('option'); o.value=String(i); o.textContent='Tpl: L'+(i+1); sel.appendChild(o);
  }
}

function edBlank(W){
  ed.W=W; ed.rows=[];
  for(let r=0;r<ED_ROWS;r++) ed.rows.push(Array(W).fill('.'));
  ed.rows[ED_ROWS-1].fill('#');
  ed.rows[10][2]='S'; ed.rows[10][Math.floor(W/2)]='T'; ed.rows[10][W-3]='D';
}
function edMsg(t){ eMsg.textContent=t||''; }
function edSerialize(){ return ed.rows.map(r=>r.join('')); }
function edLoadRows(lines,theme,ufoFire,speed){
  const W=Math.max(ED_MINW,...lines.map(l=>l.length));
  ed.W=W; ed.rows=lines.map(l=>l.padEnd(W,'.').split(''));
  if(theme!=null){ ed.theme=Math.max(0,Math.min(ED_THEMES.length-1,theme|0)); $('eTheme').value=String(ed.theme); }
  if(typeof ufoFire==='boolean'){ ed.ufoFire=ufoFire; if($('eUfoFire')) $('eUfoFire').checked=ufoFire; }
  if(speed!=null&&Number.isFinite(+speed)){
    const opts=[0.8,1,1.25,1.5], clamped=Math.max(0.5,Math.min(2,+speed));
    const nearest=opts.reduce((best,v)=>Math.abs(v-clamped)<Math.abs(best-clamped)?v:best,opts[0]);
    ed.speed=nearest; if($('eSpeed')) $('eSpeed').value=String(nearest);
  }
}
function edSave(){
  try{ localStorage.setItem(edKey(ed.slot),JSON.stringify({rows:edSerialize(),theme:ed.theme,ufoFire:ed.ufoFire,speed:ed.speed})); return true; }catch(e){ return false; }
}
let edSaveWarned=false;
function edAutoSave(){ if(ed.shared) return; if(!edSave()&&!edSaveWarned){ edSaveWarned=true; toast('LEVEL NOT SAVED IN THIS BROWSER<br>USE EXPORT TO KEEP IT',3200); } }
function edSnap(){ ed.undo.push(edSerialize().join('\n')); if(ed.undo.length>60) ed.undo.shift(); }
function edUndo(){
  if(!ed.undo.length){ edMsg('Nothing to undo.'); return; }
  edLoadRows(ed.undo.pop().split('\n')); edDraw(); edMsg('Undone.');
}
function edLoadSaved(slot){
  slot=slot||ed.slot;
  try{ const d=JSON.parse(localStorage.getItem(edKey(slot))||'null');
    const ok=d&&Array.isArray(d.rows)&&d.rows.length===ED_ROWS&&d.rows.every(r=>typeof r==='string'&&r.length<=ED_MAXW&&[...r].every(ch=>VALID.includes(ch)));
    if(ok){ edLoadRows(d.rows,Math.max(0,Math.min(ED_THEMES.length-1,d.theme|0)),d.ufoFire!==false,d.speed||1); return true; } }catch(e){}
  return false;
}
function edCount(ch){ let n=0; ed.rows.forEach(r=>r.forEach(c=>{ if(c===ch) n++; })); return n; }

function edDraw(){
  const W=ed.W; ec.width=W*CS; ec.height=ED_ROWS*CS;
  const x=ec.getContext('2d');
  x.fillStyle='#0d0d1a'; x.fillRect(0,0,ec.width,ec.height);
  x.font='bold 18px monospace'; x.textAlign='center'; x.textBaseline='middle';
  for(let r=0;r<ED_ROWS;r++) for(let c=0;c<W;c++){
    const ch=ed.rows[r][c], px=c*CS, py=r*CS;
    x.strokeStyle='rgba(255,255,255,.07)'; x.strokeRect(px+.5,py+.5,CS,CS);
    if(ch==='.') continue;
    const t=TOOLS.find(t=>t[0]===ch); const col=t?t[2]:'#fff';
    if(ch==='#'){ x.fillStyle='#a8452a'; x.fillRect(px+1,py+1,CS-1,CS-1); x.fillStyle='rgba(255,255,255,.18)'; x.fillRect(px+1,py+1,CS-1,4); x.fillStyle='rgba(0,0,0,.25)'; x.fillRect(px+1,py+CS-5,CS-1,5); x.fillStyle='#4a1b10'; x.fillRect(px+1,py+CS/2,CS-1,2); }
    else if(ch==='H'){ x.fillStyle='#6e4b45'; x.fillRect(px+1,py+1,CS-1,CS-1); x.strokeStyle='#ffd23f'; x.setLineDash([4,3]); x.strokeRect(px+3,py+3,CS-6,CS-6); x.setLineDash([]); }
    else if(ch==='C'){ x.fillStyle=col; x.fillRect(px+1,py+1,CS-1,CS-1); x.strokeStyle='#332211'; x.beginPath(); x.moveTo(px+6,py+4); x.lineTo(px+18,py+18); x.lineTo(px+12,py+30); x.stroke(); }
    else if(ch==='M'){ x.fillStyle=col; x.fillRect(px+1,py+8,CS-1,10); x.fillStyle='#fff'; x.fillText('↔',px+CS/2,py+26); }
    else if(ch==='L'){ x.strokeStyle=col; x.lineWidth=3; x.beginPath(); x.moveTo(px+8,py); x.lineTo(px+8,py+CS); x.moveTo(px+CS-8,py); x.lineTo(px+CS-8,py+CS); for(let y=6;y<CS;y+=10){ x.moveTo(px+8,py+y); x.lineTo(px+CS-8,py+y); } x.stroke(); x.lineWidth=1; }
    else if(ch==='^'){ x.fillStyle=col; x.beginPath(); x.moveTo(px+4,py+CS-2); x.lineTo(px+CS/2,py+4); x.lineTo(px+CS-4,py+CS-2); x.fill(); x.fillStyle='#ffd23f'; x.beginPath(); x.moveTo(px+11,py+CS-2); x.lineTo(px+CS/2,py+14); x.lineTo(px+CS-11,py+CS-2); x.fill(); }
    else if(ch==='~'){ x.fillStyle=col; x.globalAlpha=.8; x.fillRect(px+1,py+7,CS-1,CS-7); x.globalAlpha=1; }
    else if(ch==='Z'){ x.fillStyle=col; x.fillRect(px+3,py+1,CS-6,CS-1); x.fillStyle='#2a1808'; for(let bx=8;bx<CS-6;bx+=8) x.fillRect(px+bx,py+1,3,CS-1); }
    else if(ch==='='){ x.fillStyle='#c9ceda'; x.fillRect(px+8,py+CS-10,CS-16,8); x.fillStyle=col; x.fillRect(px+3,py+CS-18,CS-6,8); }
    else if(ch==='Q'){ x.fillStyle=col; x.fillRect(px+1,py+5,CS-1,CS-5); x.strokeStyle='#7a5014'; x.lineWidth=2; for(let y=12;y<CS;y+=8){ x.beginPath(); x.moveTo(px+3,py+y); x.quadraticCurveTo(px+CS/2,py+y-4,px+CS-3,py+y); x.stroke(); } x.lineWidth=1; }
    else if(ch==='w'){ x.strokeStyle=col; x.lineWidth=3; for(let i=0;i<5;i++){ x.beginPath(); x.moveTo(px+5+i*6,py+CS-2); x.lineTo(px+7+i*5,py+8); x.stroke(); } x.lineWidth=1; }
    else { x.fillStyle=col; x.beginPath(); x.arc(px+CS/2,py+CS/2,CS/2-4,0,Math.PI*2); x.fill(); x.fillStyle='#000'; x.fillText(ch,px+CS/2,py+CS/2+1); }
  }
  $('eWlab').textContent=W+' x '+ED_ROWS;
}
function edBuildPalette(){
  const pal=$('ePal'); pal.innerHTML='';
  TOOLS.forEach(t=>{
    const b=document.createElement('button'); b.className='pbtn'+(t[0]===ed.tool?' sel':''); b.dataset.t=t[0];
    b.innerHTML='<span class="sw" style="background:'+t[2]+'"></span>'+t[1];
    b.addEventListener('click',()=>{ ed.tool=t[0]; [...pal.children].forEach(c=>c.classList.toggle('sel',c.dataset.t===ed.tool)); });
    pal.appendChild(b);
  });
}
function edPaintCell(r,c,ch){
  if(c<0||c>=ed.W||r<0||r>=ED_ROWS||ed.rows[r][c]===ch) return false;
  if(ch==='S'||ch==='D'||ch==='T') ed.rows.forEach(row=>{ for(let i=0;i<row.length;i++) if(row[i]===ch) row[i]='.'; });
  ed.rows[r][c]=ch; return true;
}
function edPaint(e){
  const rc=ec.getBoundingClientRect();
  const c=Math.floor((e.clientX-rc.left)/rc.width*ed.W), r=Math.floor((e.clientY-rc.top)/rc.height*ED_ROWS);
  const ch=ed.erase?'.':ed.tool; let changed=false;
  if(ed.last&&ch!=='S'&&ch!=='D'&&ch!=='T'){          /* fill the cells a fast drag skipped */
    let [r0,c0]=ed.last; const dr=Math.abs(r-r0), dc=Math.abs(c-c0), sr=r0<r?1:-1, sc=c0<c?1:-1; let err=dc-dr;
    for(;;){ changed=edPaintCell(r0,c0,ch)||changed; if(r0===r&&c0===c) break; const e2=2*err; if(e2>-dr){ err-=dr; c0+=sc; } if(e2<dc){ err+=dc; r0+=sr; } }
  } else changed=edPaintCell(r,c,ch);
  ed.last=[r,c];
  if(changed) edDraw();
}
ec.addEventListener('contextmenu',e=>e.preventDefault());
ec.addEventListener('pointerdown',e=>{ if(ed.pan||(e.button!==0&&e.button!==2)) return; edSnap(); ed.last=null; ed.painting=true; ed.erase=(e.button===2); try{ec.setPointerCapture(e.pointerId);}catch(_){} edPaint(e); });
ec.addEventListener('pointermove',e=>{ if(ed.painting) edPaint(e); });
ec.addEventListener('pointerup',()=>{ ed.painting=false; ed.last=null; });
ec.addEventListener('pointercancel',()=>{ ed.painting=false; ed.last=null; });

function edResize(d){
  const nw=Math.max(ED_MINW,Math.min(ED_MAXW,ed.W+d));
  if(nw===ed.W) return;
  edSnap();
  ed.rows.forEach((row,r)=>{ if(nw<row.length) row.length=nw; else while(row.length<nw) row.push(r===ED_ROWS-1?'#':'.'); });
  ed.W=nw; edDraw();
  const lost=['S','D','T'].filter(k=>!edCount(k)).map(k=>({S:'Start',D:'Door',T:'Trophy'})[k]);
  edMsg(lost.length?'Cut off: '+lost.join(', ')+' - place '+(lost.length>1?'them':'it')+' again (or UNDO).':'');
}
function edValidate(){
  if(edCount('S')!==1) return 'Place exactly one Start (S).';
  if(edCount('D')!==1) return 'Place exactly one exit Door (D).';
  if(edCount('T')!==1) return 'Place exactly one Trophy (T) - it opens the door.';
  const sr=ed.rows.findIndex(r=>r.includes('S')), sc=ed.rows[sr].indexOf('S');
  if(sr===0||ed.rows[sr-1][sc]==='#') return 'The Start needs a free tile above it - the hero is taller than one tile.';
  if('^~wEUBKFX'.includes(ed.rows[sr-1][sc])) return 'Something deadly is right above the Start - the hero would die at once.';
  if(sr<ED_ROWS-1&&'^~w'.includes(ed.rows[sr+1][sc])) return 'The Start is standing on a hazard - move it.';
  for(let r=0;r<ED_ROWS-1;r++) for(let c=0;c<ed.W;c++) if('EK'.includes(ed.rows[r][c])&&ed.rows[r+1][c]!=='#') return 'Every '+(ed.rows[r][c]==='E'?'spider (E)':'totem (K)')+' needs a brick directly under it (column '+(c+1)+').';
  return '';
}
function edSolvableWarning(){
  return levelSolvable(edSerialize())?'':'This level may be unsolvable (Start → Trophy → Door path not found).';
}
function openEditor(){
  if(!ed.rows.length){ if(!edLoadSaved(ed.slot)) edBlank(40); }
  edPopulateTemplates();
  customMode=false; pauseRequested=false; state='editor'; hideOverlay(); edEl.style.display='flex';
  Object.keys(input).forEach(k=>input[k]=false);
  edBuildPalette(); edDraw(); edMsg('');
}
function exitEditor(){
  edEl.style.display='none'; customMode=false; loadLevel(0); state='title';
  showOverlay(TITLE0.title,TITLE0.sub,TITLE0.body,TITLE0.go);
}
function playCustom(fromMenu){
  if(fromMenu){ if(!ed.rows.length && !edLoadSaved(ed.slot)){ openEditor(); toast('NO SAVED LEVEL YET<br>BUILD ONE!',2200); return; } }
  const err=edValidate();
  if(err){ if(state!=='editor') openEditor(); edMsg(err); return; }
  if(!fromMenu){
    const w=edSolvableWarning();
    if(w && !edArmWarn('play',w)) return;
  }
  edAutoSave();
  edEl.style.display='none'; hideOverlay(); initAudio();
  customMode=true; pauseRequested=false; score=0; lives=3; nextLifeScore=LIFE_STEP;
  loadLevel(0,{name:'CUSTOM LEVEL',theme:ED_THEMES[Math.max(0,Math.min(ED_THEMES.length-1,ed.theme|0))],ufoFire:ed.ufoFire,speed:ed.speed||1,grid:edSerialize()});
  state='play'; toast('CUSTOM LEVEL<br>ESC = MENU',2200);
}

$('ePan').addEventListener('click',()=>{ ed.pan=!ed.pan; ed.painting=false; ec.classList.toggle('pan',ed.pan);
  $('ePan').textContent=ed.pan?'MODE: SCROLL':'MODE: PAINT'; edMsg(ed.pan?'Drag to scroll the grid. Tap MODE to paint again.':''); });
$('eW-').addEventListener('click',()=>edResize(-4));
$('eW+').addEventListener('click',()=>edResize(4));
$('eTheme').addEventListener('change',e=>{ ed.theme=+e.target.value; });
if($('eUfoFire')) $('eUfoFire').addEventListener('change',e=>{ ed.ufoFire=!!e.target.checked; });
if($('eSpeed')) $('eSpeed').addEventListener('change',e=>{ ed.speed=parseFloat(e.target.value)||1; });
if($('eSlot')) $('eSlot').addEventListener('change',e=>{ ed.slot=Math.max(1,Math.min(3,+e.target.value||1)); });
if($('eLoadSlot')) $('eLoadSlot').addEventListener('click',()=>{
  const slot=Math.max(1,Math.min(3,+($('eSlot')&&$('eSlot').value)||1));
  ed.slot=slot;
  if(edLoadSaved(slot)){ ed.shared=false; edSnap(); edDraw(); edMsg('Loaded Slot '+slot+'.'); }
  else { edMsg('Slot '+slot+' is empty. Build and press SAVE to fill it.'); }
});
if($('eLoadTpl')) $('eLoadTpl').addEventListener('click',()=>{
  const idx=Math.max(0,Math.min(CAMPAIGN_LEN-1,+($('eTemplate')&&$('eTemplate').value)||0));
  const L=LEVELS[idx];
  const lines=L.grid.map(r=>r.slice(0,ED_MAXW));
  edSnap(); edLoadRows(lines,idx<3?idx:(idx%ED_THEMES.length),L.ufoFire!==false,Math.min(1.5,+(L.speed||1).toFixed(2)));
  ed.shared=false; edDraw(); edMsg('Loaded Level '+(idx+1)+' template'+(L.grid[0].length>ED_MAXW?' (trimmed to '+ED_MAXW+' cols)':'')+'.');
});
$('ePlay').addEventListener('click',()=>playCustom(false));
$('eSave').addEventListener('click',()=>{
  const w=edSolvableWarning();
  if(w && !edArmWarn('save',w)) return;
  ed.shared=false; edMsg(edSave()?'Saved to Slot '+ed.slot+' in this browser.':'Could not save here - use EXPORT to keep your level.');
});
let clearArmed=0;
$('eClear').addEventListener('click',()=>{
  const b=$('eClear');
  if(!clearArmed){ clearArmed=setTimeout(()=>{ clearArmed=0; b.textContent='CLEAR'; },3000); b.textContent='CLICK AGAIN TO CLEAR'; return; }
  clearTimeout(clearArmed); clearArmed=0; b.textContent='CLEAR';
  edSnap(); edBlank(ed.W); edDraw(); edMsg('Cleared. UNDO brings it back.'); });
$('eUndo').addEventListener('click',edUndo);
$('eExit').addEventListener('click',()=>{ edAutoSave(); exitEditor(); });
$('eBack').addEventListener('click',()=>{ edAutoSave(); exitEditor(); });
$('eExport').addEventListener('click',()=>{
  eText.value='THEME:'+ed.theme+'|UFO:'+(ed.ufoFire?1:0)+'|SPD:'+(ed.speed||1)+'\n'+edSerialize().join('\n'); eText.select();
  let ok=false; try{ navigator.clipboard.writeText(eText.value).then(()=>edMsg('Level text copied. Keep it somewhere safe!'),()=>edMsg('Level text is in the box below - copy it.')); ok=true; }catch(e){}
  if(!ok) edMsg('Level text is in the box below - copy it.');
});
/* parse level text (IMPORT box or a shared link): returns {lines,theme,ufoFire,speed} or {err} */
function edParseText(text,theme,ufoFire,speed){
  let raw=String(text).replace(/\t/g,'    ').split(/\r?\n/);
  while(raw.length&&raw[0]==='') raw.shift(); while(raw.length&&raw[raw.length-1]==='') raw.pop();   /* rows of spaces still count */
  if(raw.length&&/^\s*THEME:/i.test(raw[0])){
    const hdr=raw.shift().trim();
    const tm=/THEME:(\d+)/i.exec(hdr); if(tm) theme=Math.max(0,Math.min(ED_THEMES.length-1,parseInt(tm[1],10)||0));
    const um=/UFO:([01])/i.exec(hdr); if(um) ufoFire=um[1]==='1';
    const sm=/SPD:([0-9.]+)/i.exec(hdr); if(sm) speed=Math.max(0.5,Math.min(2,parseFloat(sm[1])||1));
  }
  let lines=raw.map(l=>l.trim()).filter(l=>l.length);
  if(lines.length!==ED_ROWS&&raw.length===ED_ROWS) lines=raw.map(l=>l.replace(/\s+$/,'').replace(/ /g,'.'));   /* spaces used for empty cells */
  lines=lines.map(l=>l.replace(/W/g,'w'));
  if(lines.length!==ED_ROWS) return {err:'Import needs exactly '+ED_ROWS+' rows of text (found '+lines.length+'). Use . for empty cells.'};
  for(const l of lines) for(const ch of l) if(VALID.indexOf(ch)<0) return {err:'Unknown character "'+ch+'" in the level text.'};
  const w=Math.max(...lines.map(l=>l.length));
  if(w<ED_MINW||w>ED_MAXW) return {err:'Level width must be between '+ED_MINW+' and '+ED_MAXW+'.'};
  return {lines,theme,ufoFire,speed};
}
$('eImport').addEventListener('click',()=>{
  const r=edParseText(eText.value,ed.theme,ed.ufoFire,ed.speed); if(r.err){ edMsg(r.err); return; }
  edSnap(); edLoadRows(r.lines,r.theme,r.ufoFire,r.speed); edDraw(); edMsg('Imported. UNDO goes back.');
});
/* ---- share a level by link: the level travels inside the link itself (no server) ----
   format: #L=<base64url of "1|theme|row/row/..."> with runs of 3+ equal tiles written as tile+count (tiles are never digits) */
const SHARE_MAX=6000;
function edPack(){ const rows=edSerialize().map(r=>r.replace(/(.)\1{2,}/g,(m,c)=>c+m.length)); return '1|'+ed.theme+'|'+rows.join('/'); }
function b64url(str){ return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function unb64url(str){ str=str.replace(/-/g,'+').replace(/_/g,'/'); while(str.length%4) str+='='; return atob(str); }
function edShareLink(){ return location.origin+location.pathname+'#L='+b64url(edPack()); }
function edUnpack(code){
  if(typeof code!=='string'||code.length>SHARE_MAX||!/^[A-Za-z0-9_-]+$/.test(code)) return {err:'This share link is broken or too long.'};
  let txt; try{ txt=unb64url(code); }catch(e){ return {err:'This share link is broken.'}; }
  const m=/^1\|([0-9]+)\|([^|]*)$/.exec(txt); if(!m) return {err:'This share link is broken.'};
  const rows=m[2].split('/').map(r=>r.replace(/(\D)(\d+)/g,(x,c,n)=>{ n=+n; return n>ED_MAXW?'':c.repeat(n); }));
  return edParseText(rows.join('\n'),Math.max(0,Math.min(ED_THEMES.length-1,+m[1])),ed.ufoFire,ed.speed);
}
$('eShare').addEventListener('click',()=>{
  const err=edValidate(); if(err){ edMsg('Fix this before sharing: '+err); return; }
  const w=edSolvableWarning();
  if(w && !edArmWarn('share',w)) return;
  const link=edShareLink(); eText.value=link; try{ eText.select(); }catch(_){}
  let ok=false; try{ navigator.clipboard.writeText(link).then(()=>edMsg('Share link copied! Anyone who opens it can play your level.'),()=>edMsg('Share link is in the box below - copy it.')); ok=true; }catch(e){}
  if(!ok) edMsg('Share link is in the box below - copy it.');
});
/* publish modal (Google sign-in ONLY) */
const pubPanel=$('pubPanel');
function syncPubAuthUi(){
  if(!pubPanel) return;
  const note=$('pubAuthNote'), sub=$('pubSubmit'), gbtn=$('pubGoogle'), hasG=Account.providers.includes('google');
  const tIn=$('pubTitle'), dIn=$('pubDesc');
  const isGoogle=Account.signedIn&&Account.provider==='google';
  if(tIn) tIn.style.display=isGoogle?'':'none';
  if(dIn) dIn.style.display=isGoogle?'':'none';
  if(isGoogle){
    note.textContent='Publishing as '+((Account.nickname||'EXPLORER').toUpperCase())+' (Google). Only your nickname is shown publicly.';
    sub.style.display=''; gbtn.style.display='none';
  } else if(Account.signedIn){
    note.textContent='You are signed in with '+String(Account.provider||'').toUpperCase()+'. Publishing levels requires Google sign-in.';
    sub.style.display='none'; gbtn.style.display=hasG?'':'none';
  } else if(hasG){
    note.textContent='Sign in with Google to publish your level to the Community Levels page.';
    sub.style.display='none'; gbtn.style.display='';
  } else {
    note.textContent='Publishing requires Google sign-in on the Cloudflare-hosted game (API unavailable here).';
    sub.style.display='none'; gbtn.style.display='none';
  }
}
function openPubPanel(){
  if(!pubPanel) return;
  const err=edValidate(); if(err){ edMsg('Fix this before publishing: '+err); return; }
  const w=edSolvableWarning();
  if(w && !edArmWarn('publish',w)) return;
  $('pubMsg').className=''; $('pubMsg').textContent='';
  $('pubMeta').textContent=ed.W+'x'+ED_ROWS+' · Theme '+(ed.theme+1)+' · UFO Lasers: '+(ed.ufoFire?'ON':'OFF')+' · Speed: '+(ed.speed||1)+'x';
  syncPubAuthUi();
  pubPanel.style.display='flex';
  if(Account.signedIn&&Account.provider==='google'){ try{ $('pubTitle').focus(); }catch(_){} }
}
function closePubPanel(){ if(pubPanel) pubPanel.style.display='none'; try{ $('pubTitle').blur(); $('pubDesc').blur(); }catch(_){} }
async function submitPublish(){
  const msg=$('pubMsg'), btn=$('pubSubmit');
  msg.className=''; msg.textContent='';
  const title=String($('pubTitle').value||'').trim(), description=String($('pubDesc').value||'').trim();
  if(title.length<3){ msg.textContent='Title must be at least 3 characters.'; return; }
  btn.disabled=true; btn.textContent='PUBLISHING...';
  const res=await Account.publishLevel({ title, description, theme:ed.theme, ufoFire:!!ed.ufoFire, speed:ed.speed||1, rows:edSerialize() });
  btn.disabled=false; btn.textContent='PUBLISH';
  if(res.error){ msg.textContent=res.error; return; }
  msg.className='ok'; msg.textContent='Published! Players can now find and play it on Community Levels.';
  $('pubTitle').value=''; $('pubDesc').value='';
  toast('LEVEL PUBLISHED!<br>OPEN COMMUNITY TO SEE IT',2600);
}
if(pubPanel){
  $('pubCancel').addEventListener('click',closePubPanel);
  $('pubSubmit').addEventListener('click',submitPublish);
  $('pubGoogle').addEventListener('click',()=>{ edAutoSave(); location.href=BASE_PATH+'api/auth/google/start'; });
}
if($('ePublish')) $('ePublish').addEventListener('click',openPubPanel);

/* opening a share link (#L=), published level (#P=<id>), editor copy (#E=<id>), or direct editor (#edit) */
function openSharedFromHash(){
  const h=(typeof location!=='undefined'&&location.hash)||'';
  if(h==='#edit'){
    try{ if(history.replaceState) history.replaceState(null,'',location.pathname+location.search); }catch(_){}
    openEditor(); return;
  }
  const pubM=/^#(P|E)=([1-9]\d{0,9})$/.exec(h);
  if(pubM){
    const mode=pubM[1], id=pubM[2];
    try{ if(history.replaceState) history.replaceState(null,'',location.pathname+location.search); }catch(_){}
    Account.api('levels/'+id).then(async r=>{
      if(!r.ok) throw new Error('not found');
      const d=await r.json();
      const parsed=edParseText(Array.isArray(d.rows)?d.rows.join('\n'):'',d.theme,d.ufoFire,d.speed);
      if(parsed.err) throw new Error(parsed.err);
      if(mode==='E'){
        edLoadRows(parsed.lines,parsed.theme,parsed.ufoFire,parsed.speed);
        ed.shared=true; ed.undo=[];
        openEditor(); edMsg('Loaded "'+d.title+'" by '+d.author+'. Edit and SAVE to keep your own copy.');
      } else {
        customMode=true; pauseRequested=false; score=0; lives=3; nextLifeScore=LIFE_STEP;
        loadLevel(0,{name:d.title,theme:ED_THEMES[Math.max(0,Math.min(ED_THEMES.length-1,parsed.theme|0))],ufoFire:parsed.ufoFire!==false,speed:parsed.speed||1,grid:parsed.lines});
        state='play'; hideOverlay();
        toast(d.title.toUpperCase()+'<br>BY '+String(d.author||'EXPLORER').toUpperCase(),2800);
        Account.api('levels/'+id+'/play',{method:'POST'}).catch(()=>{});
      }
    }).catch(()=>{ toast('COULD NOT LOAD COMMUNITY LEVEL',2400); });
    return;
  }
  if(h.slice(0,3)!=='#L=') return;
  try{ if(typeof history!=='undefined'&&history.replaceState) history.replaceState(null,'',location.pathname+location.search); }catch(_){}
  const r=edUnpack(h.slice(3));
  if(r.err){ toast(r.err.toUpperCase(),2600); return; }
  edLoadRows(r.lines,r.theme); ed.shared=true; ed.undo=[];
  openEditor(); edMsg('Shared level loaded. TEST PLAY to try it - press SAVE to keep it (your own level is untouched until then).');
}

/* title-screen buttons */
['oCont','oDaily','oNew','oEdit','oCustom','oCommunity','oLead','oKeys','oReset'].forEach(id=>{ if($(id)) $(id).addEventListener('pointerdown',e=>e.stopPropagation()); });
if($('oDaily')) $('oDaily').addEventListener('click',()=>{ initAudio(); startDaily(); });
if($('oCont')) $('oCont').addEventListener('click',()=>{ initAudio(); startGame(Math.max(0,Math.min(998,Store.data.unlocked-1))); });
$('oEdit').addEventListener('click',()=>{ initAudio(); openEditor(); });
$('oNew').addEventListener('click',()=>{ initAudio(); startGame(0); });
$('oCustom').addEventListener('click',()=>{ initAudio(); playCustom(true); });
if($('oLead')) $('oLead').addEventListener('click',()=>{ initAudio(); openLeaderboard(); });
if($('oKeys')) $('oKeys').addEventListener('click',()=>{ initAudio(); openKeysPanel(); });
let resetArmed=0;
$('oReset').addEventListener('click',async ()=>{
  const b=$('oReset');
  if(!resetArmed){ resetArmed=setTimeout(()=>{ resetArmed=0; b.textContent=Account.signedIn?'RESET PROGRESS':'RESET PROGRESS (LOCAL)'; },3000); b.textContent='CLICK AGAIN TO CONFIRM'; return; }
  clearTimeout(resetArmed); resetArmed=0;
  if(Account.signedIn){
    const ok=await Account.resetProgress();
    if(!ok){ toast('COULD NOT RESET CLOUD SAVE<br>TRY AGAIN ONLINE',2200); b.textContent='RESET PROGRESS'; return; }
    Store.reset(); refreshMenu(); toast('PROGRESS RESET (LOCAL + CLOUD)',2000);
  } else {
    Store.reset(); refreshMenu(); toast('LOCAL PROGRESS RESET',1600);
  }
  b.textContent=Account.signedIn?'RESET PROGRESS':'RESET PROGRESS (LOCAL)';
});

/* ============================== PAUSE / MAIN MENU ============================== */
const pauseEl=$('pause');
let pausedFrom='play';
function pauseGame(){
  if(state!=='play'&&state!=='interlude') return;
  pausedFrom=state; state='paused'; Object.keys(input).forEach(k=>input[k]=false);
  $('pEditor').style.display=customMode?'':'none';
  $('pRestart').style.display=pausedFrom==='interlude'?'none':'';
  $('pRestart').textContent=customMode?'RESTART LEVEL':'RESTART LEVEL (-1 LIFE)';
  syncMuteUi();
  if($('pVol')) $('pVol').value=String(Math.round(Store.data.vol*100));
  if($('pVolLab')) $('pVolLab').textContent=Math.round(Store.data.vol*100)+'%';
  pauseEl.style.display='flex';
  try{ $('pResume').focus(); }catch(_){}
}
function resumeGame(){
  if(state!=='paused') return;
  pauseEl.style.display='none'; P.jbuf=0; Object.keys(input).forEach(k=>input[k]=false); state=pausedFrom; pausedFrom='play';
  if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
}
function goMainMenu(){
  pausedFrom='play'; interNext=-1;
  pauseRequested=false; pauseEl.style.display='none'; recordProgress(false);       /* keeps the high score; unlocked levels are already saved */
  customMode=false; loadLevel(0); state='title';
  showOverlay(TITLE0.title,TITLE0.sub,TITLE0.body,TITLE0.go);
}
$('hMenu').addEventListener('click',e=>{ e.currentTarget.blur(); requestPause(); });
if($('hMute')) $('hMute').addEventListener('click',e=>{ e.currentTarget.blur(); initAudio(); toggleMute(); });
if($('pMute')) $('pMute').addEventListener('click',()=>{ initAudio(); toggleMute(); });
if($('pAmb')) $('pAmb').addEventListener('click',()=>{ initAudio(); Store.data.amb=!Store.data.amb; Store.save(); applyVol(); syncMuteUi(); });
if($('pVol')) $('pVol').addEventListener('input',e=>{
  const pct=Math.max(0,Math.min(100,+e.target.value||0));
  Store.data.vol=pct/100; if(pct>0&&muted) muted=false; Store.data.muted=muted; Store.save();
  if($('pVolLab')) $('pVolLab').textContent=pct+'%';
  applyVol(); syncMuteUi();
});
if($('pKeys')) $('pKeys').addEventListener('click',openKeysPanel);
$('pResume').addEventListener('click',resumeGame);
$('pMenu').addEventListener('click',goMainMenu);
function fxLabel(){ $('pFx').textContent='EFFECTS: '+(Store.data.fx?'ON':'OFF'); }
$('pFx').addEventListener('click',()=>{ Store.data.fx=!Store.data.fx; Store.save(); fxLabel(); shakeT=0; hitStopT=0; });
fxLabel(); syncMuteUi();
$('pRestart').addEventListener('click',()=>{
  pauseEl.style.display='none'; Object.keys(input).forEach(k=>input[k]=false); pausedFrom='play';
  if(customMode){ playCustom(false); return; }
  lives--; deathsThisLevel++; updateHud();
  if(lives<=0){ state='over'; pauseRequested=false; recordProgress(false); showOverlay('GAME OVER','FINAL SCORE '+String(score).padStart(6,'0'),'Your hero met a dangerous end.<br>Try again?',TAP()+' TO RETRY LEVEL '+(lvlIdx+1)); return; }
  score=levelStartScore; const keepDeaths=deathsThisLevel; loadLevel(lvlIdx); deathsThisLevel=keepDeaths; enterPlay(); toast('RESTART - LEVEL '+(lvlIdx+1)+'<br>'+lives+' LIVES LEFT',1800);
});
$('pEditor').addEventListener('click',()=>{ pauseEl.style.display='none'; openEditor(); });

/* ============================== BOOT ============================== */
loadLevel(0); state='title'; updateHud(); refreshMenu(); $('hud').style.visibility='hidden';
if(saveTampered) toast('SAVE DATA WAS MODIFIED<br>PROGRESS RESET',2800);
openSharedFromHash();                                   /* a #L= share link opens that level in the editor */
Account.init();                                         /* optional sign-in, only where the Cloudflare API exists */
requestAnimationFrame(frame);
})();
