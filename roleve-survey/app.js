{
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
const CFG_KEY='roleve-cfg';
const CFG=(()=>{try{return{dp:2,...JSON.parse(localStorage.getItem(CFG_KEY)||'{}')}}catch(e){return{dp:2}}})();
const saveCfg=()=>{try{localStorage.setItem(CFG_KEY,JSON.stringify(CFG))}catch(e){}};
const f2=v=>(+v).toFixed(CFG.dp===3?3:2);
const r2=v=>Math.round(v*1000)/1000;
const r3=r2;
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const KINDS=['Condition','Measured','Dilapidation','Damp & defects','Pre-purchase','Other'];
const ELEMENTS=['Walls','Ceiling','Floor','Windows','Doors','Roof','Damp','Services','Joinery','Structure','Other'];
const RATING={1:'No repair needed',2:'Repair, not urgent',3:'Urgent or serious'};
const PIN={defect:'Defect',note:'Note',photo:'Photo'};
const framed=(()=>{try{return window.top!==window.self}catch(e){return true}})();
const capUse=n=>{try{return window.claude&&typeof claude.use==='function'?claude.use(n).catch(()=>null):Promise.resolve(null)}catch(e){return Promise.resolve(null)}};

/* ---------- storage: IndexedDB on the phone, mirrored to the Claude account when available ---------- */
const Store={db:null,mem:new Map(),ph:new Map(),
 async open(){try{this.db=await new Promise((res,rej)=>{const r=indexedDB.open('roleve-survey',1);r.onupgradeneeded=()=>{r.result.createObjectStore('sv',{keyPath:'id'});r.result.createObjectStore('ph')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}catch(e){this.db=null}},
 tx(st,mode,fn){return new Promise((res,rej)=>{const t=this.db.transaction(st,mode);const r=fn(t.objectStore(st));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error)})},
 async all(){if(this.db)try{return await this.tx('sv','readonly',s=>s.getAll())||[]}catch(e){}return[...this.mem.values()]},
 async put(sv){this.mem.set(sv.id,sv);if(this.db)try{await this.tx('sv','readwrite',s=>s.put(JSON.parse(JSON.stringify(sv))))}catch(e){}},
 async del(id){this.mem.delete(id);if(this.db)try{await this.tx('sv','readwrite',s=>s.delete(id))}catch(e){}},
 async putPh(id,d){this.ph.set(id,d);if(this.db)try{await this.tx('ph','readwrite',s=>s.put(d,id))}catch(e){}},
 async getPh(id){if(this.ph.has(id))return this.ph.get(id);if(!this.db)return null;try{const d=await this.tx('ph','readonly',s=>s.get(id));if(d)this.ph.set(id,d);return d||null}catch(e){return null}}
};
const Cloud={db:null,uid:null,on:false,timers:{},
 path(id){return 'data/users/'+this.uid+'/'+id},
 async init(){try{const[db,user]=await Promise.all([capUse('db'),capUse('user')]);if(!db||!user)return;const id=await user.id();if(!id)return;this.db=db;this.uid=id;
  const snap=await db.collection('data/users/'+id).get();const remote={};let changed=false;
  for(const d of snap.docs){const v=d.data();if(!v||typeof v.j!=='string')continue;let sv;try{sv=JSON.parse(v.j)}catch(e){continue}if(!sv||!sv.id||!Array.isArray(sv.rooms))continue;norm(sv);remote[sv.id]=sv.updated||0;
   const i=S.list.findIndex(x=>x.id===sv.id);if(i<0||(sv.updated||0)>(S.list[i].updated||0)){if(i<0)S.list.push(sv);else S.list[i]=sv;await Store.put(sv);changed=true}}
  if(!(snap.metadata&&snap.metadata.fromCache))for(const sv of S.list)if(!(sv.id in remote)||(sv.updated||0)>remote[sv.id])this.push(sv);
  this.on=true;if(changed&&S.view==='home')render();const st=$('#store');if(st)st.textContent=storeText()}catch(e){this.db=null}},
 push(sv){if(!this.db)return;clearTimeout(this.timers[sv.id]);this.timers[sv.id]=setTimeout(()=>{this.db.doc(this.path(sv.id)).set({j:JSON.stringify(sv),u:sv.updated||0}).catch(()=>{})},1200)},
 del(id){if(this.db)this.db.doc(this.path(id)).delete().catch(()=>{})}
};
const storeText=()=>Cloud.on?'Saved on this phone and synced to your Claude account. Photos stay on the phone that took them, so keep a backup file.':'Saved on this phone only. Export a backup file now and then.';

/* ---------- downloads ---------- */
let DL=null;capUse('downloads').then(d=>{DL=d});
async function offer(name,data){
 if(DL){try{await DL.save({filename:name,data});toast('Saved '+name);return}catch(e){if(e&&e.code==='declined')return;if(e&&e.code==='rate_limited'){toast('One moment, then try again');return}}}
 if(!framed){const b=data instanceof Blob?data:new Blob([data]);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return}
 const txt=typeof data==='string'?data:await data.text();
 sheet(`<div class=stack><h2>${esc(name)}</h2><p class=mut>Saving files is not available here. Copy the text and paste it into a new file named <b>${esc(name)}</b>.</p><textarea class=pre readonly id=cpTxt></textarea><div class=row><button class="btn go" id=cpBtn>Copy</button><button class="btn ghost" data-act=close>Close</button></div></div>`,p=>{const t=p.querySelector('#cpTxt');t.value=txt;p.querySelector('#cpBtn').onclick=async()=>{try{await navigator.clipboard.writeText(txt);toast('Copied')}catch(e){t.select();try{document.execCommand('copy');toast('Copied')}catch(_){toast('Select the text and copy it')}}}});
}

/* ---------- app shell ---------- */
const APPV='5.2.1';
let INST=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST=e;if(S.view==='home')render()});
window.addEventListener('appinstalled',()=>{INST=null;toast('Installed. Open ROLEVE from your home screen.')});
const calNote=()=>{const st=calState();return st.ready?`<p style="margin-top:6px"><span class="tag ok">Calibrated</span> <button class=lnk data-act=calib>Check calibration</button></p>`:`<p style="margin-top:6px"><span class="tag warn">${st.c.pivot||st.c.scale?'Calibration incomplete or old':'Phone not calibrated'}</span> <button class=lnk data-act=calib>Calibrate</button></p>`};

/* ---------- state ---------- */
const S={list:[],sv:null,room:null,view:'home',tab:'walls',turn:'R',ang:90,ar:false,T:null,freeze:null,st:'col',pend:null,lvl:null,ftab:'rooms',fsel:null,zone:'',mHow:'d2',mSide:'L',tie:false,fT:null,ffreeze:null,prev:'survey',allEls:false,sec:{col:{b:40,h:60,shape:'rect',rot:0},wall:{b:20,h:0},beam:{b:30,h:60},shear:{b:25,h:0},open:{b:100,h:100}}};
const getLast=()=>{try{return JSON.parse(localStorage.getItem('roleve-last')||'null')}catch(e){return null}};
const setLast=()=>{try{localStorage.setItem('roleve-last',JSON.stringify({sv:S.sv&&S.sv.id,room:S.room&&S.room.id,view:S.view}))}catch(e){}};
let saveT=null;
function save(now){const sv=S.sv;if(!sv)return;if(typeof histRec==='function')histRec();sv.updated=Date.now();clearTimeout(saveT);const go=()=>{Store.put(sv);Cloud.push(sv)};if(now)go();else saveT=setTimeout(go,300)}
function newRoom(sv){const n=sv.rooms.length+1;return{id:uid(),name:'Room '+n,level:(sv.rooms[sv.rooms.length-1]||{}).level||'Ground floor',zone:(sv.rooms[sv.rooms.length-1]||{}).zone||'',ties:[],pos:null,h:2.7,pts:[],closed:false,mis:null,open:[],pins:[],els:[],grid:{x:[],y:[]},notes:''}}
function newSurvey(){return{id:uid(),name:'New survey',addr:'',kind:'Condition',date:today(),client:'',rooms:[],ctrl:[],checks:[],updated:Date.now()}}

/* ---------- geometry ---------- */
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
function walls(r){const n=r.pts.length,w=[];for(let i=0;i<n-1;i++)w.push([i,i+1]);if(r.closed&&n>=3)w.push([n-1,0]);return w}
function sArea(p){let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i].x*q.y-q.x*p[i].y}return a/2}
const area=r=>r.closed&&r.pts.length>=3?Math.abs(sArea(r.pts)):0;
const perim=r=>walls(r).reduce((s,[a,b])=>s+dist(r.pts[a],r.pts[b]),0);
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
function turnDeg(){return S.turn==='L'?-90:S.turn==='S'?0:S.turn==='R'?90:(+S.ang||0)}
function nextPt(r,L){const p=r.pts;if(!p.length)return{a:{x:0,y:0},b:{x:L,y:0}};const a=p[p.length-1];const d=p.length<2?0:ang(p[p.length-2],a)+turnDeg()*Math.PI/180;return{a,b:{x:a.x+L*Math.cos(d),y:a.y+L*Math.sin(d)}}}
function rebuild(lens,angs){const p=[{x:0,y:0}];for(let i=0;i<lens.length;i++){const a=p[p.length-1];p.push({x:a.x+lens[i]*Math.cos(angs[i]),y:a.y+lens[i]*Math.sin(angs[i])})}return p}
function bowditch(p){/* p ends near p[0]; spread the gap over the walls in proportion to length, drop the duplicate end */
 const n=p.length,e={x:p[n-1].x-p[0].x,y:p[n-1].y-p[0].y},mis=Math.hypot(e.x,e.y);let tot=0;for(let i=1;i<n;i++)tot+=dist(p[i-1],p[i]);let c=0;const q=[{...p[0]}];
 for(let i=1;i<n;i++){c+=dist(p[i-1],p[i]);q.push({x:r2(p[i].x-e.x*c/tot),y:r2(p[i].y-e.y*c/tot)})}q.pop();return{pts:q,mis}}
function closeRoom(r){const p=r.pts,n=p.length;if(n<3){toast('Add at least 3 walls first');return}
 let tot=0;for(let i=1;i<n;i++)tot+=dist(p[i-1],p[i]);const gap=dist(p[n-1],p[0]);
 if(n>=4&&gap<Math.max(.3,.08*tot)){const b=bowditch(p);r.pts=b.pts;r.mis=b.mis;r.closed=true;r.calc=false;toast(gap<.005?'Room closed exactly':'Room closed. Misclosure '+(b.mis*100).toFixed(1)+' cm, spread over the walls')}
 else{r.closed=true;r.mis=null;r.calc=true;toast('Room closed. Last wall calculated: '+f2(gap)+' m')}
 r.open=r.open.filter(o=>o.w<walls(r).length)}
function squareUp(r){const w=walls(r);if(w.length<2)return;const a0=ang(r.pts[w[0][0]],r.pts[w[0][1]]);const lens=[],angs=[];
 for(const[a,b]of w){lens.push(dist(r.pts[a],r.pts[b]));const t=ang(r.pts[a],r.pts[b])-a0;angs.push(a0+Math.round(t/(Math.PI/2))*Math.PI/2)}
 let p=rebuild(lens,angs);const o=r.pts[0];p=p.map(q=>({x:r2(q.x+o.x),y:r2(q.y+o.y)}));
 if(r.closed){const b=bowditch(p);r.pts=b.pts;r.mis=b.mis}else r.pts=p;toast('Walls squared to 90°')}
function setWallLen(r,i,L){const w=walls(r)[i];if(!w)return;const[a,b]=w,A=r.pts[a],B=r.pts[b],old=dist(A,B);if(!(L>0)||!old)return;
 const u={x:(B.x-A.x)/old,y:(B.y-A.y)/old},d={x:u.x*(L-old),y:u.y*(L-old)};
 if(b===0){r.pts[a]={x:r2(A.x-d.x),y:r2(A.y-d.y)};return}
 for(let k=b;k<r.pts.length;k++)r.pts[k]={x:r2(r.pts[k].x+d.x),y:r2(r.pts[k].y+d.y)}}

/* ---------- structure: columns, walls, beams, shear walls, slab openings, gridlines ---------- */
const ST={col:{n:'Column',p:'C'},wall:{n:'Wall',p:'W'},beam:{n:'Beam',p:'B'},shear:{n:'Shear wall',p:'SW'},open:{n:'Slab opening',p:'O'}};
const LIN=t=>t==='wall'||t==='beam'||t==='shear';
function norm(sv){if(!sv||!Array.isArray(sv.rooms))return sv;sv.ctrl=Array.isArray(sv.ctrl)?sv.ctrl:[];sv.checks=Array.isArray(sv.checks)?sv.checks:[];for(const r of sv.rooms){r.ties=Array.isArray(r.ties)?r.ties:[];r.zone=r.zone||'';r.els=Array.isArray(r.els)?r.els:[];r.grid=r.grid&&Array.isArray(r.grid.x)&&Array.isArray(r.grid.y)?r.grid:{x:[],y:[]};r.pins=r.pins||[];r.open=r.open||[];r.pts=r.pts||[];r.txt=Array.isArray(r.txt)?r.txt:[];r.dims=Array.isArray(r.dims)?r.dims:[]}return sv}
const gLab=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
const secTxt=e=>e.t==='col'?(e.shape==='round'?'Ø'+e.b:e.b+'×'+e.h):e.t==='open'||e.t==='beam'?e.b+'×'+(e.h||'?'):'t'+e.b;
const elLen=e=>LIN(e.t)?Math.hypot(e.x2-e.x,e.y2-e.y):0;
const elPts=e=>LIN(e.t)?[{x:e.x,y:e.y},{x:e.x2,y:e.y2}]:[{x:e.x,y:e.y}];
function nextLab(r,t){let n=0;for(const e of r.els)if(e.t===t){const m=String(e.lab||'').match(/(\d+)$/);if(m)n=Math.max(n,+m[1])}return ST[t].p+(n+1)}
function gridRef(r,x,y){const g=r.grid;const near=(arr,v)=>{let bi=-1,bd=1e9;arr.forEach((a,i)=>{const d=Math.abs(v-a);if(d<bd){bd=d;bi=i}});return bi<0?null:{i:bi,d:v-arr[bi]}};
 const nx=near(g.x,x),ny=near(g.y,y);if(!nx||!ny)return f2(x)+', '+f2(y)+' m';const o=d=>Math.abs(d)<.005?'':(d>0?' +':' −')+Math.abs(d).toFixed(2);return gLab(ny.i)+o(ny.d)+' / '+(nx.i+1)+o(nx.d)}
function snapPt(r,q,T,ex){const th=Math.max(.06,22/T.s);let best=null,bd=th;const cand=[];r.grid.x.forEach(x=>r.grid.y.forEach(y=>cand.push({x,y})));r.els.forEach(e=>{if(e!==ex)cand.push(...elPts(e))});r.pts.forEach(p=>cand.push(p));
 for(const c of cand){const d=dist(c,q);if(d<bd){bd=d;best=c}}if(best)return{x:r2(best.x),y:r2(best.y)};
 let x=Math.round(q.x*20)/20,y=Math.round(q.y*20)/20;for(const gx of r.grid.x)if(Math.abs(gx-q.x)<th)x=gx;for(const gy of r.grid.y)if(Math.abs(gy-q.y)<th)y=gy;return{x:r2(x),y:r2(y)}}
function mkEl(r,t,a,b,s){s=s||S.sec[t];const e={id:'e'+uid(),t,lab:nextLab(r,t),x:r2(a.x),y:r2(a.y),b:+s.b||0,h:+s.h||0,n:''};if(t==='col'){e.shape=s.shape||'rect';e.rot=+s.rot||0}if(t==='open')e.rot=+s.rot||0;if(LIN(t)){e.x2=r2(b.x);e.y2=r2(b.y)}return e}
function placeAt(q){const r=S.room,t=S.st;let e;if(LIN(t)){if(!S.pend){S.pend=q;drawPlan();drawPanel();return}if(dist(S.pend,q)<.05){toast('Tap a different point for the end');return}e=mkEl(r,t,S.pend,q);S.pend=null}else e=mkEl(r,t,q);
 r.els.push(e);save();drawPlan();drawPanel();toast(e.lab+' '+secTxt(e)+' placed at '+gridRef(r,e.x,e.y))}
function gridFromCols(r){const cl=(v)=>{v=[...v].sort((a,b)=>a-b);const g=[];for(const x of v){const l=g[g.length-1];if(l&&x-l.m<.3){l.s+=x;l.n++;l.m=l.s/l.n}else g.push({s:x,n:1,m:x})}return g.map(q=>r2(q.m))};
 const c=r.els.filter(e=>e.t==='col');if(c.length<2){toast('Place at least two columns first');return false}r.grid={x:cl(c.map(e=>e.x)),y:cl(c.map(e=>e.y))};return true}
const spacings=a=>a.slice(1).map((v,i)=>+(v-a[i]).toFixed(3)).join(', ');
const parseSp=(s,x0)=>{const v=String(s).split(/[,;\s]+/).map(Number).filter(n=>n>0);if(!v.length)return[];const o=[x0];v.forEach(d=>o.push(r2(o[o.length-1]+d)));return o};
function stSVG(r,X,Y,T,C,o,st){let g='';const k=T.s/100,gr=r.grid||{x:[],y:[]},els=r.els||[];
 if(!o.small&&(!o.lay||o.lay.grid)&&gr.x.length&&gr.y.length){const P=[...r.pts,...els.flatMap(elPts)];const xs=[...gr.x,...P.map(p=>p.x)],ys=[...gr.y,...P.map(p=>p.y)];
  const L=X(Math.min(...xs))-36,R=X(Math.max(...xs))+14,Tp=Y(Math.min(...ys))-36,Bt=Y(Math.max(...ys))+14,dl=';stroke-dasharray:14 4 2 4',ft=';font:700 12px Barlow,sans-serif';
  gr.x.forEach((x,i)=>{g+=`<line x1="${X(x)}" y1="${Tp}" x2="${X(x)}" y2="${Bt}" ${st(0,C.gl,1,dl)}/><circle cx="${X(x)}" cy="${Tp-11}" r="11" ${st(C.paper,C.gl,1.5)}/><text x="${X(x)}" y="${Tp-10.5}" text-anchor="middle" dominant-baseline="middle" ${st(C.gl,0,0,ft)}>${i+1}</text>`});
  gr.y.forEach((y,i)=>{g+=`<line x1="${L}" y1="${Y(y)}" x2="${R}" y2="${Y(y)}" ${st(0,C.gl,1,dl)}/><circle cx="${L-11}" cy="${Y(y)}" r="11" ${st(C.paper,C.gl,1.5)}/><text x="${L-11}" y="${Y(y)+.5}" text-anchor="middle" dominant-baseline="middle" ${st(C.gl,0,0,ft)}>${gLab(i)}</text>`})}
 for(const e of(!o.lay||o.lay.str)?els:[]){let sh='',hit='',lx,ly;
  if(!LIN(e.t)){const cx=X(e.x),cy=Y(e.y);
   if(e.t==='col'&&e.shape==='round'){const rr=Math.max(2.5,e.b/2*k);sh=`<circle cx="${cx}" cy="${cy}" r="${rr.toFixed(1)}" ${st(C.col,C.col,1)}/>`;lx=cx+rr+3;ly=cy-rr-3}
   else{const w=Math.max(4,e.b*k),h=Math.max(4,e.h*k),tr=`transform="rotate(${+e.rot||0} ${cx} ${cy})"`,x0=(cx-w/2).toFixed(1),y0=(cy-h/2).toFixed(1);
    sh=e.t==='col'?`<rect x="${x0}" y="${y0}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${tr} ${st(C.col,C.col,1)}/>`:`<g ${tr}><rect x="${x0}" y="${y0}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${st('none',C.col,1.5)}/><path d="M${x0},${y0}l${w.toFixed(1)},${h.toFixed(1)}M${(cx+w/2).toFixed(1)},${y0}l${(-w).toFixed(1)},${h.toFixed(1)}" ${st(0,C.col,1)}/></g>`;
    const R=Math.hypot(w,h)/2;lx=cx+R*.72+3;ly=cy-R*.72-3}
   if(o.live)hit=`<circle cx="${cx}" cy="${cy}" r="20" style="fill:transparent"/>`}
  else{const A={x:X(e.x),y:Y(e.y)},B={x:X(e.x2),y:Y(e.y2)},L=Math.hypot(B.x-A.x,B.y-A.y)||1,nx=-(B.y-A.y)/L,ny=(B.x-A.x)/L,hw=Math.max(e.t==='beam'?3:2,e.b*k/2);
   const q=[[A.x+nx*hw,A.y+ny*hw],[B.x+nx*hw,B.y+ny*hw],[B.x-nx*hw,B.y-ny*hw],[A.x-nx*hw,A.y-ny*hw]].map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ');
   sh=e.t==='beam'?`<polygon points="${q}" ${st('none',C.col,1.4,';stroke-dasharray:7 4')}/>`:`<polygon points="${q}" ${st(e.t==='shear'?C.col:C.wfill,C.col,1.2)}/>`;
   lx=(A.x+B.x)/2+nx*(hw+12);ly=(A.y+B.y)/2+ny*(hw+12);if(o.live)hit=`<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" style="stroke:transparent;stroke-width:26"/>`}
  const lab=o.small?'':T.s>=55?e.lab+' '+secTxt(e):T.s>=14?e.lab:'';
  g+=`<g${o.live?` data-e="${esc(e.id)}" style="cursor:pointer"`:''}>${sh}${hit}${lab?`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" ${LIN(e.t)?'text-anchor="middle" dominant-baseline="middle" ':''}${st(C.ink,C.paper,3.5,';paint-order:stroke;font:600 12px Barlow Condensed,sans-serif')} pointer-events="none">${esc(lab)}</text>`:''}</g>`}
 if(o.live&&S.pend)g+=`<circle cx="${X(S.pend.x)}" cy="${Y(S.pend.y)}" r="7" ${st(C.hv,'#fff',2)}/>`;
 return g}
function stPanel(r){const t=S.st,s=S.sec[t];let h='';
 if(S.ar)h+=`<div class=ar-cta><div class=grow><b>Place with AR</b><p>${r.pts.length>=2||r.els.some(e=>e.t==='col')?'In AR, tap Align first and capture two of this room’s corners or columns, far apart, so new elements line up with the walls. Then aim':'Start at the element on grid '+(r.grid.x.length&&r.grid.y.length?'A/1':'origin')+', then the next one along grid A. Aim'} at each element's base, or hold the phone against it, and tap.</p>${calNote()}</div><button class="btn go" data-act=arSt>Start</button></div>`;
 const inp=(k,l,v)=>`<label class=f>${l}<input type=number inputmode=decimal step=any data-sec=${k} value="${esc(v)}"></label>`;
 h+=`<div class=box><div class=chips style="margin-bottom:12px">${Object.keys(ST).map(k=>`<button class=chip aria-pressed="${t===k}" data-act=stT data-t=${k}>${ST[k].n}</button>`).join('')}</div>`;
 if(t==='col')h+=`<div class=chips style="margin-bottom:10px"><button class=chip aria-pressed="${s.shape!=='round'}" data-act=stShape data-v=rect>Rectangular</button><button class=chip aria-pressed="${s.shape==='round'}" data-act=stShape data-v=round>Round</button></div>`;
 h+=`<div class=grid3>${t==='col'?(s.shape==='round'?inp('b','Diameter cm',s.b):inp('b','Width cm (X)',s.b)+inp('h','Depth cm (Y)',s.h)+inp('rot','Rotation °',s.rot)):t==='beam'?inp('b','Width cm',s.b)+inp('h','Depth cm',s.h):t==='open'?inp('b','Size X cm',s.b)+inp('h','Size Y cm',s.h):inp('b','Thickness cm',s.b)}</div>`;
 const rec=[...new Map(S.sv.rooms.flatMap(x=>x.els).filter(e=>e.t===t).map(e=>[secTxt(e)+(e.rot?' '+e.rot+'°':''),e])).entries()].slice(-6);
 if(rec.length)h+=`<div class="small mut" style="margin:10px 0 4px">Used in this survey</div><div class=chips>${rec.map(([k,e])=>`<button class=chip data-act=stPre data-b="${esc(e.b)}" data-h="${esc(e.h)}" data-shape="${esc(e.shape||'')}" data-rot="${esc(e.rot||0)}">${esc(k)}</button>`).join('')}</div>`;
 const nl=nextLab(r,t),sec=secTxt({t,...s});
 h+=`<p style="margin:12px 0 0"><b>${LIN(t)?(S.pend?'Now tap the end point of '+nl:'Tap the start of '+nl+' '+sec+' on the plan, then its end.'):'Tap the plan to place '+nl+' '+sec+'.'}</b> <span class="small mut">Taps snap to grid crossings, gridlines, columns and corners.</span></p>${S.pend?'<button class="btn" data-act=stCancel style="margin-top:8px">Cancel this '+ST[t].n.toLowerCase()+'</button>':''}`;
 if(!LIN(t)&&r.grid.x.length&&r.grid.y.length)h+=`<div class=grid3 style="margin-top:12px"><label class=f>Grid row<select id=gY>${r.grid.y.map((_,i)=>`<option value=${i}>${gLab(i)}</option>`).join('')}</select></label><label class=f>Grid line<select id=gX>${r.grid.x.map((_,i)=>`<option value=${i}>${i+1}</option>`).join('')}</select></label><button class=btn data-act=stGrid style="align-self:end">Place</button></div>${t==='col'?`<button class="btn wide" data-act=stFill style="margin-top:8px">Put ${sec} at every empty grid crossing</button>`:''}`;
 h+=`</div><div class=box><h3>Gridlines</h3><p class="small mut">Spacings in metres, for example 5, 6, 5.5. Lines across X are numbered 1, 2, 3; lines across Y are lettered A, B, C.</p>
 <div class=grid2><label class=f>X spacings (1, 2, 3…)<input id=gsx value="${esc(spacings(r.grid.x))}" inputmode=decimal></label><label class=f>Y spacings (A, B, C…)<input id=gsy value="${esc(spacings(r.grid.y))}" inputmode=decimal></label></div>
 <div class=row style="margin-top:10px"><button class=btn data-act=gApply>Apply grid</button><button class=btn data-act=gCols>Grid from columns</button>${r.grid.x.length?'<button class="btn warn" data-act=gClear>Clear grid</button>':''}</div></div>`;
 if(r.els.length){const grp={};r.els.forEach(e=>{const k=ST[e.t].n+' '+secTxt(e);grp[k]=(grp[k]||0)+1});
  h+=`<div class=box><h3>Elements (${r.els.length})</h3><p class="small">${Object.entries(grp).map(([k,n])=>`<span class=tag>${n} × ${esc(k)}</span>`).join(' ')}</p><ul class=list>${(S.allEls?r.els:r.els.slice(0,60)).map(e=>`<li><button class=pinbtn data-act=el data-id="${esc(e.id)}"><span class=num style="background:var(--bar);width:auto;min-width:38px;padding:0 6px;border-radius:8px">${esc(e.lab)}</span><div><b>${esc(ST[e.t].n)} ${esc(secTxt(e))}${e.rot?' · '+esc(e.rot)+'°':''}</b><div class="small mut">${esc(gridRef(r,e.x,e.y))}${LIN(e.t)?' · '+f2(elLen(e))+' m long':''}${e.n?' · '+esc(e.n):''}</div></div></button></li>`).join('')}</ul>${!S.allEls&&r.els.length>60?`<button class=btn data-act=allEls>Show all ${r.els.length}</button>`:''}</div>`}
 return h}
function elSheet(id){const r=S.room,e=r.els.find(x=>x.id===id);if(!e)return;const lin=LIN(e.t);const num=(id,l,v)=>`<label class=f>${l}<input type=number inputmode=decimal step=any id=${id} value="${esc(v)}"></label>`;
 sheet(`<div class=stack><div class=row style="justify-content:space-between"><h2 style="margin:0">${esc(ST[e.t].n)} ${esc(e.lab)}</h2><span class="small mut">${esc(gridRef(r,e.x,e.y))}</span></div>
 <div class=grid3><label class=f>Label<input id=eLab value="${esc(e.lab)}"></label>${e.t==='col'?`<label class=f>Shape<select id=eSh><option value=rect${e.shape!=='round'?' selected':''}>Rectangular</option><option value=round${e.shape==='round'?' selected':''}>Round</option></select></label>`:''}
 ${num('eB',e.t==='col'&&e.shape==='round'?'Diameter cm':e.t==='wall'||e.t==='shear'?'Thickness cm':'Width cm',e.b)}${e.t==='wall'||e.t==='shear'||(e.t==='col'&&e.shape==='round')?'':num('eH','Depth cm',e.h)}${e.t==='col'||e.t==='open'?num('eR','Rotation °',e.rot||0):''}</div>
 <div class=grid2>${num('eX',lin?'Start X m':'X m',e.x)}${num('eY',lin?'Start Y m':'Y m',e.y)}${lin?num('eX2','End X m',e.x2)+num('eY2','End Y m',e.y2):''}</div>
 ${lin?`<p class="small mut" style="margin:0">Length ${f2(elLen(e))} m</p>`:''}
 <label class=f>Notes<textarea id=eN placeholder="Material, condition, cracks, cover, rebar seen…">${esc(e.n||'')}</textarea></label>
 <div class=row style="justify-content:space-between"><div class=row><button class="btn go" id=eSave>Save</button><button class="btn ghost" data-act=close>Cancel</button></div><button class="btn warn" id=eDel>Delete</button></div></div>`,p=>{
  const v=id=>{const x=p.querySelector('#'+id);return x?x.value:null};
  p.querySelector('#eSave').onclick=()=>{e.lab=v('eLab')||e.lab;if(v('eSh'))e.shape=v('eSh');e.b=+v('eB')||e.b;if(v('eH')!=null)e.h=+v('eH')||0;if(v('eR')!=null)e.rot=+v('eR')||0;
   for(const[k,i]of[['x','eX'],['y','eY'],['x2','eX2'],['y2','eY2']])if(v(i)!=null&&v(i)!==''&&isFinite(+v(i)))e[k]=r2(+v(i));e.n=v('eN');save();closeSheet();drawPlan();drawPanel()};
  p.querySelector('#eDel').onclick=()=>{r.els=r.els.filter(x=>x!==e);save();closeSheet();drawPlan();drawPanel()}})}

/* ---------- control markers, zones and joined floor plans ---------- */
const lvls=sv=>[...new Set(sv.rooms.map(r=>r.level||'Ground floor'))];
const mk=(sv,id)=>id&&sv&&sv.ctrl?sv.ctrl.find(m=>m.id===id):null;
function rotP(p,deg){const a=(deg||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return{x:p.x*c-p.y*s,y:p.x*s+p.y*c}}
function toFloor(p,pos){const q=rotP(p,pos.rot);return{x:q.x+pos.x,y:q.y+pos.y}}
function fitRoom(r,sv){const tt=(r.ties||[]).map(t=>({t,m:mk(sv,t.m)})).filter(o=>o.m&&o.m.level===r.level);if(!tt.length)return null;
 if(tt.length===1){const rot=r.pos?r.pos.rot||0:0,q=rotP(tt[0].t,rot);return{pos:{x:+(tt[0].m.x-q.x).toFixed(3),y:+(tt[0].m.y-q.y).toFixed(3),rot},res:[0],n:1}}
 const n=tt.length,pc={x:0,y:0},qc={x:0,y:0};tt.forEach(o=>{pc.x+=o.t.x/n;pc.y+=o.t.y/n;qc.x+=o.m.x/n;qc.y+=o.m.y/n});let sxx=0,sxy=0;
 tt.forEach(o=>{const px=o.t.x-pc.x,py=o.t.y-pc.y,qx=o.m.x-qc.x,qy=o.m.y-qc.y;sxx+=px*qx+py*qy;sxy+=px*qy-py*qx});
 const rot=Math.atan2(sxy,sxx)*180/Math.PI,rp=rotP(pc,rot),pos={x:+(qc.x-rp.x).toFixed(3),y:+(qc.y-rp.y).toFixed(3),rot:+rot.toFixed(3)};
 return{pos,res:tt.map(o=>dist(toFloor(o.t,pos),o.m)),n}}
function solveAll(sv){for(const r of sv.rooms){const f=fitRoom(r,sv);if(f){r.pos=f.pos;r.fitRes=f.res.map(v=>+v.toFixed(4));r.anch=f.n}else{r.fitRes=null;r.anch=0}}}
function placeRoom(r,pos){const P=p=>{const q=toFloor(p,pos);return{...p,x:q.x,y:q.y}};const rot=pos.rot||0,flat=Math.abs(((rot%360)+360)%360)<1e-6;
 return{...r,pts:r.pts.map(P),pins:r.pins.map(P),ties:(r.ties||[]).map(P),txt:(r.txt||[]).map(P),dims:(r.dims||[]).map(d=>({...d,a:P(d.a),b:P(d.b)})),open:r.open,
  els:r.els.map(e=>{const a=toFloor(e,pos),o={...e,x:a.x,y:a.y};if(LIN(e.t)){const b=toFloor({x:e.x2,y:e.y2},pos);o.x2=b.x;o.y2=b.y}else o.rot=(+e.rot||0)+rot;return o}),
  grid:flat?{x:r.grid.x.map(x=>x+pos.x),y:r.grid.y.map(y=>y+pos.y)}:{x:[],y:[]}}}
function floorLayout(sv,rooms){const lay={};const placed=rooms.filter(r=>r.pos);let y=0,x=0;
 if(placed.length){const b=bounds({pts:placed.flatMap(r=>{const f=placeRoom(r,r.pos);return[...f.pts,...f.els.flatMap(elPts)]}),pins:[],els:[]});y=b.y1+2;x=b.x0}
 placed.forEach(r=>lay[r.id]={pos:r.pos,auto:false});
 rooms.filter(r=>!r.pos).forEach(r=>{const b=bounds(r);lay[r.id]={pos:{x:r2(x-b.x0),y:r2(y-b.y0),rot:0},auto:true};x+=b.x1-b.x0+1});return lay}
const strip=s=>s.replace(/^<svg[^>]*>|<\/svg>$/g,'');
function floorSVG(sv,level,W,H,o={}){const rooms=sv.rooms.filter(r=>(r.level||'Ground floor')===level&&(!o.zone||(r.zone||'')===o.zone));const lay=floorLayout(sv,rooms);
 const pr=rooms.map(r=>({r,f:placeRoom(r,lay[r.id].pos),auto:lay[r.id].auto}));const ms=sv.ctrl.filter(m=>m.level===level);
 const all=[...pr.flatMap(q=>[...q.f.pts,...q.f.els.flatMap(elPts),...q.f.pins]),...ms];const b=all.length?bounds({pts:all,pins:[],els:[]}):{x0:-.5,y0:-.5,x1:9.5,y1:6.5};
 const gpad=pr.some(q=>q.f.grid.x.length&&q.f.grid.y.length)?30:0;const T=o.T||fitT(b,W,H,(o.pad??40)+gpad,o.smax||160,o.top!=null?o.top+gpad:undefined),C=PAL[o.print?'print':'screen'],X=x=>+(x*T.s+T.ox).toFixed(1),Y=y=>+(y*T.s+T.oy).toFixed(1);
 let g=strip(planSVG({pts:[],pins:[],els:[],open:[],grid:{x:[],y:[]}},W,H,{T,print:o.print,noEmpty:true}).svg);
 for(const{r,f,auto}of pr){const bb=bounds({pts:[...f.pts,...f.els.flatMap(elPts)],pins:[],els:[]});const has=f.pts.length||f.els.length;
  let inner=has?strip(planSVG(f,W,H,{T,print:o.print,bare:true,nolab:T.s<45,pins:o.pins!==false}).svg):'';
  if(!(f.closed&&f.pts.length>=3&&!f.els.length)&&has)inner+=`<text x="${X(bb.x0)}" y="${Y(bb.y0)-6}" style="fill:${C.mut};font:600 13px Barlow Condensed,sans-serif">${esc(r.name)}</text>`;
  const sel=o.sel===r.id;const box=has?`<rect x="${X(bb.x0)-6}" y="${Y(bb.y0)-6}" width="${(bb.x1-bb.x0)*T.s+12}" height="${(bb.y1-bb.y0)*T.s+12}" rx="6" style="fill:transparent;stroke:${sel?C.hv:'none'};stroke-width:2.5;stroke-dasharray:7 4"/>`:'';
  g+=`<g${o.live?` data-room="${esc(r.id)}" style="cursor:move${auto?';opacity:.5':''}"`:auto?' style="opacity:.5"':''}>${box}${inner}</g>`;
  for(const t of f.ties){const m=mk(sv,t.m);if(m&&m.level===level&&dist(t,m)>.005)g+=`<line x1="${X(t.x)}" y1="${Y(t.y)}" x2="${X(m.x)}" y2="${Y(m.y)}" style="stroke:${C.r3||'#d93025'};stroke-width:2"/>`}}
 for(const m of ms){const x=X(m.x),y=Y(m.y);g+=`<g${o.live?` data-m="${esc(m.id)}" style="cursor:pointer"`:''}><circle cx="${x}" cy="${y}" r="18" style="fill:transparent"/><path d="M${x},${y-10}L${x+9},${y+6}L${x-9},${y+6}Z" style="fill:${C.hv};stroke:${C.paper};stroke-width:2"/><text x="${x+11}" y="${y-8}" style="fill:${C.hv};stroke:${C.paper};stroke-width:3.5;paint-order:stroke;font:700 14px Barlow Condensed,sans-serif">${esc(m.lab)}</text></g>`}
 if(!all.length)g+=`<text x="${W/2}" y="${H/2}" text-anchor="middle" style="fill:${C.mut};font:500 15px Barlow,sans-serif">No rooms or markers on this level yet</text>`;
 return{svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${o.cls?` class="${o.cls}"`:''}>${g}</svg>`,T}}
function zoneStats(sv,level){const z={};for(const r of sv.rooms.filter(r=>(r.level||'Ground floor')===level)){const k=r.zone||'';const s=z[k]=z[k]||{rooms:0,fixed:0,one:0,res:[]};s.rooms++;if(r.anch>=2){s.fixed++;s.res.push(...(r.fitRes||[]))}else if(r.anch===1)s.one++}
 return Object.entries(z).map(([k,s])=>{const worst=s.res.length?Math.max(...s.res):null,rms=s.res.length?Math.sqrt(s.res.reduce((a,v)=>a+v*v,0)/s.res.length):null;
  const st=s.fixed<s.rooms?{c:'#d99000',t:(s.rooms-s.fixed)+' of '+s.rooms+' rooms not tied to two markers'}:worst<.02?{c:'#1f9d55',t:'Closes within 2 cm'}:worst<.05?{c:'#d99000',t:'Closes within 5 cm, check the worst room'}:{c:'#d93025',t:'Does not close: '+(worst*100).toFixed(1)+' cm worst fit'};
  return{zone:k,...s,worst,rms,st}})}
const fitTxt=r=>r.anch>=2?'Fixed by '+r.anch+' markers · worst fit '+(Math.max(...r.fitRes)*100).toFixed(1)+' cm':r.anch===1?'Anchored to 1 marker · set rotation':r.pos?'Placed by hand':'Not placed yet';
function markerFrom2(A,dA,B,dB,side){const d=dist(A,B);if(!(d>0))return{err:'Pick two different markers'};const a=(dA*dA-dB*dB+d*d)/(2*d),h2=dA*dA-a*a;
 if(h2<-1e-4){const gap=Math.abs(dA+dB-d)<Math.abs(Math.abs(dA-dB)-d)?d-dA-dB:Math.abs(dA-dB)-d;return{err:'These distances cannot meet. They are off by about '+Math.abs(gap*100).toFixed(1)+' cm; measure again.'}}
 const h=Math.sqrt(Math.max(0,h2)),u={x:(B.x-A.x)/d,y:(B.y-A.y)/d},n={x:u.y,y:-u.x},k=side==='R'?-1:1;return{x:r2(A.x+u.x*a+n.x*h*k),y:r2(A.y+u.y*a+n.y*h*k)}}
function vFloor(){const sv=S.sv;return `<header class=bar><button class=ib data-act=back aria-label=Back>‹</button><div class=grow><h1>Floor plan</h1><div class=sub>${esc(sv.name)}</div></div><button class=ib data-act=v3d>3D</button><button class=ib data-act=report>Report</button></header>
 <div class=work><div class=fig id=fBox><svg id=fplan></svg><div class=stats id=fstats></div><div class=hint id=fhint></div></div><section class=panel id=fpanel></section></div>`}
function drawFloor(){const box=$('#fBox');if(!box)return;const sv=S.sv,W=box.clientWidth,H=box.clientHeight;const res=floorSVG(sv,S.lvl,W,H,{live:true,sel:S.fsel,zone:S.zone,T:S.ffreeze,pad:40,top:W<520?84:64,smax:160});S.fT=res.T;
 const svg=$('#fplan');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=strip(res.svg)+adjSVG();const rs=sv.rooms.filter(r=>(r.level||'Ground floor')===S.lvl);
 $('#fstats').innerHTML=`<span>${esc(S.lvl)}</span><span>${rs.filter(r=>r.pos).length}/${rs.length} rooms placed</span><span>${sv.ctrl.filter(m=>m.level===S.lvl).length} markers</span>`;
 $('#fhint').textContent=rs.some(r=>!r.pos)?'Faded rooms are not placed yet. Drag them into position, or tie them to markers.':'Drag a room to adjust it. Rooms tied to two markers stay fixed.'}
function drawFPanel(){const sv=S.sv,p=$('#fpanel'),L=lvls(sv);const tab=(k,l)=>`<button role=tab aria-selected="${S.ftab===k}" data-act=ftab data-t=${k}>${l}</button>`;
 let h=L.length>1?`<div class=chips style="margin-bottom:10px">${L.map(l=>`<button class=chip aria-pressed="${l===S.lvl}" data-act=flvl data-v="${esc(l)}">${esc(l)}</button>`).join('')}</div>`:'';
 h+=`<div class=tabs role=tablist style="grid-template-columns:repeat(4,minmax(0,1fr))">${tab('rooms','Rooms')}${tab('markers','Markers')}${tab('adjust','Adjust')}${tab('zones','Zones')}</div>`;
 const rooms=sv.rooms.filter(r=>(r.level||'Ground floor')===S.lvl);const ms=sv.ctrl.filter(m=>m.level===S.lvl);
 if(S.ftab==='rooms'){const r=rooms.find(x=>x.id===S.fsel);
  if(r){const pos=r.pos||{x:0,y:0,rot:0};h+=`<div class=box><h3>${esc(r.name)}</h3><p class="small mut">${esc(fitTxt(r))}</p>
   <div class=grid3><label class=f>X m<input type=number step=any id=fpx value="${f2(pos.x)}" ${r.anch>=1?'disabled':''}></label><label class=f>Y m<input type=number step=any id=fpy value="${f2(pos.y)}" ${r.anch>=1?'disabled':''}></label><label class=f>Rotation °<input type=number step=any id=fpr value="${(+pos.rot||0).toFixed(1)}" ${r.anch>=2?'disabled':''}></label></div>
   <div class=row style="margin-top:10px">${r.anch>=2?'':'<button class=btn data-act=fpApply>Apply</button><button class=btn data-act=fpRot>Rotate 90°</button>'}<button class=btn data-act=fpOpen>Open room</button></div>
   <label class=f style="margin-top:10px">Zone or wing<input data-fz value="${esc(r.zone||'')}" placeholder="e.g. East wing" list=zl></label><datalist id=zl>${[...new Set(sv.rooms.map(x=>x.zone).filter(Boolean))].map(z=>`<option value="${esc(z)}">`).join('')}</datalist>
   <p class="small mut" style="margin-top:10px">To fix this room exactly, open it, go to its Room tab and tap where two or more markers sit.</p></div>`}
  else h+=`<p class="small mut">Tap a room on the plan to place it, rotate it or give it a zone.</p>`;
  h+=`<ul class=list>${rooms.map(x=>`<li><button class=pinbtn data-act=fsel data-id="${esc(x.id)}"><span class=num style="background:${x.anch>=2?'var(--r1)':x.anch===1||x.pos?'var(--r2)':'var(--note)'}">${x.anch||''}</span><div><b>${esc(x.name)}</b><div class="small mut">${x.zone?esc(x.zone)+' · ':''}${esc(fitTxt(x))}</div></div></button></li>`).join('')}</ul>`}
 else if(S.ftab==='markers'){const opts=sel=>ms.map(m=>`<option value="${esc(m.id)}"${m.id===sel?' selected':''}>${esc(m.lab)}</option>`).join('');const nl='M'+(sv.ctrl.reduce((n,m)=>Math.max(n,+(String(m.lab).match(/\d+$/)||[0])[0]),0)+1);
  h+=`<p class="small mut">Tape paper markers at corridor junctions, stair cores and main corners. Fix their positions here with a laser meter, then tie each room to the markers it can see.</p>
  <div class=box><h3>Add marker ${esc(nl)}</h3>${ms.length>=2?`<div class=chips style="margin-bottom:10px"><button class=chip aria-pressed="${S.mHow!=='xy'}" data-act=mHow data-v=d2>From two laser distances</button><button class=chip aria-pressed="${S.mHow==='xy'}" data-act=mHow data-v=xy>By coordinates</button></div>`:''}
  ${ms.length>=2&&S.mHow!=='xy'?`<div class=grid2><label class=f>From marker<select id=mA>${opts(ms[0].id)}</select></label><label class=f>Distance m<input type=number step=any inputmode=decimal id=mdA></label><label class=f>And marker<select id=mB>${opts(ms[1].id)}</select></label><label class=f>Distance m<input type=number step=any inputmode=decimal id=mdB></label></div>
   <div class=chips style="margin-top:10px"><button class=chip aria-pressed="${S.mSide!=='R'}" data-act=mSide data-v=L>Left of the line</button><button class=chip aria-pressed="${S.mSide==='R'}" data-act=mSide data-v=R>Right of the line</button></div><p class="small mut">Left or right as you stand on the first marker looking at the second.</p>`
   :`<div class=grid2><label class=f>X m<input type=number step=any inputmode=decimal id=mX value="${ms.length?'':'0'}"></label><label class=f>Y m<input type=number step=any inputmode=decimal id=mY value="${ms.length?'':'0'}"></label></div><p class="small mut">${ms.length===0?'The first marker is the origin, 0, 0.':ms.length===1?'Tip: put the second marker on the X axis: X = laser distance from '+esc(ms[0].lab)+', Y = 0.':''}</p>`}
  <button class="btn go" data-act=mAdd style="margin-top:10px">Add ${esc(nl)}</button></div>`;
  if(ms.length)h+=`<ul class=list>${ms.map(m=>`<li><button class=pinbtn data-act=mEdit data-id="${esc(m.id)}"><span class=num style="background:var(--hv);border-radius:6px">${esc(m.lab)}</span><div><b>${f2(m.x)}, ${f2(m.y)} m</b><div class="small mut">${m.code!=null?'Target T'+esc(m.code)+' · ':''}${esc(m.how||'')} · ${sv.rooms.filter(r=>(r.ties||[]).some(t=>t.m===m.id)).length} tied</div></div></button></li>`).join('')}</ul>`;
  if(ms.length>=2){h+=`<div class=box style="margin-top:12px"><h3>Check distances</h3><p class="small mut">Measure between two markers you did not use to set each other. The difference shows how well the network closes.</p>
   <div class=grid3><label class=f>From<select id=cA>${opts(ms[0].id)}</select></label><label class=f>To<select id=cB>${opts(ms[ms.length-1].id)}</select></label><label class=f>Measured m<input type=number step=any inputmode=decimal id=cD></label></div><button class=btn data-act=cAdd style="margin-top:8px">Add check</button>
   ${(sv.checks||[]).filter(c=>mk(sv,c.a)&&mk(sv,c.b)&&mk(sv,c.a).level===S.lvl).map(c=>{const d=dist(mk(sv,c.a),mk(sv,c.b)),df=c.d-d;return `<div class=row style="justify-content:space-between;border-bottom:1px solid var(--rule);padding:8px 0"><span>${esc(mk(sv,c.a).lab)} to ${esc(mk(sv,c.b).lab)}: measured ${f2(c.d)}, plan ${f2(d)} m</span><span class=tag style="color:#fff;background:${Math.abs(df)<.02?'var(--r1)':Math.abs(df)<.05?'var(--r2)':'var(--r3)'}">${df>=0?'+':'−'}${Math.abs(df*100).toFixed(1)} cm</span><button class=ib style="color:var(--r3);border-color:var(--rule)" data-act=cDel data-id="${esc(c.id)}">Remove</button></div>`}).join('')}</div>`}}
 else if(S.ftab==='adjust')h+=adjPanel();
 else{const zs=zoneStats(sv,S.lvl);h+=`<p class="small mut">Group rooms into zones or wings on the Rooms tab. A zone closes when every room is tied to at least two markers and fits them within 2 cm.</p>
  ${S.zone?`<button class=btn data-act=fzone data-v="" style="margin-bottom:10px">Show all zones</button>`:''}<ul class=list>${zs.map(z=>`<li><button class=pinbtn data-act=fzone data-v="${esc(z.zone)}"><span class=dot style="background:${z.st.c};width:16px;height:16px"></span><div><b>${esc(z.zone||'No zone')}</b> <span class="small mut">${z.rooms} room${z.rooms===1?'':'s'}${z.rms!=null?' · RMS '+(z.rms*100).toFixed(1)+' cm':''}</span><div class=small>${esc(z.st.t)}</div></div></button></li>`).join('')}</ul>`}
 p.innerHTML=h}
function markerSheet(id){const sv=S.sv,m=mk(sv,id);if(!m)return;sheet(`<div class=stack><h2>Marker ${esc(m.lab)}</h2><div class=grid3><label class=f>Label<input id=meL value="${esc(m.lab)}"></label><label class=f>X m<input type=number step=any id=meX value="${f2(m.x)}"></label><label class=f>Y m<input type=number step=any id=meY value="${f2(m.y)}"></label></div>
 <div class=grid2><label class=f>Notes<input id=meN value="${esc(m.n||'')}" placeholder="Where it is, e.g. corridor junction by lift"></label><label class=f>Printed target no.<input type=number id=meC min=0 max=249 value="${m.code!=null?esc(m.code):''}" placeholder="e.g. 3 for T3"></label></div><p class="small mut">${esc(m.how||'')}. Moving it re-fits every room tied to it.</p>
 <div class=row style="justify-content:space-between"><div class=row><button class="btn go" id=meS>Save</button><button class="btn ghost" data-act=close>Cancel</button></div><button class="btn warn" id=meD>Delete</button></div></div>`,p=>{
 p.querySelector('#meS').onclick=()=>{m.lab=p.querySelector('#meL').value||m.lab;const x=+p.querySelector('#meX').value,y=+p.querySelector('#meY').value;if(isFinite(x)&&isFinite(y)&&(x!==m.x||y!==m.y)){m.x=r2(x);m.y=r2(y);m.how='Edited by hand'}m.n=p.querySelector('#meN').value;const cv=p.querySelector('#meC').value;m.code=cv===''?null:Math.round(+cv);solveAll(sv);save();closeSheet();drawFloor();drawFPanel()};
 p.querySelector('#meD').onclick=()=>{sv.ctrl=sv.ctrl.filter(x=>x!==m);sv.rooms.forEach(r=>(r.ties||[]).forEach(t=>{if(t.m===m.id)t.m=null}));solveAll(sv);save();closeSheet();drawFloor();drawFPanel()}})}
function tiesBox(r){const sv=S.sv,ms=sv.ctrl.filter(m=>m.level===r.level);let h=`<div class=box><h3>Control markers in this room</h3>`;
 if(!sv.ctrl.length)return h+`<p class="small mut">No markers yet. Set them up on the floor plan first, then tie rooms to them here.</p><button class=btn data-act=floor>Open floor plan</button></div>`;
 h+=`<p class="small mut">Tap where a marker sits on this room's plan, then pick which marker it is. Two or more ties fix the room exactly on the floor plan.</p>`;
 if((r.ties||[]).length)h+=`<ul class=list>${r.ties.map((t,i)=>{const m=mk(sv,t.m);const res=m&&r.anch>=2&&r.pos?dist(toFloor(t,r.pos),m):null;return `<li><div><b>Tie ${i+1}</b> <span class="small mut">${f2(t.x)}, ${f2(t.y)} m</span>${res!=null?` <span class=tag>${(res*100).toFixed(1)} cm</span>`:''}</div><select data-tie=${i} style="width:auto;min-width:90px"><option value="">Which?</option>${ms.map(x=>`<option value="${esc(x.id)}"${x.id===t.m?' selected':''}>${esc(x.lab)}</option>`).join('')}</select><button class=ib style="color:var(--r3);border-color:var(--rule)" data-act=tieDel data-i=${i}>✕</button></li>`}).join('')}</ul>`;
 h+=`<div class=row style="margin-top:10px"><button class="btn ${S.tie?'go':''}" data-act=tieAdd>${S.tie?'Now tap the plan…':'+ Tie to a marker'}</button><span class="small mut">${esc(fitTxt(r))}</span></div></div>`;return h}

/* ---------- plan drawing ---------- */
const PAL={screen:{paper:'var(--paper)',grid:'var(--grid)',grid2:'var(--grid2)',wall:'var(--wall)',fill:'var(--fill)',ink:'var(--ink)',mut:'var(--mut)',hv:'var(--hv)',note:'var(--note)',gl:'var(--gl)',col:'var(--colf)',wfill:'var(--wfill)'},
 print:{paper:'#ffffff',grid:'#e3e9f0',grid2:'#f1f4f8',wall:'#1d2b4f',fill:'rgba(29,43,79,.05)',ink:'#16181a',mut:'#5a636c',hv:'#ff5a1f',note:'#4b5560',gl:'#c2185b',col:'#2b2f36',wfill:'#c9d2dc'}};
const pinCol=p=>p.k==='defect'?({1:'#1f9d55',2:'#d99000',3:'#d93025'}[p.r]||'#d99000'):p.k==='photo'?'#1f4fd1':'#4b5560';
function bounds(r,extra){const gx=(r.grid||{x:[]}).x,gy=(r.grid||{y:[]}).y,gp=gx.length&&gy.length?[{x:Math.min(...gx),y:Math.min(...gy)},{x:Math.max(...gx),y:Math.max(...gy)}]:[];const a=[...r.pts,...r.pins,...(r.els||[]).flatMap(elPts),...gp,...(extra||[])];if(!a.length)return{x0:-.5,y0:-.5,x1:4.5,y1:3.5};
 let x0=Math.min(...a.map(p=>p.x)),x1=Math.max(...a.map(p=>p.x)),y0=Math.min(...a.map(p=>p.y)),y1=Math.max(...a.map(p=>p.y));
 if(x1-x0<1.5){const c=(x0+x1)/2;x0=c-.75;x1=c+.75}if(y1-y0<1.5){const c=(y0+y1)/2;y0=c-.75;y1=c+.75}return{x0,y0,x1,y1}}
function fitT(b,W,H,pad,smax,top){top=top??pad;let s=Math.min((W-2*pad)/(b.x1-b.x0),(H-pad-top)/(b.y1-b.y0),smax||240);if(!(s>.5))s=.5;return{s,ox:(W-(b.x1-b.x0)*s)/2-b.x0*s,oy:top+(H-pad-top-(b.y1-b.y0)*s)/2-b.y0*s}}
function planSVG(r,W,H,o={}){
 const C=PAL[o.print?'print':'screen'],st=(f,s,w,x)=>`style="fill:${f||'none'};stroke:${s||'none'};stroke-width:${w||0}${x||''}"`;
 const T=o.T||fitT(bounds(r,o.ghost?[o.ghost.b]:[]),W,H,o.pad??(o.small?10:44),o.smax,o.top);const X=x=>+(x*T.s+T.ox).toFixed(1),Y=y=>+(y*T.s+T.oy).toFixed(1);const LY=o.lay||{arch:1,str:1,grid:1,dims:1,pins:1,text:1,ctrl:1};
 let g=o.bare?'':`<rect width="${W}" height="${H}" ${st(C.paper)}/>`;
 if(!o.small&&!o.bare&&T.s>4&&W>0&&H>0){const step=T.s>110?.5:1;const gx0=Math.floor(-T.ox/T.s/step)*step,gy0=Math.floor(-T.oy/T.s/step)*step;
  for(let x=gx0;X(x)<=W;x+=step){const maj=Math.abs(x-Math.round(x))<1e-6;g+=`<line x1="${X(x)}" y1="0" x2="${X(x)}" y2="${H}" ${st(0,maj?C.grid:C.grid2,1)}/>`}
  for(let y=gy0;Y(y)<=H;y+=step){const maj=Math.abs(y-Math.round(y))<1e-6;g+=`<line x1="0" y1="${Y(y)}" x2="${W}" y2="${Y(y)}" ${st(0,maj?C.grid:C.grid2,1)}/>`}}
 const p=r.pts,ws=walls(r),sg=sArea(p)>=0?1:-1,lw=o.small?2.5:4.5;
 if(LY.arch&&r.closed&&p.length>=3)g+=`<polygon points="${p.map(q=>X(q.x)+','+Y(q.y)).join(' ')}" ${st(C.fill)}/>`;
 if(LY.arch&&p.length>=2)g+=`<${r.closed?'polygon':'polyline'} points="${p.map(q=>X(q.x)+','+Y(q.y)).join(' ')}" ${st(0,C.wall,lw,';stroke-linejoin:miter;stroke-linecap:square')}/>`;
 let oh='';ws.forEach(([a,b],i)=>{const A=p[a],B=p[b],L=dist(A,B);if(!L)return;const u={x:(B.x-A.x)/L,y:(B.y-A.y)/L},n={x:sg*u.y,y:-sg*u.x};
  if(LY.arch)for(const[oj,op]of r.open.entries()){if(op.w!==i)continue;const s0=Math.max(0,Math.min(op.o,L)),s1=Math.max(0,Math.min(op.o+op.len,L));const P0={x:A.x+u.x*s0,y:A.y+u.y*s0},P1={x:A.x+u.x*s1,y:A.y+u.y*s1};
   g+=`<line x1="${X(P0.x)}" y1="${Y(P0.y)}" x2="${X(P1.x)}" y2="${Y(P1.y)}" ${st(0,C.paper,lw+2)}/>`;
   if(op.k==='window'){for(const k of[-1,1]){const d=k*lw*.45/T.s;g+=`<line x1="${X(P0.x+n.x*d)}" y1="${Y(P0.y+n.y*d)}" x2="${X(P1.x+n.x*d)}" y2="${Y(P1.y+n.y*d)}" ${st(0,C.wall,1.4)}/>`}}
   else{const w=s1-s0,Q={x:P0.x-n.x*w,y:P0.y-n.y*w},rr=w*T.s;g+=`<line x1="${X(P0.x)}" y1="${Y(P0.y)}" x2="${X(Q.x)}" y2="${Y(Q.y)}" ${st(0,C.wall,1.6)}/><path d="M${X(Q.x)},${Y(Q.y)} A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 ${sg>0?0:1} ${X(P1.x)},${Y(P1.y)}" ${st(0,C.wall,1,';stroke-dasharray:3 3')}/>`}
   if(o.live)oh+=`<line data-o="${oj}" x1="${X(P0.x)}" y1="${Y(P0.y)}" x2="${X(P1.x)}" y2="${Y(P1.y)}" style="stroke:transparent;stroke-width:30;cursor:pointer"/>`}
  if(!o.small&&!o.nolab&&(LY.dims||o.live)){const m={x:(A.x+B.x)/2,y:(A.y+B.y)/2};let t=Math.atan2(B.y-A.y,B.x-A.x)*180/Math.PI;if(t>90)t-=180;if(t<-90)t+=180;
   const lx=X(m.x)+n.x*16,ly=Y(m.y)+n.y*16,closing=r.closed&&b===0;
   if(LY.dims)g+=`<text x="${lx}" y="${ly}" transform="rotate(${t.toFixed(1)} ${lx} ${ly})" text-anchor="middle" dominant-baseline="middle" ${st(C.ink,C.paper,4,';paint-order:stroke;font:600 14px Barlow Condensed,Arial Narrow,sans-serif')}>${f2(L)}${closing&&r.calc&&o.live?' calc':''}</text>`;
   if(o.live&&LY.arch)g+=`<line data-w="${i}" x1="${X(A.x)}" y1="${Y(A.y)}" x2="${X(B.x)}" y2="${Y(B.y)}" style="stroke:transparent;stroke-width:28;cursor:pointer"/>`}});
 g+=oh;
 if(o.live&&LY.arch)p.forEach((q,i)=>{g+=`<circle data-c="${i}" cx="${X(q.x)}" cy="${Y(q.y)}" r="18" style="fill:transparent;cursor:grab"/><circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${i===0?8:6}" ${st(C.paper,i===0?C.hv:C.wall,2.5)} pointer-events="none"/>`});
 g+=stSVG(r,X,Y,T,C,o,st);
 if(o.ghost){const{a,b}=o.ghost,L=dist(a,b);g+=`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" ${st(0,C.hv,3,';stroke-dasharray:8 6')}/><circle cx="${X(b.x)}" cy="${Y(b.y)}" r="6" ${st(C.hv)}/>`;
  if(L>0)g+=`<text x="${X(b.x)+10}" y="${Y(b.y)-10}" ${st(C.hv,C.paper,4,';paint-order:stroke;font:700 15px Barlow Condensed,sans-serif')}>${f2(L)} m</text>`}
 if(LY.arch&&r.closed&&p.length>=3&&!o.small&&!(r.els||[]).length){const c=p.reduce((s,q)=>({x:s.x+q.x/p.length,y:s.y+q.y/p.length}),{x:0,y:0});
  g+=`<text x="${X(c.x)}" y="${Y(c.y)}" text-anchor="middle" ${st(C.mut,0,0,';font:600 15px Barlow Condensed,sans-serif')}>${esc(r.name)} · ${area(r).toFixed(2)} m²</text>`}
 if(!o.small&&!o.bare){const ff=';paint-order:stroke;font:600 13px Barlow Condensed,sans-serif';
  if(LY.dims)(r.dims||[]).forEach(d=>{const ax=X(d.a.x),ay=Y(d.a.y),bx=X(d.b.x),by=Y(d.b.y),L=dist(d.a,d.b);if(!L)return;const ux=(bx-ax)/Math.hypot(bx-ax,by-ay),uy=(by-ay)/Math.hypot(bx-ax,by-ay);let t=Math.atan2(by-ay,bx-ax)*180/Math.PI;if(t>90)t-=180;if(t<-90)t+=180;const mx=(ax+bx)/2-uy*10,my=(ay+by)/2+ux*10;
   g+=`<g${o.live?` data-d="${esc(d.id)}" style="cursor:pointer"`:''}><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" ${st(0,C.ink,1)}/>${[[ax,ay],[bx,by]].map(([x,y])=>`<path d="M${(x-uy*6-ux*6).toFixed(1)},${(y+ux*6-uy*6).toFixed(1)}L${(x+uy*6+ux*6).toFixed(1)},${(y-ux*6+uy*6).toFixed(1)}" ${st(0,C.ink,1.6)}/>`).join('')}<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" transform="rotate(${t.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})" text-anchor="middle" ${st(C.ink,C.paper,4,ff)}>${f2(L)}</text>${o.live?`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" style="stroke:transparent;stroke-width:22"/>`:''}</g>`});
  if(LY.text)(r.txt||[]).forEach(x=>{g+=`<text${o.live?` data-x="${esc(x.id)}" style="cursor:pointer"`:''} x="${X(x.x)}" y="${Y(x.y)}" ${st(C.ink,C.paper,4,';paint-order:stroke;font:600 '+(x.s||14)+'px Barlow,sans-serif')}>${esc(x.t)}</text>`})}
 if(!o.small&&!o.bare&&LY.ctrl)(r.ties||[]).forEach((t,i)=>{const m=mk(S.sv,t.m),x=X(t.x),y=Y(t.y);g+=`<path d="M${x},${y-9}L${x+8},${y+5}L${x-8},${y+5}Z" ${st(C.hv,C.paper,2)}/><text x="${x+10}" y="${y-7}" ${st(C.hv,C.paper,3.5,';paint-order:stroke;font:700 13px Barlow Condensed,sans-serif')}>${esc(m?m.lab:'Tie '+(i+1))}</text>`});
 if(o.pins!==false&&LY.pins)r.pins.forEach((q,i)=>{const R=o.small?5:12;g+=`<g data-p="${esc(q.id)}" style="cursor:pointer"><circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${R}" style="fill:${pinCol(q)};stroke:#fff;stroke-width:${o.small?1:2}"/>${o.small?'':`<text x="${X(q.x)}" y="${Y(q.y)+.5}" text-anchor="middle" dominant-baseline="middle" style="fill:#fff;font:700 13px Barlow Condensed,sans-serif" pointer-events="none">${i+1}</text>`}</g>`});
 if(!o.small&&!o.bare){const len=T.s>=60?1:T.s>=25?2:5;g+=`<g transform="translate(${W-len*T.s-16},${H-18})"><rect x="0" y="0" width="${len*T.s}" height="5" ${st(C.ink)}/><text x="${len*T.s}" y="-5" text-anchor="end" ${st(C.ink,0,0,';font:600 13px Barlow,sans-serif')}>${len} m</text></g>`}
 if(!p.length&&!o.small&&!o.bare&&!o.noEmpty&&!(r.els||[]).length)g+=`<text x="${W/2}" y="${H/2}" text-anchor="middle" ${st(C.mut,0,0,';font:500 15px Barlow,sans-serif')}>No walls yet</text>`;
 if(o.live)g=`<g id="pc">${g}</g>`+(o.ui?o.ui(X,Y,T,C):'');
 return{svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${o.cls?` class="${o.cls}"`:''}>${g}</svg>`,T};
}

/* ---------- UI helpers ---------- */
let toastT;function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>e.hidden=true,3200)}
function sheet(html,mount){const sh=$('#sheet');sh.innerHTML='<div class=bk></div><div class=pane role=dialog aria-modal=true>'+html+'</div>';sh.hidden=false;sh.querySelector('.bk').onclick=closeSheet;if(mount)mount(sh.querySelector('.pane'))}
function closeSheet(){const sh=$('#sheet');sh.hidden=true;sh.innerHTML=''}
function confirmSheet(msg,ok,fn){sheet(`<div class=stack><h2>${esc(msg)}</h2><div class=row><button class="btn go" id=okB>${esc(ok)}</button><button class="btn ghost" data-act=close>Cancel</button></div></div>`,p=>{p.querySelector('#okB').onclick=()=>{closeSheet();fn()}})}
const stats=r=>{const a=area(r),pr=perim(r);return{a,pr,v:a*(+r.h||0)}};
const pinCounts=r=>{const c={1:0,2:0,3:0,n:0};r.pins.forEach(p=>p.k==='defect'?c[p.r||2]++:c.n++);return c};
async function shrink(file){const url=URL.createObjectURL(file);try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});const m=1600,k=Math.min(1,m/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)}finally{URL.revokeObjectURL(url)}}
async function fillThumbs(root){for(const im of root.querySelectorAll('img[data-ph]')){const d=await Store.getPh(im.dataset.ph);if(d&&d.startsWith('data:image/'))im.src=d;else im.alt='Photo on another device'}}

/* ---------- views ---------- */
function render(){setLast();const a=$('#app');closeSheet();if(S.view!=='3d'&&typeof dispose3D==='function')dispose3D();
 if(S.view==='home')a.innerHTML=vHome();else if(S.view==='survey')a.innerHTML=vSurvey();else if(S.view==='room'){histInit();a.innerHTML=vRoom();drawPlan();drawPanel()}else if(S.view==='report'){a.innerHTML=vReportShell();fillReport()}else if(S.view==='calib')a.innerHTML=vCalib();else if(S.view==='targets')a.innerHTML=vTargets();else if(S.view==='3d'){a.innerHTML=v3dView();mount3D()}else if(S.view==='settings'){a.innerHTML=vSettings();if(navigator.storage&&navigator.storage.estimate)navigator.storage.estimate().then(e=>{const q=$('#quota');if(q&&e.quota)q.textContent='Using '+(e.usage/1048576).toFixed(1)+' MB of '+(e.quota/1073741824).toFixed(1)+' GB available.'}).catch(()=>{})}else if(S.view==='floor'){if(!lvls(S.sv).includes(S.lvl))S.lvl=lvls(S.sv)[0]||'Ground floor';a.innerHTML=vFloor();drawFloor();drawFPanel()}
 window.scrollTo(0,0)}
function vHome(){const L=[...S.list].sort((a,b)=>(b.updated||0)-(a.updated||0));
 const demo={name:'Living room',pts:[{x:0,y:0},{x:5.2,y:0},{x:5.2,y:4.1},{x:2,y:4.1},{x:2,y:3},{x:0,y:3}],closed:true,open:[{w:0,o:1.4,len:1.6,k:'window'},{w:3,o:.1,len:.9,k:'door'}],pins:[{id:'a',x:2.2,y:.35,k:'defect',r:2},{id:'b',x:.35,y:2.5,k:'defect',r:3},{id:'c',x:4.7,y:2,k:'note'}]};
 return `<header class=bar><img class=logo src="icons/icon.svg" alt="" width=36 height=36><div class=grow><h1>ROLEVE Survey</h1><div class=sub>${esc(CFG.company||'Building survey field app')}</div></div>${INST?'<button class=ib data-act=install>Install</button>':''}<button class=ib data-act=calib aria-label=Calibration>${calState().ready?'':'<span class=dotw></span>'}Calibrate</button><button class=ib data-act=settings aria-label=Settings>⚙</button></header>
 <main class=band>
 ${L.length?'':`<div class=box style="padding:0;overflow:hidden;background:var(--paper)">${planSVG(demo,720,300,{pad:40}).svg.replace('<svg ','<svg style="width:100%;height:auto;display:block" ')}</div>
 <h2>Walk the room, the phone draws the plan</h2>
 <p>Start a survey, add a room, then capture its walls one of three ways: walk it with the phone in AR (Android Chrome), type laser or tape lengths wall by wall, or enter a quick rectangle. For a structural survey, set out gridlines and drop columns, walls, beams and shear walls with their sections, such as a 40×60 column. Tap the plan to pin defects, notes and photos where you see them. The report, plan drawings and defect schedule build themselves.</p>`}
 <div class=row style="margin:6px 0 18px"><button class="btn go" data-act=newSurvey>+ New survey</button><button class="btn" data-act=sample>Open a sample survey</button><label class="btn file">Restore a backup<input type=file accept=".json,application/json" data-act=import></label></div>
 ${L.length?`<h3>Your surveys</h3><div class=cards>${L.map(sv=>{const r=sv.rooms.find(x=>x.pts.length>=2)||{pts:[],pins:[],open:[],closed:false};const tot=sv.rooms.reduce((s,x)=>s+area(x),0);const d=sv.rooms.reduce((s,x)=>s+x.pins.filter(p=>p.k==='defect').length,0);
  return `<button class=card data-act=openSurvey data-id="${esc(sv.id)}">${planSVG(r,124,92,{small:true}).svg}<div><b>${esc(sv.name)}</b><div class="small mut">${esc(sv.addr||'No address')} · ${esc(sv.date||'')}</div><div class=small>${sv.rooms.length} room${sv.rooms.length===1?'':'s'} · ${tot.toFixed(1)} m² · ${d} defect${d===1?'':'s'}</div>${sv.rooms.length&&(!sv.backedUp||sv.backedUp<sv.updated)?'<div class="small" style="color:var(--hvd)">Changes not in a backup file yet</div>':''}</div></button>`}).join('')}</div>`:''}
 <p class="small mut" style="margin-top:22px" id=store>${esc(storeText())}</p><p class="small mut">ROLEVE Survey ${APPV}</p>
 </main>`}
function vSettings(){const f=(k,l,ph)=>`<label class=f>${l}<input data-cfg=${k} value="${esc(CFG[k]||'')}" placeholder="${esc(ph||'')}"></label>`;
 return `<header class=bar><button class=ib data-act=setBack aria-label=Back>‹</button><div class=grow><h1>Settings</h1><div class=sub>Shown on every report</div></div></header>
 <main class=band><div class=box><h3 style="margin-top:0">Surveyor</h3><div class=grid2>${f('name','Surveyor name','')}${f('company','Company','')}${f('reg','Registration or licence no.','')}${f('contact','Phone or email','')}</div>
 <label class=f style="margin-top:10px">Report footer<textarea data-cfg=foot placeholder="Limitations, scope or disclaimer printed at the end of every report">${esc(CFG.foot||'')}</textarea></label></div>
 <div class=box><h3 style="margin-top:0">Units</h3><label class=f>Show lengths to<select data-cfg=dp><option value=2${CFG.dp!==3?' selected':''}>Centimetres (2.45 m)</option><option value=3${CFG.dp===3?' selected':''}>Millimetres (2.453 m)</option></select></label><p class="small mut" style="margin-top:8px">Positions are always stored to the millimetre.</p></div>
 <div class=row style="margin-bottom:22px"><button class="btn go" data-act=setSave>Save settings</button></div>
 <div class=box><h3 style="margin-top:0">Data on this phone</h3><p class="small">Surveys live on this phone and work with no signal. Back them up to a file after each job and keep the file in Drive or email it to yourself.</p>
 <div class=row><button class=btn data-act=allBackup ${S.list.length?'':'disabled'}>Back up all surveys</button><label class="btn file">Restore a backup<input type=file accept=".json,application/json" data-act=import></label></div><p class="small mut" id=quota style="margin-top:10px"></p></div>
 </main>`}
function vSurvey(){const sv=S.sv;const tot=sv.rooms.reduce((s,x)=>s+area(x),0);
 return `<header class=bar><button class=ib data-act=home aria-label="All surveys">‹</button><div class=grow><input class=ti data-sv=name value="${esc(sv.name)}" aria-label="Survey name"><div class=sub>${sv.rooms.length} rooms · ${tot.toFixed(2)} m²</div></div><button class=ib data-act=floor>Floor plan</button><button class=ib data-act=v3d>3D</button><button class="btn go" data-act=report>Report</button></header>
 <main class=band>
 <div class=grid2><label class=f>Address<input data-sv=addr value="${esc(sv.addr)}" placeholder="Street, district, city"></label><label class=f>Client<input data-sv=client value="${esc(sv.client||'')}"></label>
 <label class=f>Survey type<select data-sv=kind>${KINDS.map(k=>`<option${k===sv.kind?' selected':''}>${esc(k)}</option>`).join('')}</select></label><label class=f>Date<input type=date data-sv=date value="${esc(sv.date)}"></label></div>
 <div class=row style="justify-content:space-between;margin:22px 0 10px"><h2 style="margin:0">Rooms</h2><button class="btn go" data-act=addRoom>+ Add room or floor</button></div>
 ${sv.rooms.length?`<div class=cards>${sv.rooms.map(r=>{const c=pinCounts(r);return `<button class=card data-act=openRoom data-id="${esc(r.id)}">${planSVG(r,124,92,{small:true}).svg}<div><b>${esc(r.name)}</b><div class="small mut">${esc(r.level)}${r.pts.length?' · '+(r.closed?area(r).toFixed(2)+' m²':'open, '+(r.pts.length-1)+' walls'):r.els.length?'':' · not measured'}${r.els.length?' · '+r.els.length+' structural elements':''}</div><div class="small">${c[3]?`<span class=dot style="background:var(--r3)"></span>${c[3]} `:''}${c[2]?`<span class=dot style="background:var(--r2)"></span>${c[2]} `:''}${c[1]?`<span class=dot style="background:var(--r1)"></span>${c[1]} `:''}${c.n?`<span class=dot style="background:var(--note)"></span>${c.n} note${c.n>1?'s':''}`:''}${!r.pins.length?'<span class=mut>No pins</span>':''}</div></div></button>`}).join('')}</div>`:`<p class=mut>No rooms yet. Add a room to measure it, or a whole floor for a structural survey.</p>`}
 <div class=row style="margin-top:28px"><button class="btn warn" data-act=delSurvey>Delete survey</button></div>
 </main>`}
function drawPanel(){const r=S.room,p=$('#panel');const tab=(k,l)=>`<button role=tab aria-selected="${S.tab===k}" data-act=tab data-t=${k}>${l}</button>`;
 let h=`<div class=tabs role=tablist>${tab('walls','Walls')}${tab('structure','Structure')}${tab('pins','Pins ('+r.pins.length+')')}${tab('room','Room')}</div>`;
 if(S.tab==='walls'){
  h+=S.ar?`<div class=ar-cta><div class=grow><b>Walk it with AR</b><p>Capture control markers first, then aim at each floor corner or hold the phone edge in it. Tap Check on a tape cross now and then to control drift.</p>${calNote()}</div><button class="btn go" data-act=ar>Start</button></div>`
   :`<div class=box style="background:var(--card);border:0"><b>AR walk is not available here.</b> <span class="small mut">${/iPhone|iPad|Macintosh/.test(navigator.userAgent)&&'ontouchend' in document?'iPhone and iPad browsers do not offer web AR yet, so use laser or tape entry below. LiDAR room scanning on iPhone needs a native app.':framed?'It works in Chrome on Android when this page is opened from its own web address, not inside the Claude app. Laser or tape entry below works everywhere.':'It needs Chrome on an Android phone with ARCore. Laser or tape entry below works everywhere.'}</span></div>`;
  if(!r.closed){const n=r.pts.length;h+=`<div class=box><h3>${n>1?(n-1)+' wall'+(n>2?'s':'')+' done. Next wall':'Laser or tape, wall by wall'}</h3>
   <p class="small mut">${n?'Pick which way the next wall turns, measure it and add it. Close the room when you are back at the start.':'Stand in a corner, measure the wall in front of you and add it. A laser meter in keyboard mode can type straight into the box; Enter adds the wall.'}</p>
   ${n>=2?`<div class=chips style="margin-bottom:10px">${[['L','↰ Left 90°'],['S','Straight'],['R','↱ Right 90°'],['A','Other angle']].map(([k,l])=>`<button class=chip aria-pressed="${S.turn===k}" data-act=turn data-t=${k}>${l}</button>`).join('')}</div>${S.turn==='A'?`<label class=f style="margin-bottom:10px">Turn in degrees, right is positive<input type=number inputmode=decimal step=any id=angIn value="${esc(S.ang)}"></label>`:''}`:''}
   <div class=grid2><input class=big type=number inputmode=decimal step=0.001 min=0 id=wl placeholder="0.00" aria-label="Wall length in metres"><button class="btn go" data-act=addWall style="min-height:58px">Add wall</button></div>
   <div class=row style="margin-top:10px"><button class=btn data-act=undo ${n?'':'disabled'}>Undo</button><button class=btn data-act=closeRoom ${n>=3?'':'disabled'}>Close room</button></div></div>
   <div class=box><h3>Quick rectangle</h3><div class=grid3><label class=f>Width m<input type=number inputmode=decimal step=any id=rw></label><label class=f>Length m<input type=number inputmode=decimal step=any id=rl></label><button class=btn data-act=rect style="align-self:end">Draw</button></div></div>`}
  else h+=`<div class=box><h3>Room closed</h3><p class="small mut">${r.pts.length} walls${r.mis!=null?', misclosure '+(r.mis*100).toFixed(1)+' cm spread over the walls':''}. Tap any wall on the plan to correct its length or add doors and windows.</p>
   <div class=row><button class=btn data-act=square>Square up to 90°</button><button class=btn data-act=reopen>Reopen</button><button class="btn warn" data-act=clearWalls>Clear walls</button></div></div>`;
  h+=walls(r).length?`<div class=box><h3>Wall lengths</h3><ul class=list>${walls(r).map(([a,b],i)=>`<li><div>Wall ${i+1}${r.open.filter(o=>o.w===i).length?` <span class="tag">${r.open.filter(o=>o.w===i).map(o=>o.k).join(', ')}</span>`:''}</div><b style="font:600 19px var(--head)">${f2(dist(r.pts[a],r.pts[b]))} m</b><button class=ib style="color:var(--ink);border-color:var(--rule)" data-act=wall data-i=${i}>Edit</button></li>`).join('')}</ul></div>`:'';
 }else if(S.tab==='structure'){h+=stPanel(r)
 }else if(S.tab==='pins'){
  h+=r.pins.length?`<ul class=list>${r.pins.map((q,i)=>`<li><button class=pinbtn data-act=pin data-id="${esc(q.id)}"><span class=num style="background:${pinCol(q)}">${i+1}</span><div><b>${esc(q.t||PIN[q.k])}</b><div class="small mut">${esc(PIN[q.k])}${q.k==='defect'?' · condition '+(q.r||2):''} · ${esc(q.el||'')}${q.ph&&q.ph.length?' · '+q.ph.length+' photo'+(q.ph.length>1?'s':''):''}</div></div></button></li>`).join('')}</ul>`:`<p class=mut>No pins yet. Tap the plan where you see a defect, want a note, or took a photo.</p>`;
  h+=`<p class="small mut" style="margin-top:12px"><span class=dot style="background:var(--r3)"></span>3 ${RATING[3]} · <span class=dot style="background:var(--r2)"></span>2 ${RATING[2]} · <span class=dot style="background:var(--r1)"></span>1 ${RATING[1]}</p>`;
 }else{
  h+=`<div class=stack style="display:grid;gap:12px"><div class=grid2><label class=f>Floor or level<input data-rm=level value="${esc(r.level)}"></label><label class=f>Ceiling height m<input type=number inputmode=decimal step=0.01 data-rm=h value="${esc(r.h)}"></label></div>
  <label class=f>Zone or wing<input data-rm=zone value="${esc(r.zone||'')}" placeholder="e.g. East wing"></label>
  <label class=f>Room notes<textarea data-rm=notes placeholder="General condition, finishes, services…">${esc(r.notes||'')}</textarea></label>
  ${tiesBox(r)}<div class=row><button class="btn warn" data-act=delRoom>Delete room</button></div></div>`}
 p.innerHTML=h;p.querySelectorAll('[data-sec]').forEach(i=>i.addEventListener('input',()=>{S.sec[S.st][i.dataset.sec]=+i.value||0}));const wl=$('#wl');if(wl){wl.addEventListener('input',drawPlan);wl.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ACT.addWall()}})}
 const ai=$('#angIn');if(ai)ai.addEventListener('input',()=>{S.ang=+ai.value||0;drawPlan()})}

/* ---------- pin and wall sheets ---------- */
function pinSheet(pin,isNew){const r=S.room;const d=JSON.parse(JSON.stringify(pin));const idx=r.pins.findIndex(x=>x.id===pin.id);
 const body=()=>`<div class=stack><div class=row style="justify-content:space-between"><h2 style="margin:0">${isNew?'New pin':'Pin '+(idx+1)}</h2><span class="small mut">${f2(d.x)}, ${f2(d.y)} m</span></div>
  <div class=chips>${Object.keys(PIN).map(k=>`<button class=chip aria-pressed="${d.k===k}" data-k=${k}>${PIN[k]}</button>`).join('')}</div>
  ${d.k==='defect'?`<div><div class="small mut" style="margin-bottom:4px">Condition rating</div><div class=chips>${[3,2,1].map(n=>`<button class="chip r${n}" aria-pressed="${(d.r||2)===n}" data-r=${n}>${n} · ${RATING[n]}</button>`).join('')}</div></div>`:''}
  <div class=grid2><label class=f>Element<select id=pEl>${ELEMENTS.map(e=>`<option${e===d.el?' selected':''}>${e}</option>`).join('')}</select></label><label class=f>Short title<input id=pT value="${esc(d.t)}" placeholder="e.g. Crack above window"></label></div>
  <label class=f>Notes<textarea id=pN placeholder="What you see, likely cause, action">${esc(d.n)}</textarea></label>
  <div><div class=thumbs id=pPh>${(d.ph||[]).map(id=>`<img data-ph="${esc(id)}" alt="Survey photo">`).join('')}</div>
  <div class=row style="margin-top:8px"><label class="btn file">Take photo<input type=file accept="image/*" capture=environment id=pCam></label><label class="btn file">From gallery<input type=file accept="image/*" multiple id=pGal></label></div></div>
  <div class=row style="justify-content:space-between"><button class="btn go" id=pSave>Save pin</button>${isNew?'<button class="btn ghost" data-act=close>Cancel</button>':'<button class="btn warn" id=pDel>Delete</button>'}</div></div>`;
 const mount=p=>{fillThumbs(p);
  p.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{keep(p);d.k=b.dataset.k;if(d.k==='defect'&&!d.r)d.r=2;p.innerHTML=body();mount(p)});
  p.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{keep(p);d.r=+b.dataset.r;p.innerHTML=body();mount(p)});
  const add=async e=>{keep(p);for(const f of e.target.files){try{const data=await shrink(f);const id='ph'+uid();await Store.putPh(id,data);(d.ph=d.ph||[]).push(id);if(d.k==='note'&&!d.t)d.k='photo'}catch(_){toast('Could not read that photo')}}p.innerHTML=body();mount(p)};
  p.querySelector('#pCam').onchange=add;p.querySelector('#pGal').onchange=add;
  p.querySelector('#pSave').onclick=()=>{keep(p);d.at=d.at||new Date().toISOString();if(idx<0)r.pins.push(d);else r.pins[idx]=d;save();closeSheet();drawPlan();drawPanel()};
  const del=p.querySelector('#pDel');if(del)del.onclick=()=>{r.pins.splice(idx,1);save();closeSheet();drawPlan();drawPanel()}};
 const keep=p=>{d.el=p.querySelector('#pEl').value;d.t=p.querySelector('#pT').value;d.n=p.querySelector('#pN').value};
 sheet(body(),mount)}
function wallSheet(i){const r=S.room,[a,b]=walls(r)[i],L=dist(r.pts[a],r.pts[b]);const ops=r.open.map((o,j)=>({...o,j})).filter(o=>o.w===i);
 sheet(`<div class=stack><h2>Wall ${i+1}</h2>
  <label class=f>Length in metres<div class=grid2><input class=big type=number inputmode=decimal step=0.001 id=wLen value="${f2(L)}"><button class="btn go" id=wSet style="min-height:58px">Set length</button></div></label>
  <p class="small mut">${r.closed&&b===0?'This is the closing wall. Changing it moves the corner before it.':'Later corners move with this wall. In a closed room the closing wall takes up the change.'}</p>
  <h3>Doors and windows</h3>${ops.length?`<ul class=list>${ops.map(o=>`<li><div>${o.k==='door'?'Door':'Window'} · ${f2(o.len)} m wide, starts ${f2(o.o)} m from corner ${a+1}</div><button class=ib style="color:var(--r3);border-color:var(--rule)" data-del=${o.j}>Remove</button></li>`).join('')}</ul>`:'<p class="small mut">None on this wall.</p>'}
  <div class=grid3><label class=f>Type<select id=oK><option value=door>Door</option><option value=window>Window</option></select></label><label class=f>From corner m<input type=number inputmode=decimal step=any id=oO></label><label class=f>Width m<input type=number inputmode=decimal step=any id=oW></label></div>
  <div class=row><button class=btn id=oAdd>Add opening</button>${r.pts.length>3||!r.closed?`<button class="btn warn" id=wDel>Delete corner ${b+1}</button>`:''}<button class="btn ghost" data-act=close>Done</button></div></div>`,p=>{
  p.querySelector('#wSet').onclick=()=>{const v=+p.querySelector('#wLen').value;if(!(v>0)){toast('Enter a length in metres');return}setWallLen(r,i,v);r.mis=null;save();closeSheet();drawPlan();drawPanel()};
  p.querySelector('#oAdd').onclick=()=>{const o=+p.querySelector('#oO').value,w=+p.querySelector('#oW').value;if(!(w>0)||o<0||o+w>L+.001){toast('Check the numbers: the opening must fit inside '+f2(L)+' m');return}r.open.push({w:i,o,len:w,k:p.querySelector('#oK').value});save();wallSheet(i);drawPlan();drawPanel()};
  p.querySelectorAll('[data-del]').forEach(x=>x.onclick=()=>{r.open.splice(+x.dataset.del,1);save();wallSheet(i);drawPlan();drawPanel()});
  const dl=p.querySelector('#wDel');if(dl)dl.onclick=()=>{r.pts.splice(b,1);r.open=[];r.mis=null;if(r.pts.length<3)r.closed=false;save();closeSheet();drawPlan();drawPanel();toast('Corner removed; doors and windows on this room were cleared')}})}

/* ---------- report and exports ---------- */
function vReportShell(){return `<header class=bar><button class=ib data-act=back aria-label=Back>‹</button><div class=grow><h1>Report</h1><div class=sub>${esc(S.sv.name)}</div></div></header>
 <main class=band><h3 style="margin-top:0">Export</h3><div class=exp>
 <button class=btn data-act=xReport>Report<span>Web page with plans, schedule, photos; print to PDF</span></button>
 <button class=btn data-act=xFloor>Floor plans<span>SVG of each level, rooms joined</span></button>
 <button class=btn data-act=xSvg>Room plans<span>SVG drawing of every room</span></button>
 <button class=btn data-act=xDxf>CAD plan<span>DXF lines in metres for AutoCAD</span></button>
 <button class=btn data-act=xCsv>Defect schedule<span>CSV for Excel or Sheets</span></button>
 <button class=btn data-act=xSt>Structural schedule<span>CSV of columns, walls, beams</span></button>
 <button class=btn data-act=xJson>Backup<span>Whole survey with photos (JSON)</span></button></div>
 <div class=rep id=rep style="margin-top:26px"><p class=mut>Building the report…</p></div></main>`}
function qaHTML(sv){const qa=(sv.qa||[]).filter(q=>sv.rooms.some(r=>r.id===q.room));const rooms=sv.rooms;
 const laser=rooms.filter(r=>r.pts.length>1&&!qa.some(q=>q.room===r.id&&q.kind==='walls'));const lv=[...new Set(rooms.map(r=>r.level||'Ground floor'))];
 const tied=rooms.filter(r=>r.anch>=2).length;
 let h=`<section><h3>Survey control and accuracy</h3><ul style="font-size:14px">`;
 if(laser.length)h+=`<li>${laser.length} room${laser.length>1?'s':''} measured wall by wall with laser or tape. Closing errors were spread over the walls in proportion to length.</li>`;
 if(qa.length)h+=`<li>${qa.length} AR capture session${qa.length>1?'s':''} on ${esc([...new Set(qa.map(q=>q.device))].join(', '))}. Every AR point is the average of about 0.6 s of readings taken with the phone held still.</li>`;
 if(sv.ctrl.length)h+=`<li>${sv.ctrl.length} control markers on ${lv.length} level${lv.length>1?'s':''}, fixed by laser. ${tied} of ${rooms.length} rooms are fitted to two or more markers.</li>`;
 for(const[lv,a]of Object.entries(sv.adj||{}))h+=`<li>${esc(lv)}: least-squares network adjustment of ${a.n} measurements (${a.dof} redundant), fit factor ${a.s0!=null?a.s0.toFixed(2):'–'}, largest marker error ellipse ±${mm(a.worstE)} at 95%.${a.flag&&a.flag.length?' Flagged: '+esc(a.flag.join('; '))+'.':' No measurement failed the outlier test.'}</li>`;
 if(sv.checks.length)h+=`<li>${sv.checks.length} independent check distance${sv.checks.length>1?'s':''} between markers (see each floor plan).</li>`;
 h+='</ul>';
 if(qa.length){const nm=id=>(rooms.find(r=>r.id===id)||{}).name||'';
  h+=`<table class=stack><thead><tr><th>Date</th><th>Plan</th><th>Points</th><th>Control fit</th><th>Drift</th><th>Calibration</th><th>Grade</th></tr></thead><tbody>${qa.map(q=>`<tr><td>${esc(new Date(q.at).toLocaleDateString())}</td><td>${esc(nm(q.room))}</td><td>${q.n}</td><td>${q.reg?'RMS '+mm(q.reg.rms)+', worst '+mm(q.reg.max)+' ('+q.reg.n+')':'Local only'}</td><td>${q.checks?mm(q.drift)+' ('+q.checks+' check'+(q.checks>1?'s':'')+')':'Not checked'}</td><td>${[q.touch?(q.pivot!=null?'edge '+mm(q.pivot):'edge uncalibrated'):'aimed',q.scale?'scale '+(q.scale>0?'+':'')+q.scale.toFixed(2)+'%':''].filter(Boolean).join(', ')}</td><td><b>${esc(q.grade)}</b></td></tr>`).join('')}</tbody></table>
  <p style="font-size:13px;color:#5a636c">Grades: A within 1 cm, B within 3 cm, C over 3 cm or tracking lost, judged on the worst of control fit, drift, capture steadiness and phone calibration.</p>`}
 return h+'</section>'}
async function reportHTML(sv,file){const rooms=sv.rooms,tot=rooms.reduce((s,r)=>s+area(r),0);const all=rooms.flatMap(r=>r.pins);const c={1:0,2:0,3:0};all.forEach(p=>{if(p.k==='defect')c[p.r||2]++});
 let h=(CFG.company||CFG.name?`<div class=rhead><div><b>${esc(CFG.company||CFG.name)}</b>${CFG.company&&CFG.name?'<br>'+esc(CFG.name):''}${CFG.reg?'<br>Reg. '+esc(CFG.reg):''}${CFG.contact?'<br>'+esc(CFG.contact):''}</div><div style="text-align:end">Report date ${esc(today())}<br>Survey date ${esc(sv.date||'')}</div></div>`:'')+`<h2>${esc(sv.name)}</h2><p>${esc(sv.kind)} survey${sv.addr?' · '+esc(sv.addr):''}${sv.client?' · for '+esc(sv.client):''} · ${esc(sv.date)}</p>
 <div class=sum><div><b>${rooms.length}</b>rooms</div><div><b>${tot.toFixed(1)}</b>m² floor area</div><div><b style="color:#d93025">${c[3]}</b>condition 3</div><div><b style="color:#b37600">${c[2]}</b>condition 2</div><div><b style="color:#1f9d55">${c[1]}</b>condition 1</div>${rooms.some(r=>r.els.length)?`<div><b>${rooms.reduce((n,r)=>n+r.els.length,0)}</b>structural elements</div>`:''}</div>`;
 const urgent=rooms.flatMap((r,ri)=>r.pins.map((p,pi)=>({r,p,ref:(ri+1)+'.'+(pi+1)}))).filter(x=>x.p.k==='defect'&&x.p.r===3);
 if(urgent.length)h+=`<h3>Urgent items</h3><ul>${urgent.map(x=>`<li><b>${x.ref}</b> ${esc(x.r.name)}: ${esc(x.p.t||x.p.el)}${x.p.n?' · '+esc(x.p.n):''}</li>`).join('')}</ul>`;
 for(const lv of lvls(sv)){const rs=rooms.filter(r=>(r.level||'Ground floor')===lv),cm=sv.ctrl.filter(m=>m.level===lv);if(!rs.some(r=>r.pos)&&!cm.length)continue;
  h+=`<section><h3>Floor plan · ${esc(lv)}</h3>`+floorSVG(sv,lv,720,480,{print:true,cls:'plan',pins:false}).svg.replace('<svg ','<svg style="width:100%;height:auto" ');
  const zs=zoneStats(sv,lv);h+=`<p style="font-size:14px">${zs.map(z=>`<span class=dot style="background:${z.st.c}"></span><b>${esc(z.zone||'No zone')}</b>: ${esc(z.st.t)}${z.rms!=null?' (RMS '+(z.rms*100).toFixed(1)+' cm)':''}`).join('<br>')}</p>`;
  if(cm.length)h+=`<table><thead><tr><th>Marker</th><th>X m</th><th>Y m</th><th>How set</th></tr></thead><tbody>${cm.map(m=>`<tr><td><b>${esc(m.lab)}</b>${m.n?' · '+esc(m.n):''}</td><td class=n>${f2(m.x)}</td><td class=n>${f2(m.y)}</td><td>${esc(m.how||'')}</td></tr>`).join('')}</tbody></table>`;
  const ck=sv.checks.filter(c=>mk(sv,c.a)&&mk(sv,c.b)&&mk(sv,c.a).level===lv);if(ck.length)h+=`<p style="font-size:14px">Check distances: ${ck.map(c=>{const d=dist(mk(sv,c.a),mk(sv,c.b));return esc(mk(sv,c.a).lab)+'–'+esc(mk(sv,c.b).lab)+' '+((c.d-d)*100).toFixed(1)+' cm'}).join(' · ')}</p>`;
  h+='</section>'}
 h+=qaHTML(sv);
 for(const[ri,r]of rooms.entries()){const s=stats(r);const ws=walls(r);
  h+=`<section style="break-inside:avoid-page"><h3>${ri+1}. ${esc(r.name)} <span style="font-weight:400;font-size:15px;color:#5a636c">${esc(r.level)}</span></h3>`;
  h+=planSVG(r,720,420,{print:true,cls:'plan',pad:r.grid.x.length?72:48}).svg.replace('<svg ','<svg style="width:100%;height:auto" ');
  h+=`<p>${r.closed?`Floor area <b>${s.a.toFixed(2)} m²</b> · perimeter ${s.pr.toFixed(2)} m · ceiling ${f2(r.h||0)} m · volume ${s.v.toFixed(1)} m³`:'Room not closed yet'}${r.mis!=null?` · misclosure ${(r.mis*100).toFixed(1)} cm`:''}</p>`;
  if(ws.length)h+=`<p style="font-size:14px">Walls: ${ws.map(([a,b],i)=>`W${i+1} ${f2(dist(r.pts[a],r.pts[b]))}`).join(' · ')} m${r.open.length?'<br>Openings: '+r.open.map(o=>`${o.k} ${f2(o.len)} m on W${o.w+1}`).join(' · '):''}</p>`;
  if(r.notes)h+=`<p>${esc(r.notes)}</p>`;
  if(r.pins.length){h+=`<table class=stack><thead><tr><th>Ref</th><th>Type</th><th>Element</th><th>Finding</th><th>Photos</th></tr></thead><tbody>`;
   for(const[pi,p]of r.pins.entries()){let ph='';for(const id of p.ph||[]){const d=await Store.getPh(id);ph+=d&&d.startsWith('data:image/')?`<img class=ph src="${d}" alt="Photo for ${ri+1}.${pi+1}">`:'<span style="color:#5a636c">photo on another device</span> '}
    h+=`<tr><td><b>${ri+1}.${pi+1}</b></td><td><span class=dot style="background:${pinCol(p)}"></span>${p.k==='defect'?'Condition '+(p.r||2):esc(PIN[p.k])}</td><td>${esc(p.el)}</td><td><b>${esc(p.t||'')}</b>${p.n?'<br>'+esc(p.n):''}</td><td>${ph}</td></tr>`}
   h+='</tbody></table>'}
  if(r.els.length){const grp={};r.els.forEach(e=>{const k=e.t+'|'+secTxt(e);const g=grp[k]=grp[k]||{t:e.t,sec:secTxt(e),n:0,len:0};g.n++;g.len+=elLen(e)});
   h+=`<h3 style="font-size:17px">Structural elements</h3>${r.grid.x.length&&r.grid.y.length?`<p style="font-size:14px">Grid 1–${r.grid.x.length} at ${r.grid.x.map(f2).join(', ')} m; A–${gLab(r.grid.y.length-1)} at ${r.grid.y.map(f2).join(', ')} m</p>`:''}
   <table><thead><tr><th>Element</th><th>Section cm</th><th>Count</th><th>Total length m</th></tr></thead><tbody>${Object.values(grp).map(g=>`<tr><td>${ST[g.t].n}</td><td>${esc(g.sec)}</td><td class=n>${g.n}</td><td class=n>${g.len?g.len.toFixed(2):''}</td></tr>`).join('')}</tbody></table>
   <div class=scroll style="margin-top:10px"><table style="min-width:560px"><thead><tr><th>Label</th><th>Type</th><th>Section cm</th><th>Position</th><th>Length m</th><th>Notes</th></tr></thead><tbody>${r.els.map(e=>`<tr><td><b>${esc(e.lab)}</b></td><td>${ST[e.t].n}</td><td>${esc(secTxt(e))}${e.rot?' · '+esc(e.rot)+'°':''}</td><td>${esc(gridRef(r,e.x,e.y))}${LIN(e.t)?' to '+esc(gridRef(r,e.x2,e.y2)):''}</td><td class=n>${LIN(e.t)?f2(elLen(e)):''}</td><td>${esc(e.n||'')}</td></tr>`).join('')}</tbody></table></div>`}
  h+='</section>'}
 if(!rooms.length)h+='<p>No rooms in this survey yet.</p>';
 if(CFG.foot)h+=`<p style="font-size:13px;margin-top:24px;white-space:pre-line">${esc(CFG.foot)}</p>`;
 h+=`<p style="font-size:13px;color:#5a636c;margin-top:24px">Condition ratings: 3 ${RATING[3]}; 2 ${RATING[2]}; 1 ${RATING[1]}. Plans are drawn from phone and hand measurements; see Survey control and accuracy for how each part was measured and checked.</p>`;
 return h}
async function fillReport(){const sv=S.sv;$('#rep').innerHTML=await reportHTML(sv)}
const slug=s=>(s||'survey').toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi,'-').replace(/^-|-$/g,'')||'survey';
function svgAll(sv){const sc=60,pad=50;let x=20,y=20,rowH=0,maxW=1600,parts=[],W=0;
 for(const r of sv.rooms){if(!r.pts.length&&!r.els.length)continue;const b=bounds(r);const w=Math.round((b.x1-b.x0)*sc+pad*2),h=Math.round((b.y1-b.y0)*sc+pad*2)+30;if(x+w>maxW&&x>20){x=20;y+=rowH+20;rowH=0}
  const T={s:sc,ox:pad-b.x0*sc,oy:pad+30-b.y0*sc};parts.push(`<g transform="translate(${x},${y})"><text x="0" y="22" style="font:700 22px Arial Narrow,sans-serif;fill:#16181a">${esc(r.name)}</text>${planSVG(r,w,h,{print:true,T}).svg}</g>`);x+=w+20;rowH=Math.max(rowH,h);W=Math.max(W,x)}
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W||400}" height="${y+rowH+20}" viewBox="0 0 ${W||400} ${y+rowH+20}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`}
function dxf(sv){const L=[];const ln=(ly,a,b)=>L.push('0','LINE','8',ly,'10',a.x.toFixed(4),'20',(-a.y).toFixed(4),'30','0','11',b.x.toFixed(4),'21',(-b.y).toFixed(4),'31','0');
 const tx=(ly,p,t,hgt)=>L.push('0','TEXT','8',ly,'10',p.x.toFixed(4),'20',(-p.y).toFixed(4),'30','0','40',String(hgt),'1',String(t).replace(/[\r\n]+/g,' '));
 let off=0;for(const lv of lvls(sv)){const rooms=sv.rooms.filter(r=>(r.level||'Ground floor')===lv&&(r.pts.length||r.els.length));const cm=sv.ctrl.filter(m=>m.level===lv);if(!rooms.length&&!cm.length)continue;
 const lay=floorLayout(sv,rooms),fr=rooms.map(r=>({r:placeRoom(r,lay[r.id].pos),ri:sv.rooms.indexOf(r)}));
 const lb=bounds({pts:[...fr.flatMap(o=>[...o.r.pts,...o.r.els.flatMap(elPts)]),...cm],pins:[],els:[]}),dx=off-lb.x0,P=q=>({x:q.x+dx,y:q.y});
 tx('LEVELS',P({x:lb.x0,y:lb.y0-1.2}),lv,.4);cm.forEach(m=>{const c=P(m);L.push('0','POINT','8','CONTROL','10',c.x.toFixed(4),'20',(-c.y).toFixed(4),'30','0');tx('CONTROL',P({x:m.x+.1,y:m.y-.1}),m.lab,.2)});
 fr.forEach(({r,ri})=>{const b=bounds(r);
  walls(r).forEach(([a,c],i)=>{const A=P(r.pts[a]),B=P(r.pts[c]);ln('WALLS',A,B);const Lw=dist(A,B);if(!Lw)return;const u={x:(B.x-A.x)/Lw,y:(B.y-A.y)/Lw};
   r.open.filter(o=>o.w===i).forEach(o=>ln(o.k==='door'?'DOORS':'WINDOWS',{x:A.x+u.x*o.o,y:A.y+u.y*o.o},{x:A.x+u.x*(o.o+o.len),y:A.y+u.y*(o.o+o.len)}))});
  const gr=r.grid;if(gr.x.length&&gr.y.length){const x0=Math.min(...gr.x)-1,x1=Math.max(...gr.x)+1,y0=Math.min(...gr.y)-1,y1=Math.max(...gr.y)+1;gr.x.forEach((x,i)=>{ln('GRID',P({x,y:y0}),P({x,y:y1}));tx('GRID',P({x:x-.1,y:y0-.2}),String(i+1),.3)});gr.y.forEach((y,i)=>{ln('GRID',P({x:x0,y}),P({x:x1,y}));tx('GRID',P({x:x0-.5,y:y+.1}),gLab(i),.3)})}
  r.els.forEach(e=>{const ly={col:'COLUMNS',wall:'WALLS_STR',beam:'BEAMS',shear:'SHEAR_WALLS',open:'SLAB_OPENINGS'}[e.t];
   if(e.t==='col'&&e.shape==='round'){const c=P(e);L.push('0','CIRCLE','8',ly,'10',c.x.toFixed(4),'20',(-c.y).toFixed(4),'30','0','40',(e.b/200).toFixed(4))}
   else if(!LIN(e.t)){const w=e.b/200,h=e.h/200,a=(e.rot||0)*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);const q=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([u,v])=>P({x:e.x+u*cs-v*sn,y:e.y+u*sn+v*cs}));for(let i=0;i<4;i++)ln(ly,q[i],q[(i+1)%4]);if(e.t==='open'){ln(ly,q[0],q[2]);ln(ly,q[1],q[3])}}
   else{const A=P(e),B=P({x:e.x2,y:e.y2}),Lw=dist(A,B)||1,n={x:-(B.y-A.y)/Lw*e.b/200,y:(B.x-A.x)/Lw*e.b/200};const q=[{x:A.x+n.x,y:A.y+n.y},{x:B.x+n.x,y:B.y+n.y},{x:B.x-n.x,y:B.y-n.y},{x:A.x-n.x,y:A.y-n.y}];for(let i=0;i<4;i++)ln(ly,q[i],q[(i+1)%4])}
   tx('STR_LABELS',P({x:e.x+.15,y:e.y-.15}),e.lab+' '+secTxt(e).replace('×','x').replace('Ø','D'),.12)});
  tx('LABELS',P({x:b.x0,y:b.y0-.5}),r.name+(r.closed?' '+area(r).toFixed(2)+' m2':''),.25);
  r.pins.forEach((q,pi)=>tx('PINS',P(q),(ri+1)+'.'+(pi+1),.15));(r.txt||[]).forEach(x=>tx('TEXT',P(x),x.t,(x.s||14)/14*.18));(r.dims||[]).forEach(d=>{const A=P(d.a),B=P(d.b);ln('DIMENSIONS',A,B);tx('DIMENSIONS',{x:(A.x+B.x)/2,y:(A.y+B.y)/2-.08},dist(A,B).toFixed(3),.12)})});off+=lb.x1-lb.x0+5}
 return ['0','SECTION','2','HEADER','9','$INSUNITS','70','6','0','ENDSEC','0','SECTION','2','ENTITIES',...L,'0','ENDSEC','0','EOF'].join('\r\n')}
function csv(sv){const q=v=>{const s=String(v??'');return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};const rows=[['Ref','Room','Level','Type','Condition','Element','Title','Notes','X m','Y m','Photos','Recorded']];
 sv.rooms.forEach((r,ri)=>r.pins.forEach((p,pi)=>rows.push([(ri+1)+'.'+(pi+1),r.name,r.level,PIN[p.k],p.k==='defect'?p.r||2:'',p.el,p.t,p.n,f2(p.x),f2(p.y),(p.ph||[]).length,p.at||''])));
 return '﻿'+rows.map(r=>r.map(q).join(',')).join('\r\n')}
function csvSt(sv){const q=v=>{const s=String(v??'');return /[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};const rows=[['Plan','Level','Label','Type','Shape','Width or dia cm','Depth cm','Rotation deg','X m','Y m','X2 m','Y2 m','Length m','Grid position','Notes']];
 sv.rooms.forEach(r=>r.els.forEach(e=>rows.push([r.name,r.level,e.lab,ST[e.t].n,e.t==='col'?e.shape:'',e.b,e.h||'',e.rot||'',f2(e.x),f2(e.y),LIN(e.t)?f2(e.x2):'',LIN(e.t)?f2(e.y2):'',LIN(e.t)?f2(elLen(e)):'',gridRef(r,e.x,e.y),e.n||''])));
 return '\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')}
async function backup(sv){const ph={};for(const r of sv.rooms)for(const p of r.pins)for(const id of p.ph||[]){const d=await Store.getPh(id);if(d)ph[id]=d}return JSON.stringify({app:'roleve-survey',v:1,survey:sv,photos:ph})}

/* ---------- actions ---------- */
const open=(sv,room)=>{if(room!==S.room){S.cam=null;S.sel=[];S.meas=null;S.pend=null;S.cur=null}S.sv=sv;S.room=room||null;S.view=room?'room':'survey';render()};
const ACT={
 close:closeSheet,home:()=>{S.view='home';S.sv=null;S.room=null;render()},
 newSurvey:()=>{const sv=newSurvey();S.list.push(sv);S.sv=sv;save(true);open(sv)},
 sample:()=>{const sv=norm(sampleSurvey());sampleCtrl(sv);solveAll(sv);S.list.push(sv);S.sv=sv;save(true);open(sv);toast('Sample survey added. It is example data you can edit or delete.')},
 openSurvey:b=>open(S.list.find(x=>x.id===b.dataset.id)),
 delSurvey:()=>confirmSheet('Delete "'+S.sv.name+'" and all its rooms?','Delete survey',()=>{const id=S.sv.id;S.list=S.list.filter(x=>x.id!==id);Store.del(id);Cloud.del(id);ACT.home()}),
 addRoom:()=>{const r=newRoom(S.sv);S.sv.rooms.push(r);S.tab='walls';save();open(S.sv,r)},
 openRoom:b=>{S.tab='walls';open(S.sv,S.sv.rooms.find(x=>x.id===b.dataset.id))},
 back:()=>{if(S.view==='report'){S.view=S.prev==='room'&&S.room?'room':S.prev==='floor'?'floor':'survey'}else{S.view='survey'}render()},
 report:()=>{S.prev=S.view;S.view='report';render()},
 floor:()=>{if(S.room)S.lvl=S.room.level;S.view='floor';solveAll(S.sv);render()},
 ftab:b=>{S.ftab=b.dataset.t;drawFPanel()},flvl:b=>{S.lvl=b.dataset.v;S.fsel=null;S.zone='';drawFloor();drawFPanel()},
 fsel:b=>{S.fsel=b.dataset.id;drawFloor();drawFPanel()},fzone:b=>{S.zone=b.dataset.v;drawFloor();drawFPanel()},
 fpApply:()=>{const r=S.sv.rooms.find(x=>x.id===S.fsel);if(!r)return;const x=+$('#fpx').value,y=+$('#fpy').value,rot=+$('#fpr').value||0;r.pos={x:isFinite(x)?r2(x):0,y:isFinite(y)?r2(y):0,rot};solveAll(S.sv);save();drawFloor();drawFPanel()},
 fpRot:()=>{const r=S.sv.rooms.find(x=>x.id===S.fsel);if(!r)return;const p=r.pos||{x:+$('#fpx').value||0,y:+$('#fpy').value||0,rot:0};r.pos={...p,rot:((+p.rot||0)+90)%360};solveAll(S.sv);save();drawFloor();drawFPanel()},
 fpOpen:()=>{const r=S.sv.rooms.find(x=>x.id===S.fsel);if(r){S.tab='room';open(S.sv,r)}},
 mHow:b=>{S.mHow=b.dataset.v;drawFPanel()},mSide:b=>{S.mSide=b.dataset.v;const k=['mdA','mdB'].map(i=>$('#'+i).value);drawFPanel();$('#mdA').value=k[0];$('#mdB').value=k[1]},
 mAdd:()=>{const sv=S.sv,ms=sv.ctrl.filter(m=>m.level===S.lvl);const lab='M'+(sv.ctrl.reduce((n,m)=>Math.max(n,+(String(m.lab).match(/\d+$/)||[0])[0]),0)+1);let m;
  if(ms.length>=2&&S.mHow!=='xy'){const A=mk(sv,$('#mA').value),B=mk(sv,$('#mB').value),dA=+$('#mdA').value,dB=+$('#mdB').value;if(!(dA>0&&dB>0)){toast('Enter both laser distances');return}const q=markerFrom2(A,dA,B,dB,S.mSide);if(q.err){toast(q.err);return}m={x:q.x,y:q.y,how:'From '+A.lab+' '+f2(dA)+' m and '+B.lab+' '+f2(dB)+' m',obs:[{m:A.id,d:dA},{m:B.id,d:dB}]}}
  else{const xv=$('#mX').value,yv=$('#mY').value;if(xv===''||yv===''||!isFinite(+xv)||!isFinite(+yv)){toast('Enter X and Y in metres');return}m={x:r2(+xv),y:r2(+yv),how:ms.length?'Coordinates':'Origin'}}
  sv.ctrl.push({id:'m'+uid(),lab,level:S.lvl,n:'',...m});solveAll(sv);save();drawFloor();drawFPanel();toast(lab+' added at '+f2(m.x)+', '+f2(m.y)+' m')},
 mEdit:b=>markerSheet(b.dataset.id),
 cAdd:()=>{const d=+$('#cD').value,a=$('#cA').value,b=$('#cB').value;if(!(d>0)||a===b){toast('Pick two markers and enter the measured distance');return}S.sv.checks.push({id:'c'+uid(),a,b,d});save();drawFPanel()},
 cDel:b=>{S.sv.checks=S.sv.checks.filter(c=>c.id!==b.dataset.id);save();drawFPanel()},
 tieAdd:()=>{S.tie=!S.tie;drawPanel();drawPlan()},
 tieDel:b=>{S.room.ties.splice(+b.dataset.i,1);solveAll(S.sv);save();drawPanel();drawPlan()},
 allEls:()=>{S.allEls=true;drawPanel()},
 tab:b=>{S.tab=b.dataset.t;S.pend=null;S.tie=false;drawPanel();drawPlan()},
 turn:b=>{S.turn=b.dataset.t;const v=$('#wl')&&$('#wl').value;drawPanel();if(v)$('#wl').value=v;drawPlan()},
 addWall:()=>{const r=S.room,el=$('#wl'),L=+el.value;if(!(L>0)){toast('Type the wall length in metres');el.focus();return}const{a,b}=nextPt(r,L);if(!r.pts.length)r.pts.push({x:0,y:0});r.pts.push({x:r2(b.x),y:r2(b.y)});r.mis=null;save();drawPanel();drawPlan();const w=$('#wl');if(w)w.focus()},
 undo:()=>{const r=S.room;r.pts.pop();if(r.pts.length===1)r.pts=[];r.open=r.open.filter(o=>o.w<walls(r).length);save();drawPanel();drawPlan()},
 closeRoom:()=>{closeRoom(S.room);save();drawPanel();drawPlan()},
 rect:()=>{const w=+$('#rw').value,l=+$('#rl').value;if(!(w>0&&l>0)){toast('Enter width and length');return}const r=S.room;r.pts=[{x:0,y:0},{x:w,y:0},{x:w,y:l},{x:0,y:l}];r.closed=true;r.mis=null;r.open=[];save();drawPanel();drawPlan()},
 square:()=>{squareUp(S.room);save();drawPanel();drawPlan()},
 reopen:()=>{const r=S.room;r.closed=false;r.open=r.open.filter(o=>o.w<walls(r).length);save();drawPanel();drawPlan()},
 clearWalls:()=>confirmSheet('Clear all walls of '+S.room.name+'?','Clear walls',()=>{const r=S.room;r.pts=[];r.closed=false;r.open=[];r.mis=null;save();drawPanel();drawPlan()}),
 wall:b=>wallSheet(+b.dataset.i),
 pin:b=>{const p=S.room.pins.find(x=>x.id===b.dataset.id);if(p)pinSheet(p,false)},
 delRoom:()=>confirmSheet('Delete '+S.room.name+'?','Delete room',()=>{S.sv.rooms=S.sv.rooms.filter(x=>x!==S.room);S.room=null;save();S.view='survey';render()}),
 ar:()=>startAR('walls'),arSt:()=>startAR('st'),
 stT:b=>{S.st=b.dataset.t;S.tool=S.st;S.sel=[];S.pend=null;if(typeof syncTools==='function')syncTools();drawPanel();drawPlan()},
 stShape:b=>{S.sec.col.shape=b.dataset.v;drawPanel();drawPlan()},
 stPre:b=>{const s=S.sec[S.st];s.b=+b.dataset.b||s.b;s.h=+b.dataset.h||0;if(S.st==='col'){s.shape=b.dataset.shape||'rect';s.rot=+b.dataset.rot||0}drawPanel();drawPlan()},
 stCancel:()=>{S.pend=null;drawPanel();drawPlan()},
 stGrid:()=>{const r=S.room;placeAt({x:r.grid.x[+$('#gX').value],y:r.grid.y[+$('#gY').value]})},
 stFill:()=>{const r=S.room;let n=0;for(const x of r.grid.x)for(const y of r.grid.y)if(!r.els.some(e=>e.t==='col'&&Math.hypot(e.x-x,e.y-y)<.15)){r.els.push(mkEl(r,'col',{x,y}));n++}save();drawPlan();drawPanel();toast(n?n+' columns added':'Every crossing already has a column')},
 gApply:()=>{const r=S.room;const x=parseSp($('#gsx').value,r.grid.x[0]??0),y=parseSp($('#gsy').value,r.grid.y[0]??0);if(!x.length||!y.length){toast('Enter spacings for both X and Y, for example 5, 6');return}r.grid={x,y};save();drawPlan();drawPanel()},
 gCols:()=>{if(gridFromCols(S.room)){save();drawPlan();drawPanel();toast('Grid set from column positions')}},
 gClear:()=>{S.room.grid={x:[],y:[]};save();drawPlan();drawPanel()},
 el:b=>elSheet(b.dataset.id),
 xReport:async()=>{const sv=S.sv;const body=await reportHTML(sv,true);const css=`body{font:15px/1.5 Arial,sans-serif;color:#16181a;max-width:820px;margin:24px auto;padding:0 16px}h2{font-size:28px;margin:0 0 6px}h3{font-size:19px;margin:22px 0 8px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:6px;border-bottom:1px solid #dde2e7;vertical-align:top}.ph{width:110px;height:110px;object-fit:cover;margin:2px}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}.sum{display:flex;gap:18px;flex-wrap:wrap;margin:12px 0}.sum b{display:block;font-size:26px}.plan{border:1px solid #dde2e7}.rhead{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #1f2326;padding-bottom:10px;margin-bottom:18px;font-size:14px}.rhead b{font-size:18px}@media print{section{break-inside:avoid}}`;
  offer(slug(sv.name)+'-report.html',`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(sv.name)} report</title><style>${css}</style></head><body>${body}</body></html>`)},
 xFloor:()=>{const sv=S.sv;let y=0,parts='';for(const lv of lvls(sv)){parts+=`<text x="20" y="${y+34}" style="font:700 26px Arial Narrow,sans-serif;fill:#16181a">${esc(lv)}</text><g transform="translate(0,${y+44})">${floorSVG(sv,lv,1600,1000,{print:true}).svg}</g>`;y+=1060}offer(slug(sv.name)+'-floor-plans.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="${y}" viewBox="0 0 1600 ${y}"><rect width="100%" height="100%" fill="#fff"/>${parts}</svg>`)},
 xSvg:()=>offer(slug(S.sv.name)+'-plans.svg',svgAll(S.sv)),
 xDxf:()=>offer(slug(S.sv.name)+'-plans.dxf',dxf(S.sv)),
 xCsv:()=>offer(slug(S.sv.name)+'-defects.csv',csv(S.sv)),
 xSt:()=>offer(slug(S.sv.name)+'-structure.csv',csvSt(S.sv)),
 xJson:async()=>{const sv=S.sv;await offer(slug(sv.name)+'-'+today()+'-backup.json',await backup(sv));sv.backedUp=Date.now()+1000;Store.put(sv)},
 calib:()=>{S.prevCal=S.view;S.view='calib';render()},calBack:()=>{S.view=S.prevCal&&S.prevCal!=='calib'?S.prevCal:'survey';render()},
 calPivot:()=>startAR('pivot'),
 calScale:()=>{const v=+$('#calRef').value;if(!(v>=1&&v<=60)){toast('Enter the laser baseline in metres, between 1 and 60');$('#calRef').focus();return}S.calRef=v;startAR('scale',{ref:v,mode:S.calMode||'aim'})},
 calMode:b=>{S.calRef=$('#calRef').value;S.calMode=b.dataset.v;render()},
 calReset:()=>confirmSheet('Clear all calibration on this phone?','Clear',()=>{setCal({});render()}),
 settings:()=>{S.prevSet=S.view;S.view='settings';render()},setBack:()=>{S.view=S.prevSet&&S.prevSet!=='settings'?S.prevSet:'home';render()},
 setSave:()=>{for(const i of document.querySelectorAll('[data-cfg]'))CFG[i.dataset.cfg]=i.dataset.cfg==='dp'?+i.value:i.value.trim();saveCfg();toast('Settings saved');ACT.setBack()},
 install:async()=>{if(!INST)return;INST.prompt();try{await INST.userChoice}catch(e){}INST=null;render()},
 allBackup:async()=>{const out=[];for(const sv of S.list)out.push(JSON.parse(await backup(sv)));await offer('roleve-all-surveys-'+today()+'.json',JSON.stringify({app:'roleve-survey',v:1,all:out}));const t=Date.now()+1000;S.list.forEach(sv=>{sv.backedUp=t;Store.put(sv)});render()}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.tagName==='INPUT')return;const a=b.dataset.act;
 if(ACT[a])ACT[a](b,e)});
document.addEventListener('change',async e=>{const t=e.target;
 if(t.dataset.act==='import'){const f=t.files[0];if(!f)return;try{const j=JSON.parse(await f.text());if(j.app==='roleve-survey'&&Array.isArray(j.all)){let n=0;for(const one of j.all){if(!one||!one.survey||!Array.isArray(one.survey.rooms))continue;for(const[id,d]of Object.entries(one.photos||{}))if(typeof d==='string'&&d.startsWith('data:image/'))await Store.putPh(id,d);const sv=norm(one.survey);const i=S.list.findIndex(x=>x.id===sv.id);if(i>=0)S.list[i]=sv;else S.list.push(sv);await Store.put(sv);n++}S.view='home';S.sv=null;render();toast(n+' surveys restored');return}if(j.app!=='roleve-survey'||!j.survey||!Array.isArray(j.survey.rooms))throw 0;for(const[id,d]of Object.entries(j.photos||{}))if(typeof d==='string'&&d.startsWith('data:image/'))await Store.putPh(id,d);const sv=norm(j.survey);const i=S.list.findIndex(x=>x.id===sv.id);if(i>=0)S.list[i]=sv;else S.list.push(sv);S.sv=sv;save(true);open(sv);toast('Backup restored')}catch(_){toast('That file is not a ROLEVE backup')}return}
 if(t.dataset.sv&&S.sv){S.sv[t.dataset.sv]=t.value;save()}
 if(t.dataset.fz!==undefined&&S.sv){const r=S.sv.rooms.find(x=>x.id===S.fsel);if(r){r.zone=t.value.trim();save();drawFPanel()}}
 if(t.dataset.tie!==undefined&&S.room){S.room.ties[+t.dataset.tie].m=t.value||null;solveAll(S.sv);save();drawPanel();drawPlan()}
 if(t.dataset.rm&&S.room){S.room[t.dataset.rm]=t.dataset.rm==='h'?(+t.value||0):t.value;save();if(t.dataset.rm==='h'||t.dataset.rm==='name')drawPlan();if(t.dataset.rm==='level')solveAll(S.sv)}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.sv&&S.sv){S.sv[t.dataset.sv]=t.value;save()}if(t.dataset.rm==='name'&&S.room){S.room.name=t.value;save()}});

/* ---------- plan canvas: tools, camera, snaps, selection, history ---------- */
const TOOLS=[['sel','Select','M5 3l14 8-6 2-3 6z'],['draw','Walls','M4 20V6h10v8h6'],['door','Door','M5 20V4h10v16M15 20a10 10 0 0 0-10-10'],['window','Window','M3 9h18M3 15h18M3 9v6M21 9v6'],
 ['col','Column','M7 7h10v10H7z'],['wall','Str. wall','M3 9h18v6H3z'],['beam','Beam','M3 9h18M3 15h18'],['shear','Shear wall','M3 9h18v6H3zM3 9l6 6M9 9l6 6M15 9l6 6'],['open','Slab hole','M5 5h14v14H5zM5 5l14 14M19 5L5 19'],
 ['pin','Pin','M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z'],['text','Text','M5 6h14M12 6v13'],['measure','Measure','M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2']];
const TNAME=Object.fromEntries(TOOLS.map(t=>[t[0],t[1]]));
const ico=(d,s)=>`<svg viewBox="0 0 24 24" width="${s||22}" height="${s||22}" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const LAY_KEY='roleve-layers',LAYS=[['arch','Walls, doors, windows'],['str','Structure'],['grid','Gridlines'],['dims','Dimensions'],['pins','Pins'],['text','Text'],['ctrl','Control markers']];
S.lay=(()=>{try{return{arch:1,str:1,grid:1,dims:1,pins:1,text:1,ctrl:1,...JSON.parse(localStorage.getItem(LAY_KEY)||'{}')}}catch(e){return{arch:1,str:1,grid:1,dims:1,pins:1,text:1,ctrl:1}}})();
Object.assign(S,{tool:'sel',sel:[],cam:null,snapOn:true,full:false,cur:null,meas:null,opw:{door:.9,window:1.2},multi:false});

/* history: snapshots of the room's drawing */
let H={room:null,u:[],r:[],last:null,mute:false};
const hSnap=r=>JSON.stringify({pts:r.pts,closed:r.closed,open:r.open,pins:r.pins,els:r.els,grid:r.grid,txt:r.txt,dims:r.dims,h:r.h,mis:r.mis,ties:r.ties});
function histInit(){if(S.room&&H.room!==S.room.id)H={room:S.room.id,u:[],r:[],last:hSnap(S.room),mute:false}}
function histRec(){if(!S.room||H.mute)return;if(H.room!==S.room.id){histInit();return}const c=hSnap(S.room);if(c!==H.last){H.u.push(H.last);if(H.u.length>150)H.u.shift();H.last=c;H.r=[]}}
function histGo(back){const from=back?H.u:H.r,to=back?H.r:H.u;if(!from.length){toast(back?'Nothing to undo':'Nothing to redo');return}to.push(H.last);H.last=from.pop();Object.assign(S.room,JSON.parse(H.last));H.mute=true;S.sel=[];S.pend=null;solveAll(S.sv);save();H.mute=false;drawPlan();drawPanel()}

/* snapping: corners, element points, wall midpoints, grid, perpendicular and square-on from the anchor */
function anchorPt(){const r=S.room;if(S.tool==='draw'&&!r.closed&&r.pts.length)return r.pts[r.pts.length-1];if(LIN(S.tool)&&S.pend)return S.pend;if(S.tool==='measure'&&S.meas&&!S.meas.b)return S.meas.a;return null}
function snapAt(q,ex){const r=S.room,T=S.T||{s:60},th=16/T.s;if(!S.snapOn)return{x:r2(q.x),y:r2(q.y),k:'free'};
 const ex2=ex||new Set();let best=null,bd=th;const tryP=(p,k)=>{const d=dist(p,q);if(d<bd){bd=d;best={x:p.x,y:p.y,k}}};
 if(S.lay.arch)r.pts.forEach((p,i)=>{if(!ex2.has('pt'+i))tryP(p,'end')});
 if(S.lay.str)r.els.forEach(e=>{if(!ex2.has(e.id))elPts(e).forEach(p=>tryP(p,'end'))});
 (r.ties||[]).forEach(t=>tryP(t,'end'));(r.dims||[]).forEach(d=>{tryP(d.a,'end');tryP(d.b,'end')});
 if(S.lay.arch)walls(r).forEach(([a,b],i)=>{if(ex2.has('pt'+a)||ex2.has('pt'+b))return;tryP({x:(r.pts[a].x+r.pts[b].x)/2,y:(r.pts[a].y+r.pts[b].y)/2},'mid')});
 if(S.lay.grid)r.grid.x.forEach(x=>r.grid.y.forEach(y=>tryP({x,y},'grid')));
 if(best)return{x:r2(best.x),y:r2(best.y),k:best.k};
 const A=anchorPt();
 if(A){/* perpendicular foot on a wall, then square-on (0/90/180/270 or square to the previous wall) */
  for(const[a,b]of walls(r)){const P=r.pts[a],Q=r.pts[b],L=dist(P,Q);if(!L)continue;const u={x:(Q.x-P.x)/L,y:(Q.y-P.y)/L},t=(A.x-P.x)*u.x+(A.y-P.y)*u.y;if(t<0||t>L)continue;const F={x:P.x+u.x*t,y:P.y+u.y*t};if(dist(F,A)>.05)tryP(F,'perp')}
  if(best)return{x:r2(best.x),y:r2(best.y),k:'perp'};
  const d=dist(A,q),a=Math.atan2(q.y-A.y,q.x-A.x);const prev=S.tool==='draw'&&r.pts.length>=2?ang(r.pts[r.pts.length-2],A):0;
  for(const base of[prev,0])for(let k=0;k<4;k++){const t=base+k*Math.PI/2;let df=Math.abs(((a-t)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);if(df<4*Math.PI/180){const L=Math.round(d*(T.s>150?1000:100))/(T.s>150?1000:100);return{x:r2(A.x+L*Math.cos(t)),y:r2(A.y+L*Math.sin(t)),k:'ortho',t}}}
  const L=Math.round(d*100)/100;return{x:r2(A.x+L*Math.cos(a)),y:r2(A.y+L*Math.sin(a)),k:'free'}}
 if(S.lay.grid){let x=q.x,y=q.y,k='free';for(const gx of r.grid.x)if(Math.abs(gx-q.x)<th){x=gx;k='grid'}for(const gy of r.grid.y)if(Math.abs(gy-q.y)<th){y=gy;k='grid'}if(k==='grid')return{x:r2(x),y:r2(y),k}}
 const st=T.s>150?.01:.05;return{x:r2(Math.round(q.x/st)*st),y:r2(Math.round(q.y/st)*st),k:'free'}}

/* overlay drawn on top of the plan: rubber band, snap glyph, measurement, selection */
function uiSVG(X,Y,T,C){let g='';const r=S.room,A=anchorPt(),c=S.cur,lab=(x,y,t)=>`<text x="${x}" y="${y}" style="fill:${C.hv};stroke:${C.paper};stroke-width:4;paint-order:stroke;font:700 15px Barlow Condensed,sans-serif">${t}</text>`;
 if(A&&c){const L=dist(A,c);g+=`<line x1="${X(A.x)}" y1="${Y(A.y)}" x2="${X(c.x)}" y2="${Y(c.y)}" style="stroke:${C.hv};stroke-width:3;stroke-dasharray:8 6"/>`;if(L>0)g+=lab(X(c.x)+12,Y(c.y)-12,f2(L)+' m'+(c.k==='ortho'?' ⊾':''))}
 if(c){const x=X(c.x),y=Y(c.y);g+=c.k==='end'?`<rect x="${x-8}" y="${y-8}" width="16" height="16" style="fill:none;stroke:${C.hv};stroke-width:2.5"/>`:c.k==='mid'?`<path d="M${x},${y-9}L${x+9},${y+7}L${x-9},${y+7}Z" style="fill:none;stroke:${C.hv};stroke-width:2.5"/>`:c.k==='grid'?`<path d="M${x-8},${y-8}L${x+8},${y+8}M${x+8},${y-8}L${x-8},${y+8}" style="stroke:${C.hv};stroke-width:2.5"/>`:c.k==='perp'?`<path d="M${x-9},${y+8}H${x+9}M${x},${y+8}V${y-9}" style="stroke:${C.hv};stroke-width:2.5;fill:none"/>`:`<circle cx="${x}" cy="${y}" r="5" style="fill:${C.hv}"/>`;
  if(c.k!=='free'&&c.k!=='ortho')g+=`<text x="${x+12}" y="${y+18}" style="fill:${C.hv};font:600 11px Barlow,sans-serif">${{end:'end',mid:'midpoint',grid:'grid',perp:'perpendicular'}[c.k]}</text>`}
 if(S.meas&&S.tool==='measure'){const a=S.meas.a,b=S.meas.b||c;if(a&&b){const L=dist(a,b);g+=`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" style="stroke:${C.hv};stroke-width:2.5"/><circle cx="${X(a.x)}" cy="${Y(a.y)}" r="5" style="fill:${C.hv}"/><circle cx="${X(b.x)}" cy="${Y(b.y)}" r="5" style="fill:${C.hv}"/>`+lab((X(a.x)+X(b.x))/2+10,(Y(a.y)+Y(b.y))/2-10,f2(L)+' m')}}
 for(const s of S.sel){if(s.k==='el'){const e=r.els.find(x=>x.id===s.id);if(!e)continue;const P=elPts(e),pad=Math.max(14,(Math.max(e.b,e.h||0)/200)*T.s+8);
   if(LIN(e.t))g+=`<line x1="${X(P[0].x)}" y1="${Y(P[0].y)}" x2="${X(P[1].x)}" y2="${Y(P[1].y)}" style="stroke:${C.hv};stroke-width:${Math.max(10,e.b/100*T.s+8)};stroke-opacity:.3;stroke-linecap:round"/>`;else g+=`<rect x="${X(e.x)-pad}" y="${Y(e.y)-pad}" width="${pad*2}" height="${pad*2}" rx="6" style="fill:none;stroke:${C.hv};stroke-width:2.5;stroke-dasharray:6 4"/>`}
  else if(s.k==='pin'){const p=r.pins.find(x=>x.id===s.id);if(p)g+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="18" style="fill:none;stroke:${C.hv};stroke-width:3"/>`}
  else if(s.k==='txt'){const t=(r.txt||[]).find(x=>x.id===s.id);if(t)g+=`<circle cx="${X(t.x)}" cy="${Y(t.y)}" r="8" style="fill:${C.hv}"/>`}
  else if(s.k==='pt'){const p=r.pts[s.i];if(p)g+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="14" style="fill:none;stroke:${C.hv};stroke-width:3"/>`}
  else if(s.k==='wall'){const w=walls(r)[s.i];if(w){const a=r.pts[w[0]],b=r.pts[w[1]];g+=`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" style="stroke:${C.hv};stroke-width:10;stroke-opacity:.45;stroke-linecap:round"/>`}}
  else if(s.k==='open'){const o=r.open[s.i],w=o&&walls(r)[o.w];if(w){const a=r.pts[w[0]],b=r.pts[w[1]],L=dist(a,b),u={x:(b.x-a.x)/L,y:(b.y-a.y)/L};g+=`<line x1="${X(a.x+u.x*o.o)}" y1="${Y(a.y+u.y*o.o)}" x2="${X(a.x+u.x*(o.o+o.len))}" y2="${Y(a.y+u.y*(o.o+o.len))}" style="stroke:${C.hv};stroke-width:12;stroke-opacity:.5"/>`+lab(X(a.x+u.x*(o.o+o.len/2))+10,Y(a.y+u.y*(o.o+o.len/2))-14,f2(o.len)+' m')}}
  else if(s.k==='dim'){const d=(r.dims||[]).find(x=>x.id===s.id);if(d)g+=`<line x1="${X(d.a.x)}" y1="${Y(d.a.y)}" x2="${X(d.b.x)}" y2="${Y(d.b.y)}" style="stroke:${C.hv};stroke-width:8;stroke-opacity:.35"/>`}}
 return g}

function vRoom(){const r=S.room;
 return `<header class=bar><button class=ib data-act=back aria-label="Back to rooms">‹</button><div class=grow><input class=ti data-rm=name value="${esc(r.name)}" aria-label="Room name"><div class=sub>${esc(S.sv.name)} · ${esc(r.level)}</div></div><button class=ib data-act=v3d>3D</button><button class=ib data-act=report>Report</button></header>
 <div class="work${S.full?' full':''}"><div class=fig id=planBox><svg id=plan></svg><div class=loupe id=loupe hidden><svg id=loupeS></svg></div>
 <div class=tbar role=toolbar aria-label="Drawing tools">${TOOLS.map(([k,l,d])=>`<button class=tb data-act=tool data-t=${k} aria-pressed="${S.tool===k}" title="${l}">${ico(d)}<span>${l}</span></button>`).join('')}</div>
 <div class=vbar><button class=tb data-act=undo2 title=Undo aria-label=Undo>${ico('M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3')}</button><button class=tb data-act=redo2 title=Redo aria-label=Redo>${ico('M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3')}</button><button class=tb data-act=fit title="Zoom to fit" aria-label="Zoom to fit">${ico('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</button><button class=tb data-act=layers title=Layers aria-label=Layers>${ico('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5')}</button><button class=tb data-act=snap aria-pressed="${S.snapOn}" title=Snap aria-label="Snap on or off">${ico('M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4')}</button><button class=tb data-act=full aria-pressed="${S.full}" title="Full screen" aria-label="Full screen">${ico(S.full?'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5':'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</button></div>
 <div class=stats id=stats></div><div class=cbar id=cbar></div><div class=hint id=hint></div></div><section class=panel id=panel></section></div>`}
function drawPlan(){const box=$('#planBox');if(!box)return;const r=S.room;const W=box.clientWidth,H=box.clientHeight;
 const L=+(($('#wl')||{}).value||0);const ghost=S.tab==='walls'&&!r.closed&&L>0&&S.tool!=='draw'?nextPt(r,L):null;
 const gp=r.grid.x.length&&r.grid.y.length?26:0;const res=planSVG(r,W,H,{live:true,ghost,T:S.freeze||S.cam,pad:62+gp,top:(W<520?120:100)+gp,lay:S.lay,ui:uiSVG});S.T=res.T;const svg=$('#plan');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=res.svg.replace(/^<svg[^>]*>|<\/svg>$/g,'');
 const s=stats(r);$('#stats').innerHTML=(r.closed?`<span>${s.a.toFixed(2)} m²</span><span>P ${s.pr.toFixed(2)} m</span><span>H ${f2(r.h||0)} m</span>`:r.pts.length>1?`<span>${r.pts.length-1} walls · ${s.pr.toFixed(2)} m</span>`:'')+(S.cam?`<span>1:${Math.max(1,Math.round(3779/S.T.s/10)*10)}</span>`:'');
 $('#hint').textContent=hintTxt();drawCbar()}
function hintTxt(){const r=S.room,t=S.tool;if(S.tab==='room'&&S.tie)return'Tap where the marker sits in this room';
 return t==='sel'?(S.sel.length?'Drag to move. Pinch to zoom, drag empty space to pan.':'Tap anything to select it. Drag empty space to pan, pinch to zoom, double-tap to fit.')
 :t==='draw'?(r.closed?'Room is closed. Reopen it to add walls, or select a wall to split it.':r.pts.length?'Tap or drag to the next corner, or type a length below. Tap the first corner to close.':'Tap the first corner. Drag your finger to aim; the magnifier shows the snap.')
 :t==='door'||t==='window'?'Tap on a wall to add a '+t+'.':t==='pin'?'Tap where the defect, note or photo belongs.':t==='text'?'Tap where the label goes.':t==='measure'?(S.meas&&!S.meas.b?'Tap the second point.':'Tap two points to measure between them.')
 :LIN(t)?(S.pend?'Tap the end, or type the length and angle below.':'Tap the start of the '+ST[t].n.toLowerCase()+' centre line.'):'Tap to place '+nextLab(r,t)+' '+secTxt({t,...S.sec[t]})+'.'}

/* bottom bar: selection actions, keypad while drawing, measurement readout */
function drawCbar(){const b=$('#cbar');if(!b)return;const r=S.room,t=S.tool;let h='';const btn=(a,l,x)=>`<button class="cb${x?' '+x:''}" data-act=${a}>${l}</button>`;
 if(t==='sel'&&S.sel.length){const k=S.sel[0].k,many=S.sel.length>1,objs=S.sel.every(s=>['el','pin','txt','dim'].includes(s.k));
  h=`<span class=cnt>${many?S.sel.length+' selected':selName(S.sel[0])}</span>`;
  if(!many&&k!=='dim')h+=btn('sEdit','Edit');
  if(objs){h+=btn('sRot','Rotate 90°')+btn('sCopy','Copy')+btn('sMirror','Mirror')+btn('sArray','Array')}
  if(!many&&k==='wall')h+=btn('sSplit','Add corner')+btn('sDoor','+ Door')+btn('sWin','+ Window');
  h+=btn('sMulti',S.multi?'Multi ✓':'Multi')+(S.room.els.length?btn('sAll','All'):'')+btn('sDel','Delete','warn')+btn('sNone','✕')}
 else if(t==='draw'&&!r.closed){h=`<input class=kp id=kpL type=number inputmode=decimal step=0.001 placeholder="Length m" aria-label="Length in metres">${r.pts.length>=2?`<select class=kp id=kpT aria-label="Turn">${[['R','Turn right 90°'],['L','Turn left 90°'],['S','Straight on'],['A','Angle…']].map(([k,l])=>`<option value=${k}${S.turn===k?' selected':''}>${l}</option>`).join('')}</select>`:''}${S.turn==='A'&&r.pts.length>=2?`<input class=kp id=kpA type=number inputmode=decimal step=any placeholder="Turn °" value="${esc(S.ang)}" aria-label="Turn in degrees, right is positive">`:''}`+btn('kpAdd','Add','go')+(r.pts.length?btn('undo','Undo'):'')+(r.pts.length>=3?btn('closeRoom','Close'):'')}
 else if(LIN(t)&&S.pend){h=`<input class=kp id=kpL type=number inputmode=decimal step=0.001 placeholder="Length m"><input class=kp id=kpA type=number inputmode=decimal step=any placeholder="Angle °" title="0 = along grid 1→, 90 = down the page">`+btn('kpAdd','Set end','go')+btn('stCancel','Cancel')}
 else if(t==='measure'&&S.meas&&S.meas.b){const a=S.meas.a,c=S.meas.b,L=dist(a,c);h=`<span class=cnt>${f2(L)} m · Δx ${f2(c.x-a.x)} · Δy ${f2(c.y-a.y)} · ${(((Math.atan2(c.y-a.y,c.x-a.x)*180/Math.PI)+360)%360).toFixed(1)}°</span>`+btn('mKeep','Keep as dimension','go')+btn('mClear','Clear')}
 else if(['door','window'].includes(t)){h=`<span class=cnt>${TNAME[t]} width</span><input class=kp id=kpW type=number inputmode=decimal step=0.01 value="${S.opw[t]}" aria-label="Width in metres">`}
 b.innerHTML=h;b.hidden=!h;
 const kl=$('#kpL');if(kl){kl.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ACT.kpAdd()}});kl.addEventListener('input',()=>{const L=+kl.value;if(t==='draw'&&L>0){const p=kpPoint(L);if(p){S.cur={...p,k:'free'};drawPlanOnly()}}})}
 const kt=$('#kpT');if(kt)kt.addEventListener('change',()=>{S.turn=kt.value;const v=$('#kpL').value;drawCbar();$('#kpL').value=v});const ka=$('#kpA');if(ka&&t==='draw')ka.addEventListener('input',()=>{S.ang=+ka.value||0});
 const kw=$('#kpW');if(kw)kw.addEventListener('input',()=>{if(+kw.value>0)S.opw[t]=+kw.value})}
function drawPlanOnly(){const keep=$('#cbar')&&document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#cbar');if(keep){const box=$('#planBox'),r=S.room;const gp=r.grid.x.length&&r.grid.y.length?26:0;const res=planSVG(r,box.clientWidth,box.clientHeight,{live:true,T:S.freeze||S.cam||S.T,pad:40+gp,lay:S.lay,ui:uiSVG});$('#plan').innerHTML=res.svg.replace(/^<svg[^>]*>|<\/svg>$/g,'');return}drawPlan()}
const selName=s=>{const r=S.room;if(s.k==='el'){const e=r.els.find(x=>x.id===s.id);return e?e.lab+' '+secTxt(e):''}if(s.k==='pin')return'Pin '+(r.pins.findIndex(x=>x.id===s.id)+1);if(s.k==='pt')return'Corner '+(s.i+1);if(s.k==='wall')return'Wall '+(s.i+1)+' · '+f2(dist(r.pts[walls(r)[s.i][0]],r.pts[walls(r)[s.i][1]]))+' m';if(s.k==='open')return r.open[s.i]?(r.open[s.i].k==='door'?'Door':'Window')+' '+f2(r.open[s.i].len)+' m':'';if(s.k==='txt')return'Text';if(s.k==='dim')return'Dimension';return''};
/* direction for a typed length: towards the cursor if aiming, else by the turn setting */
function kpPoint(L){const r=S.room;if(!r.pts.length)return{x:L,y:0};const A=r.pts[r.pts.length-1];if(S.cur&&S.curAim&&dist(S.cur,A)>.01){const a=ang(A,S.cur);return{x:r2(A.x+L*Math.cos(a)),y:r2(A.y+L*Math.sin(a))}}const n=nextPt(r,L);return{x:r2(n.b.x),y:r2(n.b.y)}}
const lockCam=()=>{if(!S.cam&&S.T)S.cam={...S.T}};

/* tool actions at a plan point */
function toolAct(q){const r=S.room,t=S.tool;lockCam();
 if(S.tab==='room'&&S.tie){r.ties.push({id:'t'+uid(),m:null,x:q.x,y:q.y});S.tie=false;save();drawPlan();drawPanel();toast('Tie added. Now pick which marker it is.');return}
 if(t==='draw'){if(r.closed){toast('This room is closed. Tap Reopen in the Walls tab to add walls.');return}
  if(r.pts.length>=3&&dist(q,r.pts[0])<Math.max(.05,14/S.T.s)){closeRoom(r);S.cur=null;save();drawPlan();drawPanel();toast('Room closed');return}
  if(r.pts.length&&dist(q,r.pts[r.pts.length-1])<.01)return;r.pts.push({x:q.x,y:q.y});r.mis=null;save();S.cur=null;drawPlan();drawPanel();return}
 if(t==='door'||t==='window'){let best=null;walls(r).forEach(([a,b],i)=>{const P=r.pts[a],Q=r.pts[b],L=dist(P,Q);if(!L)return;const u={x:(Q.x-P.x)/L,y:(Q.y-P.y)/L},s=(q.x-P.x)*u.x+(q.y-P.y)*u.y;if(s<0||s>L)return;const d=Math.abs((q.x-P.x)*u.y-(q.y-P.y)*u.x);if(d<Math.max(.3,24/S.T.s)&&(!best||d<best.d))best={i,s,L,d}});
  if(!best){toast('Tap on a wall');return}const len=Math.min(S.opw[t],best.L),o=r2(Math.max(0,Math.min(best.L-len,best.s-len/2)));r.open.push({w:best.i,o,len,k:t});save();S.tool='sel';S.sel=[{k:'open',i:r.open.length-1}];drawPlan();drawPanel();syncTools();toast(TNAME[t]+' added. Drag it along the wall, or Edit for exact position.');return}
 if(t==='pin'){pinSheet({id:'p'+uid(),x:q.x,y:q.y,k:'defect',r:2,el:'Walls',t:'',n:'',ph:[]},true);return}
 if(t==='text'){textSheet({id:'x'+uid(),x:q.x,y:q.y,t:'',s:14},true);return}
 if(t==='measure'){if(!S.meas||S.meas.b)S.meas={a:q,b:null};else S.meas.b=q;S.cur=null;drawPlan();return}
 if(ST[t]){S.st=t;placeAt(q);S.cur=null;drawCbar()}}
function textSheet(x,isNew){const r=S.room;sheet(`<div class=stack><h2>${isNew?'Add text':'Edit text'}</h2><label class=f>Text<input id=txT value="${esc(x.t)}" placeholder="e.g. Crack 2 mm, see photo"></label>
 <div class=chips>${[[11,'Small'],[14,'Medium'],[20,'Large']].map(([v,l])=>`<button class=chip data-sz=${v} aria-pressed="${x.s===v}">${l}</button>`).join('')}</div>
 <div class=row><button class="btn go" id=txOk>${isNew?'Add':'Save'}</button>${isNew?'':'<button class="btn warn" id=txDel>Delete</button>'}<button class="btn ghost" data-act=close>Cancel</button></div></div>`,p=>{
 const i=p.querySelector('#txT');setTimeout(()=>i.focus(),50);p.querySelectorAll('[data-sz]').forEach(b=>b.onclick=()=>{x.s=+b.dataset.sz;p.querySelectorAll('[data-sz]').forEach(c=>c.setAttribute('aria-pressed',c===b))});
 const ok=()=>{x.t=i.value.trim();if(!x.t){toast('Type the text');return}r.txt=r.txt||[];if(isNew)r.txt.push(x);else Object.assign(r.txt.find(y=>y.id===x.id)||{},x);save();closeSheet();drawPlan()};p.querySelector('#txOk').onclick=ok;i.addEventListener('keydown',e=>{if(e.key==='Enter')ok()});
 const d=p.querySelector('#txDel');if(d)d.onclick=()=>{r.txt=r.txt.filter(y=>y.id!==x.id);S.sel=[];save();closeSheet();drawPlan()}})}
function syncTools(){document.querySelectorAll('[data-act=tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===S.tool))}

/* selection helpers */
const selObjs=()=>{const r=S.room;return S.sel.map(s=>s.k==='el'?{s,o:r.els.find(x=>x.id===s.id)}:s.k==='pin'?{s,o:r.pins.find(x=>x.id===s.id)}:s.k==='txt'?{s,o:(r.txt||[]).find(x=>x.id===s.id)}:s.k==='dim'?{s,o:(r.dims||[]).find(x=>x.id===s.id)}:{s,o:null}).filter(x=>x.o)};
function selCenter(){const P=selObjs().flatMap(({s,o})=>s.k==='el'?elPts(o):s.k==='dim'?[o.a,o.b]:[o]);if(!P.length)return null;const xs=P.map(p=>p.x),ys=P.map(p=>p.y);return{x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2,w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}}
function xfObj(s,o,f,rotD){/* apply a point transform f to an object; rotD adds to column rotation */
 if(s.k==='el'){const a=f({x:o.x,y:o.y});o.x=r2(a.x);o.y=r2(a.y);if(LIN(o.t)){const b=f({x:o.x2,y:o.y2});o.x2=r2(b.x);o.y2=r2(b.y)}else if(rotD!=null)o.rot=(((+o.rot||0)+rotD)%360+360)%360}
 else if(s.k==='dim'){const a=f(o.a),b=f(o.b);o.a={x:r2(a.x),y:r2(a.y)};o.b={x:r2(b.x),y:r2(b.y)}}
 else{const a=f(o);o.x=r2(a.x);o.y=r2(a.y)}}
function dup(s,o){const r=S.room,c=JSON.parse(JSON.stringify(o));if(s.k==='el'){c.id='e'+uid();c.lab=nextLab(r,c.t);r.els.push(c);return{k:'el',id:c.id}}if(s.k==='pin'){c.id='p'+uid();c.ph=[];c.at=new Date().toISOString();r.pins.push(c);return{k:'pin',id:c.id}}if(s.k==='txt'){c.id='x'+uid();r.txt.push(c);return{k:'txt',id:c.id}}c.id='d'+uid();r.dims.push(c);return{k:'dim',id:c.id}}
function delSel(){const r=S.room;const ids=new Set(S.sel.map(s=>s.id));
 const pt=S.sel.find(s=>s.k==='pt'),wl=S.sel.find(s=>s.k==='wall'),op=S.sel.filter(s=>s.k==='open').map(s=>s.i);
 if(pt){const i=pt.i;if(r.closed&&r.pts.length<=3){toast('A closed room needs at least 3 corners');return}const n=walls(r).length;r.pts.splice(i,1);r.open=r.open.filter(o=>o.w!==i&&o.w!==(i-1+n)%n).map(o=>({...o,w:o.w>i?o.w-1:o.w}));if(r.pts.length<3)r.closed=false;r.mis=null}
 else if(wl){toast('Select a corner to delete it, or Clear walls in the Walls tab');return}
 if(op.length)r.open=r.open.filter((o,i)=>!op.includes(i));
 r.els=r.els.filter(e=>!ids.has(e.id));r.pins=r.pins.filter(p=>!ids.has(p.id));r.txt=(r.txt||[]).filter(x=>!ids.has(x.id));r.dims=(r.dims||[]).filter(x=>!ids.has(x.id));
 S.sel=[];save();drawPlan();drawPanel()}
Object.assign(ACT,{
 tool:b=>{S.tool=b.dataset.t;S.pend=null;S.cur=null;S.sel=[];if(S.tool!=='measure')S.meas=null;if(ST[S.tool]){S.st=S.tool;S.tab='structure'}else if(['draw','door','window'].includes(S.tool))S.tab='walls';else if(S.tool==='pin')S.tab='pins';syncTools();drawPanel();drawPlan()},
 undo2:()=>histGo(true),redo2:()=>histGo(false),
 fit:()=>{S.cam=null;drawPlan()},
 snap:b=>{S.snapOn=!S.snapOn;b.setAttribute('aria-pressed',S.snapOn);toast(S.snapOn?'Snap on':'Snap off: points go exactly where you tap')},
 full:()=>{S.full=!S.full;const w=$('.work');w.classList.toggle('full',S.full);$('[data-act=full]').setAttribute('aria-pressed',S.full);try{if(S.full&&document.documentElement.requestFullscreen&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});else if(!S.full&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})}catch(e){}setTimeout(drawPlan,60)},
 layers:()=>sheet(`<div class=stack><h2>Layers</h2>${LAYS.map(([k,l])=>`<label class=row style="gap:10px;min-height:44px"><input type=checkbox data-lay=${k} ${S.lay[k]?'checked':''} style="width:22px;height:22px"> ${l}</label>`).join('')}<div class=row><button class="btn go" data-act=close>Done</button></div></div>`,p=>p.querySelectorAll('[data-lay]').forEach(i=>i.onchange=()=>{S.lay[i.dataset.lay]=i.checked?1:0;try{localStorage.setItem(LAY_KEY,JSON.stringify(S.lay))}catch(e){}drawPlan()})),
 kpAdd:()=>{const r=S.room,L=+($('#kpL')||{}).value;if(!(L>0)){toast('Type a length in metres');return}lockCam();
  if(S.tool==='draw'){if(r.closed)return;if(!r.pts.length){r.pts.push({x:0,y:0})}const p=kpPoint(L);r.pts.push(p);r.mis=null;S.cur=null;S.curAim=false;save();drawPlan();drawPanel();const k=$('#kpL');if(k){k.value='';k.focus()}return}
  if(LIN(S.tool)&&S.pend){const a=(+($('#kpA')||{}).value||0)*Math.PI/180;placeAt({x:r2(S.pend.x+L*Math.cos(a)),y:r2(S.pend.y+L*Math.sin(a))});drawCbar()}},
 mKeep:()=>{const r=S.room;if(!S.meas||!S.meas.b)return;r.dims=r.dims||[];r.dims.push({id:'d'+uid(),a:S.meas.a,b:S.meas.b});S.meas=null;save();drawPlan();toast('Dimension added')},
 mClear:()=>{S.meas=null;drawPlan()},
 sNone:()=>{S.sel=[];drawPlan()},sMulti:()=>{S.multi=!S.multi;drawCbar()},sAll:()=>{S.sel=S.room.els.map(e=>({k:'el',id:e.id}));S.multi=true;drawPlan()},
 sDel:delSel,
 sEdit:()=>{const s=S.sel[0];if(!s)return;if(s.k==='el')elSheet(s.id);else if(s.k==='pin'){const p=S.room.pins.find(x=>x.id===s.id);if(p)pinSheet(p,false)}else if(s.k==='wall')wallSheet(s.i);else if(s.k==='open')wallSheet(S.room.open[s.i].w);else if(s.k==='pt'){const n=walls(S.room).length;if(n)wallSheet((s.i-1+n)%n)}else if(s.k==='txt'){const x=S.room.txt.find(y=>y.id===s.id);if(x)textSheet({...x},false)}},
 sRot:()=>{const c=selCenter();if(!c)return;const objs=selObjs();if(objs.length===1&&objs[0].s.k==='el'&&!LIN(objs[0].o.t)){objs[0].o.rot=(((+objs[0].o.rot||0)+90)%360);save();drawPlan();return}
  objs.forEach(({s,o})=>xfObj(s,o,p=>({x:c.x-(p.y-c.y),y:c.y+(p.x-c.x)}),90));save();drawPlan()},
 sCopy:()=>{const c=selCenter();if(!c)return;const g=S.room.grid,dx=g.x.length>1?r2(g.x[1]-g.x[0]):Math.max(.5,r2(c.w+.5));const objs=selObjs();S.sel=objs.map(({s,o})=>dup(s,o));selObjs().forEach(({s,o})=>xfObj(s,o,p=>({x:p.x+dx,y:p.y})));save();drawPlan();drawPanel();toast('Copied '+objs.length+', moved '+f2(dx)+' m to the right. Drag to place.')},
 sMirror:()=>{const c=selCenter();if(!c)return;sheet(`<div class=stack><h2>Mirror ${S.sel.length>1?S.sel.length+' items':'selection'}</h2><div class=row><button class="btn go" id=mLR>Left ↔ right</button><button class="btn go" id=mUD>Up ↕ down</button><label class=row style="gap:8px"><input type=checkbox id=mKeep style="width:22px;height:22px"> Keep originals</label></div></div>`,p=>{
  const go=ax=>{const keep=p.querySelector('#mKeep').checked;let objs=selObjs();if(keep){S.sel=objs.map(({s,o})=>dup(s,o));objs=selObjs()}objs.forEach(({s,o})=>{xfObj(s,o,q=>ax==='x'?{x:2*c.x-q.x,y:q.y}:{x:q.x,y:2*c.y-q.y});if(s.k==='el'&&!LIN(o.t))o.rot=((-(+o.rot||0))%360+360)%360});closeSheet();save();drawPlan()};
  p.querySelector('#mLR').onclick=()=>go('x');p.querySelector('#mUD').onclick=()=>go('y')})},
 sArray:()=>{const c=selCenter();if(!c)return;const g=S.room.grid,sx=g.x.length>1?r2(g.x[1]-g.x[0]):r2(Math.max(1,c.w+1)),sy=g.y.length>1?r2(g.y[1]-g.y[0]):r2(Math.max(1,c.h+1));
  sheet(`<div class=stack><h2>Array</h2><p class="small mut">Repeat the selection in rows and columns, for example a column every 5 m.</p><div class=grid2><label class=f>Count across<input type=number id=aNx value=3 min=1 step=1></label><label class=f>Spacing across m<input type=number id=aSx step=any value=${sx}></label><label class=f>Count down<input type=number id=aNy value=1 min=1 step=1></label><label class=f>Spacing down m<input type=number id=aSy step=any value=${sy}></label></div><div class=row><button class="btn go" id=aOk>Make array</button><button class="btn ghost" data-act=close>Cancel</button></div></div>`,p=>{
  p.querySelector('#aOk').onclick=()=>{const nx=Math.max(1,Math.min(50,Math.round(+p.querySelector('#aNx').value||1))),ny=Math.max(1,Math.min(50,Math.round(+p.querySelector('#aNy').value||1))),dx=+p.querySelector('#aSx').value||0,dy=+p.querySelector('#aSy').value||0;
   if(nx*ny>400){toast('That is more than 400 copies');return}const base=selObjs();const out=[...S.sel];for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){if(!i&&!j)continue;for(const{s,o}of base){const n=dup(s,o);out.push(n);const ob=(n.k==='el'?S.room.els:n.k==='pin'?S.room.pins:n.k==='txt'?S.room.txt:S.room.dims).find(x=>x.id===n.id);xfObj(n,ob,q=>({x:q.x+i*dx,y:q.y+j*dy}))}}
   S.sel=out;closeSheet();save();drawPlan();drawPanel();toast('Array made: '+(nx*ny-1)*base.length+' copies')}})},
 sSplit:()=>{const s=S.sel[0],r=S.room;const[a,b]=walls(r)[s.i];const m={x:r2((r.pts[a].x+r.pts[b].x)/2),y:r2((r.pts[a].y+r.pts[b].y)/2)};r.pts.splice(a+1,0,m);r.open=r.open.filter(o=>o.w!==s.i).map(o=>({...o,w:o.w>s.i?o.w+1:o.w}));S.sel=[{k:'pt',i:a+1}];save();drawPlan();drawPanel();toast('Corner added in the middle of the wall. Drag it into place.')},
 sDoor:()=>{const s=S.sel[0],r=S.room,[a,b]=walls(r)[s.i],L=dist(r.pts[a],r.pts[b]);const len=Math.min(S.opw.door,L);r.open.push({w:s.i,o:r2((L-len)/2),len,k:'door'});S.sel=[{k:'open',i:r.open.length-1}];save();drawPlan()},
 sWin:()=>{const s=S.sel[0],r=S.room,[a,b]=walls(r)[s.i],L=dist(r.pts[a],r.pts[b]);const len=Math.min(S.opw.window,L);r.open.push({w:s.i,o:r2((L-len)/2),len,k:'window'});S.sel=[{k:'open',i:r.open.length-1}];save();drawPlan()}
});

/* pointer handling on the plan: one finger aims, taps, drags or pans; two fingers zoom and pan */
const PTR=new Map();let G=null,lastTap=null,noTapUntil=0,raf=0;
const svgXY=e=>{const b=$('#plan').getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}};
const toPlan=(e,T)=>{const p=svgXY(e);return{x:(p.x-T.ox)/T.s,y:(p.y-T.oy)/T.s}};
const redraw=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;drawPlan()})};
function hitInfo(t){if(!t||!t.closest)return null;const g=t.closest('[data-e],[data-p],[data-c],[data-x],[data-d],[data-o],[data-w]');if(!g)return null;const d=g.dataset;
 return d.e!==undefined?{k:'el',id:d.e}:d.p!==undefined?{k:'pin',id:d.p}:d.c!==undefined?{k:'pt',i:+d.c}:d.x!==undefined?{k:'txt',id:d.x}:d.d!==undefined?{k:'dim',id:d.d}:d.o!==undefined?{k:'open',i:+d.o}:{k:'wall',i:+d.w}}
const sameSel=(a,b)=>a.k===b.k&&(a.id!==undefined?a.id===b.id:a.i===b.i);
function loupe(e,show){const L=$('#loupe');if(!L)return;if(!show||e.pointerType==='mouse'){L.hidden=true;return}const p=svgXY(e),box=$('#planBox').getBoundingClientRect();L.hidden=false;
 const ls=$('#loupeS');ls.setAttribute('viewBox',`${p.x-35} ${p.y-35} 70 70`);ls.innerHTML='<use href="#pc"/><path d="M'+(p.x-6)+','+p.y+'h12M'+p.x+','+(p.y-6)+'v12" style="stroke:#ff5a1f;stroke-width:.8"/>';
 let lx=p.x-60,ly=p.y-170;if(ly<4)ly=p.y+50;lx=Math.max(4,Math.min(box.width-124,lx));L.style.transform=`translate(${lx}px,${ly}px)`}
function moveSel(g,e){const r=S.room,q=toPlan(e,g.T);
 if(!g.orig){if(!S.sel.some(s=>sameSel(s,g.hit)))S.sel=[g.hit];g.orig=JSON.parse(hSnap(r));
  const h=g.hit;g.ref=h.k==='el'?(()=>{const e=r.els.find(x=>x.id===h.id);return{x:e.x,y:e.y}})():h.k==='pin'?{...r.pins.find(x=>x.id===h.id)}:h.k==='pt'?{...r.pts[h.i]}:h.k==='txt'?{...r.txt.find(x=>x.id===h.id)}:h.k==='dim'?{...r.dims.find(x=>x.id===h.id).a}:g.q0;
  g.ex=new Set(S.sel.flatMap(s=>s.k==='pt'?['pt'+s.i]:s.k==='wall'?walls(r)[s.i].map(i=>'pt'+i):[s.id]))}
 const raw={x:g.ref.x+q.x-g.q0.x,y:g.ref.y+q.y-g.q0.y},sn=g.hit.k==='open'||g.hit.k==='wall'?{...raw,k:'free'}:snapAt(raw,g.ex);S.cur=sn.k!=='free'?sn:null;const dx=sn.x-g.ref.x,dy=sn.y-g.ref.y,O=g.orig;
 for(const s of S.sel){
  if(s.k==='el'){const e=r.els.find(x=>x.id===s.id),o=O.els.find(x=>x.id===s.id);if(!e||!o)continue;e.x=r2(o.x+dx);e.y=r2(o.y+dy);if(LIN(e.t)){e.x2=r2(o.x2+dx);e.y2=r2(o.y2+dy)}}
  else if(s.k==='pin'||s.k==='txt'){const arr=s.k==='pin'?r.pins:r.txt,oa=s.k==='pin'?O.pins:O.txt,p=arr.find(x=>x.id===s.id),o=oa.find(x=>x.id===s.id);if(p&&o){p.x=r2(o.x+dx);p.y=r2(o.y+dy)}}
  else if(s.k==='dim'){const d=r.dims.find(x=>x.id===s.id),o=O.dims.find(x=>x.id===s.id);if(d&&o){d.a={x:r2(o.a.x+dx),y:r2(o.a.y+dy)};d.b={x:r2(o.b.x+dx),y:r2(o.b.y+dy)}}}
  else if(s.k==='pt'){r.pts[s.i]={x:r2(O.pts[s.i].x+dx),y:r2(O.pts[s.i].y+dy)};r.mis=null}
  else if(s.k==='wall'){const[a,b]=walls(r)[s.i],A=O.pts[a],B=O.pts[b],L=dist(A,B)||1,n={x:-(B.y-A.y)/L,y:(B.x-A.x)/L},m=(q.x-g.q0.x)*n.x+(q.y-g.q0.y)*n.y;r.pts[a]={x:r2(A.x+n.x*m),y:r2(A.y+n.y*m)};r.pts[b]={x:r2(B.x+n.x*m),y:r2(B.y+n.y*m)};r.mis=null}
  else if(s.k==='open'){const o=r.open[s.i],oo=O.open[s.i];if(!o)continue;const[a,b]=walls(r)[o.w],A=r.pts[a],B=r.pts[b],L=dist(A,B)||1,u={x:(B.x-A.x)/L,y:(B.y-A.y)/L},m=(q.x-g.q0.x)*u.x+(q.y-g.q0.y)*u.y;o.o=r2(Math.max(0,Math.min(L-o.len,oo.o+m)))}}}
document.addEventListener('pointerdown',e=>{const svg=e.target.closest&&e.target.closest('#plan');if(!svg||!S.T)return;e.preventDefault();try{svg.setPointerCapture(e.pointerId)}catch(_){}
 PTR.set(e.pointerId,svgXY(e));
 if(PTR.size===2){const[a,b]=[...PTR.values()];if(G&&G.orig){Object.assign(S.room,G.orig)}G={pinch:true,T0:{...S.T},d0:Math.hypot(a.x-b.x,a.y-b.y)||1,c0:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};S.cur=null;loupe(e,false);return}
 if(PTR.size>2)return;
 const hit=hitInfo(e.target),q=toPlan(e,S.T);
 const mode=S.tab==='room'&&S.tie?'aim':S.tool==='sel'?(hit?'move':'pan'):'aim';
 G={id:e.pointerId,x0:e.clientX,y0:e.clientY,q0:q,T:{...S.T},hit,mode,moved:false,type:e.pointerType};
 if(mode==='aim'){S.cur=snapAt(q);S.curAim=true;loupe(e,true);redraw()}});
document.addEventListener('pointermove',e=>{if(!S.T||S.view!=='room')return;
 if(PTR.has(e.pointerId))PTR.set(e.pointerId,svgXY(e));
 if(G&&G.pinch&&PTR.size===2){const[a,b]=[...PTR.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,c={x:(a.x+b.x)/2,y:(a.y+b.y)/2},T0=G.T0;let k=d/G.d0;const s=Math.max(4,Math.min(3000,T0.s*k));k=s/T0.s;
  S.cam={s,ox:c.x-(G.c0.x-T0.ox)*k,oy:c.y-(G.c0.y-T0.oy)*k};redraw();return}
 if(!G){if(e.pointerType==='mouse'&&S.tool!=='sel'&&e.target.closest&&e.target.closest('#plan')){S.cur=snapAt(toPlan(e,S.T));S.curAim=true;redraw()}return}
 if(G.pinch||e.pointerId!==G.id)return;
 if(!G.moved&&Math.hypot(e.clientX-G.x0,e.clientY-G.y0)<(G.type==='mouse'?3:7)){if(G.mode==='aim')loupe(e,true);return}G.moved=true;
 if(G.mode==='pan'){S.cam={s:G.T.s,ox:G.T.ox+e.clientX-G.x0,oy:G.T.oy+e.clientY-G.y0};redraw();return}
 if(G.mode==='move'){S.freeze=G.T;moveSel(G,e);loupe(e,G.type!=='mouse');redraw();return}
 if(G.mode==='aim'){S.cur=snapAt(toPlan(e,G.T));loupe(e,true);redraw()}});
function endPtr(e,cancel){if(!PTR.has(e.pointerId))return;PTR.delete(e.pointerId);
 if(G&&G.pinch){if(!PTR.size){G=null;noTapUntil=Date.now()+250}return}
 if(!G||e.pointerId!==G.id)return;const g=G;G=null;loupe(e,false);S.freeze=null;
 if(cancel||Date.now()<noTapUntil){if(g.orig){Object.assign(S.room,g.orig)}S.cur=null;redraw();return}
 if(g.mode==='move'&&g.moved){S.cur=null;save();drawPlan();drawPanel();return}
 if(g.mode==='pan'&&g.moved)return;
 if(g.mode==='aim'){const q=S.cur||snapAt(toPlan(e,g.T));S.cur=null;toolAct({x:q.x,y:q.y});return}
 /* a tap in select mode */
 const now=Date.now();if(!g.hit){if(lastTap&&now-lastTap.t<320&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<30){S.cam=null;lastTap=null;drawPlan();return}lastTap={t:now,x:e.clientX,y:e.clientY};if(S.sel.length){S.sel=[];drawPlan()}return}
 lastTap=null;
 if(S.multi){const i=S.sel.findIndex(s=>sameSel(s,g.hit));if(i>=0)S.sel.splice(i,1);else if(['el','pin','txt','dim'].includes(g.hit.k))S.sel.push(g.hit);else S.sel=[g.hit]}
 else if(S.sel.length===1&&sameSel(S.sel[0],g.hit)){ACT.sEdit()}else S.sel=[g.hit];
 drawPlan()}
document.addEventListener('pointerup',e=>endPtr(e,false));document.addEventListener('pointercancel',e=>endPtr(e,true));
document.addEventListener('wheel',e=>{const svg=e.target.closest&&e.target.closest('#plan');if(!svg||!S.T)return;e.preventDefault();const p=svgXY(e),T0=S.T,s=Math.max(4,Math.min(3000,T0.s*Math.pow(1.0018,-e.deltaY))),k=s/T0.s;S.cam={s,ox:p.x-(p.x-T0.ox)*k,oy:p.y-(p.y-T0.oy)*k};redraw()},{passive:false});
document.addEventListener('keydown',e=>{if(S.view!=='room'||e.target.closest&&e.target.closest('input,textarea,select'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();histGo(!e.shiftKey);return}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();histGo(false);return}
 if((e.key==='Delete'||e.key==='Backspace')&&S.sel.length){e.preventDefault();delSel();return}if(e.key==='Escape'){S.sel=[];S.pend=null;S.meas=null;S.cur=null;drawPlan()}});
let drag=null;/* kept for the resize observer */

let fd=null;
document.addEventListener('pointerdown',e=>{const svg=e.target.closest&&e.target.closest('#fplan');if(!svg||!S.fT)return;const m=e.target.closest('[data-m]'),g=e.target.closest('[data-room]');if(!m&&!g)return;e.preventDefault();fd={m:m&&m.dataset.m,room:!m&&g?g.dataset.room:null,g,x:e.clientX,y:e.clientY,moved:false};svg.setPointerCapture(e.pointerId)});
document.addEventListener('pointermove',e=>{if(!fd)return;const dx=e.clientX-fd.x,dy=e.clientY-fd.y;if(!fd.moved&&Math.hypot(dx,dy)<6)return;fd.moved=true;if(fd.room){const r=S.sv.rooms.find(x=>x.id===fd.room);if(r&&!(r.anch>=1))fd.g.setAttribute('transform',`translate(${dx},${dy})`)}});
document.addEventListener('pointercancel',()=>{if(fd){fd=null;drawFloor()}});
document.addEventListener('pointerup',e=>{if(!fd)return;const d=fd;fd=null;if(!d.moved){if(d.m)markerSheet(d.m);else if(d.room){S.fsel=d.room;S.ftab='rooms';S.ffreeze=S.fT;drawFloor();S.ffreeze=null;drawFPanel()}return}
 if(!d.room)return;const r=S.sv.rooms.find(x=>x.id===d.room);if(!r)return;if(r.anch>=1){toast(r.anch>=2?'This room is fixed by its markers':'Anchored to one marker: set its rotation instead');return}
 const lay=floorLayout(S.sv,S.sv.rooms.filter(x=>(x.level||'Ground floor')===S.lvl&&(!S.zone||(x.zone||'')===S.zone)));const pos=(lay[r.id]||{pos:{x:0,y:0,rot:0}}).pos;
 r.pos={x:r2(pos.x+(e.clientX-d.x)/S.fT.s),y:r2(pos.y+(e.clientY-d.y)/S.fT.s),rot:pos.rot||0};S.fsel=r.id;save();S.ffreeze=S.fT;drawFloor();S.ffreeze=null;drawFPanel()});
const ro=new ResizeObserver(()=>{if(S.view==='room'&&!drag)drawPlan();if(S.view==='floor'&&!fd)drawFloor()});ro.observe(document.body);

/* ---------- device calibration (kept per phone) ---------- */
const CAL_KEY='roleve-calib';
const devName=()=>{const m=navigator.userAgent.match(/Android [\d.]+; ([^;)]+)/);return m?m[1].replace(/ Build.*$/,'').trim():/iPhone|iPad/.test(navigator.userAgent)?'iPhone or iPad':'This device'};
const getCal=()=>{try{const c=JSON.parse(localStorage.getItem(CAL_KEY)||'null');return c&&typeof c==='object'?c:{}}catch(e){return{}}};
const setCal=c=>{try{localStorage.setItem(CAL_KEY,JSON.stringify(c))}catch(e){}};
const CAL_DAYS=30;
const calAge=x=>x&&x.at?Math.floor((Date.now()-Date.parse(x.at))/864e5):null;
function calState(){const c=getCal(),pa=calAge(c.pivot),sa=calAge(c.scale);
 const piv=c.pivot?(pa>CAL_DAYS?'old':c.pivot.rms<=.005?'good':c.pivot.rms<=.01?'ok':'poor'):'none';
 const sc=c.scale?(sa>CAL_DAYS?'old':Math.abs(c.scale.pct)<=1&&(c.scale.sd||0)<=.01?'good':'ok'):'none';
 const ready=c.pivot&&c.scale&&pa<=CAL_DAYS&&sa<=CAL_DAYS&&piv!=='poor';
 return{c,piv,sc,ready,pa,sa}}
const OFF0={x:0,y:0,z:0};
const offset=()=>{const c=getCal();return c.pivot&&c.pivot.o?c.pivot.o:OFF0};
const scaleK=()=>{const c=getCal();return c.scale&&c.scale.apply&&c.scale.factor>0.9&&c.scale.factor<1.1?c.scale.factor:1};
const mm=v=>v==null||!isFinite(v)?'–':(v*1000).toFixed(v<.01?1:0)+' mm';

/* ---------- printed coded targets (ArUco MIP 36h12) and live tracking quality ---------- */
const TG_KEY='roleve-targets';
const tgCfg=()=>{try{return{size:140,...JSON.parse(localStorage.getItem(TG_KEY)||'{}')}}catch(e){return{size:140}}};
async function loadAruco(){if(window.AR&&AR.Detector)return true;try{await loadJS('vendor/cv.js');await loadJS('vendor/aruco.js');return true}catch(e){return false}}
/* camera frame to a small RGBA image: draw the camera texture into a small framebuffer and read it back */
function camGrabber(gl){const vs='attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0,1);}',fs='precision mediump float;varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}';
 const sh=(k,src)=>{const s=gl.createShader(k);gl.shaderSource(s,src);gl.compileShader(s);return s};const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const fb=gl.createFramebuffer(),tx=gl.createTexture();let W=0,H=0,px=null;
 return(tex,w,h)=>{const k=Math.min(1,960/Math.max(w,h));const nw=Math.round(w*k),nh=Math.round(h*k);
  if(nw!==W||nh!==H){W=nw;H=nh;gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0);px=new Uint8Array(W*H*4)}
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,W,H);gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,buf);const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(gl.getUniformLocation(pr,'t'),0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return{px,W,H}}}
/* rows come back bottom-up; flip as asked, and measure brightness and contrast on the way */
function toImage(g,flip){const{px,W,H}=g,out=new Uint8ClampedArray(W*H*4);let sum=0,sq=0,n=0;
 for(let y=0;y<H;y++){const sy=flip?H-1-y:y;out.set(px.subarray(sy*W*4,(sy+1)*W*4),y*W*4)}
 for(let i=0;i<out.length;i+=64){const l=.299*out[i]+.587*out[i+1]+.114*out[i+2];sum+=l;sq+=l*l;n++}
 const m=sum/n;return{img:{data:out,width:W,height:H},lum:m,con:Math.sqrt(Math.max(0,sq/n-m*m))}}
/* marker centre in the world from its 4 image corners: planar homography, then pose (camera intrinsics from the projection matrix) */
function tgPose(c,W,H,P,V,size){const n=c.map(q=>{const xn=q.x/W*2-1,yn=1-q.y/H*2;return{a:(xn+P[8])/P[0],b:(yn+P[9])/P[5]}});
 const h=size/2,M=[[-h,h],[h,h],[h,-h],[-h,-h]],A=[],b=[];
 for(let i=0;i<4;i++){const[x,y]=M[i],{a,b:bb}=n[i];A.push([x,y,1,0,0,0,-a*x,-a*y]);b.push(a);A.push([0,0,0,x,y,1,-bb*x,-bb*y]);b.push(bb)}
 const s=Geo.solve(A,b);if(!s)return null;const H3=[[s[0],s[1],s[2]],[s[3],s[4],s[5]],[s[6],s[7],1]];
 const n1=Math.hypot(H3[0][0],H3[1][0],H3[2][0]),n2=Math.hypot(H3[0][1],H3[1][1],H3[2][1]),lam=(n1+n2)/2;if(!lam)return null;
 let t=[H3[0][2]/lam,H3[1][2]/lam,H3[2][2]/lam];if(t[2]<0)t=t.map(v=>-v);
 const cam={x:t[0],y:t[1],z:-t[2]};const side=Math.min(...[0,1,2,3].map(i=>Math.hypot(c[i].x-c[(i+1)%4].x,c[i].y-c[(i+1)%4].y)));
 return{...Geo.xform(V,cam),range:t[2],px:side,skew:Math.abs(n1-n2)/lam}}
const TGW=40;
function tgFeed(id,p,now){const T=A.tg[id]=A.tg[id]||{s:[],first:now,seen:now,ep:0,used:false};if(now-T.seen>3000){T.s=[];T.ep++;T.used=false}T.seen=now;T.s.push(p);if(T.s.length>TGW)T.s.shift();
 const av=Geo.average(T.s);T.av=av;T.ok=T.s.length>=12&&av.sd<.006;return T}
function tgUse(id,T){if(!T.ok||T.used||!S.sv)return;const lv=S.room?S.room.level:null;const m=lv&&S.sv.ctrl.find(x=>x.level===lv&&+x.code===id);
 const c={x:T.av.x,y:T.av.y,z:T.av.z,sd:T.av.sd,n:T.av.n,t:performance.now()-A.t0,mode:'target'};
 if(A.kind==='walls'||A.kind==='st'){
  if(m){A.ctl.push({m:m.id,c});T.used=true;const r=liveReg();toast('Target '+id+' = marker '+m.lab+' captured (±'+mm(T.av.sd)+')'+(r?'. Fit '+mm(r.max):''));if(navigator.vibrate)navigator.vibrate([30,40,30])}
  else if(A.refT==null||A.refT===id){if(A.refT==null){A.refT=id;T.used=true;if(!A.ref0){A.ref0=c;toast('Target '+id+' set as the drift check point')}}else{const dx=c.x-A.ref0.x,dz=c.z-A.ref0.z,d=Math.hypot(dx,dz);A.checks.push({t:c.t,dx,dz,d,auto:1});T.used=true;toast('Target '+id+' re-seen: drift '+mm(d))}}}}
/* quality gate: tracking state, settling, speed, turn rate, jumps, light, texture and aim geometry */
function quality(){if(!A)return{s:0,lv:'bad',why:'Starting'};const now=performance.now(),Q=A.q||{},W=[],B=[];
 if(A.track!=='good')B.push(A.track==='init'?'Finding surfaces: move slowly':'Tracking lost: point at a textured area');
 else{if(now-(A.goodAt||0)<1200)B.push('Settling…');if(A.jumpAt&&now-A.jumpAt<2000)B.push('Tracking jumped');
  if(Q.v>.5)B.push('Moving too fast');else if(Q.v>.22)W.push('Slow down');if(Q.w>90)B.push('Turning too fast');else if(Q.w>40)W.push('Turn slower');
  if(Q.lum!=null){if(Q.lum<22)B.push('Too dark');else if(Q.lum<45)W.push('Low light')}
  if(Q.con!=null){if(Q.con<7)W.push('Blank surface: include an edge or texture')}
  if(A.mode==='aim'&&A.hitInfo){const h=A.hitInfo;if(h.d>5)B.push('Too far: get within 5 m');else if(h.d>3)W.push('Closer is better');if(h.g<15)B.push('Too shallow: aim more directly');else if(h.g<30)W.push('Shallow angle')}}
 const s=Math.max(0,100-B.length*60-W.length*15);return{s,lv:B.length?'bad':W.length?'warn':'ok',why:(B[0]||W[0]||'Good to capture'),block:B[0]||null}}
function qualityUI(){const q=quality(),el=$('#arQ');if(!el)return q;el.className='qbar '+q.lv;el.querySelector('i').style.width=q.s+'%';el.querySelector('span').textContent=q.why;$('[data-ar=add]').classList.toggle('blocked',!!q.block);return q}
function tgOverlay(dets,W,H,flip){const cv=$('#arTg');if(!cv)return;const w=innerWidth,h=innerHeight;if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h;const x=cv.getContext('2d');x.clearRect(0,0,w,h);
 for(const d of dets||[]){x.strokeStyle=d.ok?'#5ee28f':'#ffc04d';x.lineWidth=4;x.beginPath();d.corners.forEach((c,i)=>{const X=c.x/W*w,Y=c.y/H*h;i?x.lineTo(X,Y):x.moveTo(X,Y)});x.closePath();x.stroke();
  const c0=d.corners[0];x.fillStyle=x.strokeStyle;x.font='700 18px Barlow Condensed,sans-serif';x.fillText('T'+d.id+(d.lab?' → '+d.lab:'')+(d.ok?' ✓':''),c0.x/W*w,c0.y/H*h-8)}}

/* ---------- AR (WebXR, Android Chrome) ---------- */
let A=null;
async function checkAR(){try{if(!navigator.xr||!window.isSecureContext)return false;return await navigator.xr.isSessionSupported('immersive-ar')}catch(e){return false}}
/* the live target: the hit point on a surface, or the calibrated reference point of the phone itself */
const tgt=()=>{if(!A||A.track==='lost')return null;if(A.lockT&&performance.now()<A.lockT.until)return{...A.lockT.p};if(A.mode==='aim')return A.hit?{x:A.hit.x,y:A.hit.y,z:A.hit.z}:null;return A.mat?Geo.xform(A.mat,offset()):null};
function arMsg(t){$('#arMsg').textContent=t}
const AR_KIND={walls:'Room walls',st:'Structure',pivot:'Reference point calibration',scale:'Scale check'};
async function startAR(kind,opt){const ov=$('#ar');opt=opt||{};
 A={kind,opt,pts:[],els:[],pend:null,pins:[],ctl:[],checks:[],ref0:null,poses:[],sc:[],mode:kind==='pivot'?'touch':(opt.mode||(getCal().pivot?S.arMode||'aim':'aim')),hit:null,mat:null,last:null,floorY:null,h:null,cancel:false,n:0,track:'init',lost:0,jumps:0,burst:null,t0:performance.now(),tg:{},q:{v:0,w:0},refT:null,lockT:null};
 ov.hidden=false;ov.dataset.kind=kind;$('#arRead').textContent='Starting AR…';$('#arSess').textContent='';$('#arPick').hidden=true;
 const show=(k,v)=>{const b=$(`[data-ar=${k}]`);if(b)b.hidden=!v};
 show('mode',kind!=='pivot');show('ctl',kind==='walls'||kind==='st');show('align',(kind==='walls'||kind==='st')&&refCands().length>=2);show('chk',kind==='walls'||kind==='st');show('pin',kind==='walls'||kind==='st');show('floor',kind==='walls'||kind==='st');show('ceil',kind==='walls'||kind==='st');
 $('[data-ar=add]').textContent=kind==='st'?'+ '+ST[S.st].p:kind==='pivot'?'Capture':kind==='scale'?'+ Point':'+ Corner';
 arMsg(kind==='pivot'?'Hold the middle of the phone’s bottom edge on the tape cross. Keep still and tap Capture.':kind==='scale'?'Put the reference on baseline end A, keep still and tap + Point.':'Move the phone slowly so it can see the floor and walls.');
 try{const s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local'],optionalFeatures:['hit-test','dom-overlay','local-floor','camera-access'],domOverlay:{root:ov}});A.s=s;
  const cv=document.createElement('canvas');const gl=cv.getContext('webgl',{xrCompatible:true,alpha:true});
  await s.updateRenderState({baseLayer:new XRWebGLLayer(s,gl)});
  A.ref=await s.requestReferenceSpace('local-floor').catch(()=>s.requestReferenceSpace('local'));
  const vs=await s.requestReferenceSpace('viewer');if(s.requestHitTestSource)A.hs=await s.requestHitTestSource({space:vs}).catch(()=>null);
  if(!A.hs)A.mode='touch';updMode();
  try{if(window.XRWebGLBinding){A.bind=new XRWebGLBinding(s,gl);A.grab=camGrabber(gl)}}catch(e){A.bind=null}
  if(A.bind&&await loadAruco()&&A){try{A.det=new AR.Detector({dictionaryName:'ARUCO_MIP_36h12',maxHammingDistance:4})}catch(e){A.det=null}}
  if(!A)return;s.addEventListener('end',endAR);s.addEventListener('select',()=>arAct('add'));
  const frame=(t,f)=>{if(!A||!A.s)return;s.requestAnimationFrame(frame);const lay=s.renderState.baseLayer;gl.bindFramebuffer(gl.FRAMEBUFFER,lay.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   const p=f.getViewerPose(A.ref);
   if(!p||p.emulatedPosition){if(A.track==='good'){A.lost++;A.lostAt=performance.now()}A.track=A.track==='init'?'init':'lost';A.mat=null;A.hit=null}
   else{const m=p.transform.matrix,pos=p.transform.position,now=performance.now(),o=p.transform.orientation;
    if(A.last&&Math.hypot(pos.x-A.last.x,pos.y-A.last.y,pos.z-A.last.z)>.2){A.jumps++;A.jumpAt=now}
    if(A.track!=='good')A.goodAt=now;
    if(A.last&&A.lt){const dt=Math.max(.005,(now-A.lt)/1000),v=Math.hypot(pos.x-A.last.x,pos.y-A.last.y,pos.z-A.last.z)/dt;let w=0;if(o&&A.lo){const d=Math.min(1,Math.abs(o.x*A.lo.x+o.y*A.lo.y+o.z*A.lo.z+o.w*A.lo.w));w=2*Math.acos(d)*180/Math.PI/dt}A.q.v=A.q.v*.85+v*.15;A.q.w=A.q.w*.85+w*.15}
    A.last={x:pos.x,y:pos.y,z:pos.z};A.lt=now;A.lo=o?{x:o.x,y:o.y,z:o.z,w:o.w}:null;A.mat=Array.from(m);A.track='good';A.hit=null;A.hitInfo=null;
    if(A.hs){const r=f.getHitTestResults(A.hs);if(r.length){const hp=r[0].getPose(A.ref);if(hp){A.hit=hp.transform.position;const hm=hp.transform.matrix,dx=A.hit.x-pos.x,dy=A.hit.y-pos.y,dz=A.hit.z-pos.z,dd=Math.hypot(dx,dy,dz)||1;
     A.hitInfo={d:dd,g:hm?Math.asin(Math.min(1,Math.abs((dx*hm[4]+dy*hm[5]+dz*hm[6])/dd)))*180/Math.PI:90}}}}
    const v0=p.views&&p.views[0];if(A.det&&A.grab&&v0&&v0.camera&&A.n%5===0)try{const cam=v0.camera,tex=A.bind.getCameraImage(cam);if(tex){const g=A.grab(tex,cam.width,cam.height);let dets=[],im=null;
     for(const fl of A.flip==null?[true,false]:[A.flip]){im=toImage(g,fl);dets=A.det.detect(im.img);if(dets.length){A.flipN=(A.flipLast===fl?(A.flipN||0)+1:1);A.flipLast=fl;if(A.flipN>=3)A.flip=fl;break}}
     A.q.lum=im.lum;A.q.con=im.con;const sz=tgCfg().size/1000,shown=[];A.lockT=A.lockT&&now<A.lockT.until?A.lockT:null;
     for(const d of dets){const ps=tgPose(d.corners,g.W,g.H,v0.projectionMatrix,v0.transform.matrix,sz);if(!ps||ps.px<28||ps.range>4.5)continue;const T=tgFeed(d.id,ps,now);tgUse(d.id,T);
      const lv=S.room&&S.sv.ctrl.find(x=>x.level===S.room.level&&+x.code===d.id);shown.push({id:d.id,corners:d.corners,ok:T.ok,lab:lv&&lv.lab});
      const cx=d.corners.reduce((a,c)=>a+c.x,0)/4,cy=d.corners.reduce((a,c)=>a+c.y,0)/4;if(T.ok&&Math.hypot(cx-g.W/2,cy-g.H/2)<g.W*.14)A.lockT={id:d.id,p:{x:T.av.x,y:T.av.y,z:T.av.z},until:now+500}}
     tgOverlay(shown,g.W,g.H)}}catch(e){A.det=null}}
   if(A.burst){const b=A.burst,q=tgt();if(A.track!=='good'){b.fail='Tracking was lost while capturing. Hold still and try again.'}else if(q){b.s.push(q);if(A.mat)b.m.push(A.mat)}
    if(b.fail||performance.now()-b.t>=b.ms){A.burst=null;b.done(b)}}
   if((A.n++)%4===0)updAR()};
  s.requestAnimationFrame(frame)}
 catch(e){ov.hidden=true;A=null;toast('Could not start AR on this phone. Use laser or tape entry instead.')}}

/* capture by averaging ~0.6 s of readings while the phone is held still */
function capture(){return new Promise(res=>{if(!A)return res(null);if(A.burst)return res(null);const qq=quality();if(qq.block){toast('Not captured: '+qq.block);return res(null)}
 $('#arCross').classList.add('busy');
 A.burst={t:performance.now(),ms:600,s:[],m:[],done:b=>{$('#arCross').classList.remove('busy');
  if(b.fail){toast(b.fail);return res(null)}if(b.s.length<5){toast('Not enough readings. Hold still on the point and try again.');return res(null)}
  const av=Geo.average(b.s);const mat=b.m.length?b.m[0].map((_,i)=>Geo.mean(b.m.map(x=>x[i]))):null;
  if(av.sd>(A.mode==='aim'?.012:.008)){toast('The phone moved '+mm(av.sd)+' while capturing. Hold it still and capture again.');return res(null)}
  if(navigator.vibrate)navigator.vibrate(30);
  res({x:av.x,y:av.y,z:av.z,sd:av.sd,n:av.n,t:performance.now()-A.t0,mat,mode:A.mode,jump:A.jumps})}}})}

const hz=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function trackPill(){const el=$('#arTrack');if(!el||!A)return;const t=A.track==='good'?(A.jumpAt&&performance.now()-A.jumpAt<4000?['warn','Tracking jumped']:A.lostAt&&performance.now()-A.lostAt<3000?['warn','Tracking recovered']:['ok','Tracking good']):A.track==='init'?['warn','Finding surfaces…']:['bad','Tracking lost'];el.className='pill '+t[0];el.textContent=t[1]}
function updAR(){if(!A)return;trackPill();qualityUI();const lk=$('#arLock');lk.hidden=!(A.lockT&&performance.now()<A.lockT.until);if(A.lockT)lk.textContent='Locked on target T'+A.lockT.id;const t=tgt();$('#arCross').classList.toggle('ok',!!t);
 if(A.kind==='pivot')return updPivot(t);if(A.kind==='scale')return updScale(t);if(A.kind==='st')return updARst(t);
 const n=A.pts.length;let read=n+' corner'+(n===1?'':'s');
 if(t&&n){const l=A.pts[n-1];read+=' · '+hz(t,l).toFixed(3)+' m';if(n>=3&&hz(t,A.pts[0])<.3)read+=' · near start'}
 $('#arRead').textContent=read;$('#arSess').textContent=sessTxt().replace(/^ · /,'');
 if(!t)arMsg(A.track==='lost'?'Tracking lost. Point the camera at a textured area and move slowly.':A.mode==='aim'?'Sweep the phone slowly over the floor until the ring turns orange.':'Move slowly until tracking is good.');
 else arMsg(A.ctl.length<2&&S.sv.ctrl.some(m=>m.level===S.room.level)&&!A.pts.length?'Start with Control: capture two or more markers so the room lands on the floor plan.':A.mode==='aim'?'Put the ring exactly where the walls meet on the floor, hold still, then tap + Corner.':'Hold the phone’s bottom edge in the corner, hold still, then tap + Corner.');
 mini(A.pts,t)}
function sessTxt(){let s='';if(A.ctl.length)s+=' · '+A.ctl.length+' control';const r=liveReg();if(r)s+=' (fit '+mm(r.max)+')';if(A.refs&&A.refs.length){const q=liveRef();s+=' · aligned to '+A.refs.map(x=>x.lab).join(', ')+(q?' (fit '+mm(q.max)+')':'')}if(A.checks.length){s+=' · drift '+mm(A.checks[A.checks.length-1].d)}if(A.h!=null)s+=' · H '+A.h.toFixed(2)+' m';return s}
function liveReg(){if(!A||new Set(A.ctl.map(c=>c.m)).size<2)return null;return Geo.helmert(A.ctl.map(c=>({s:{x:c.c.x,y:c.c.z},t:mk(S.sv,c.m)})),{fixScale:scaleK()})}
function mini(caps,t,els){const pts=[...caps,...(t?[t]:[])];if(!pts.length){$('#arMini').innerHTML='';return}const xs=pts.map(p=>p.x),zs=pts.map(p=>p.z);const x0=Math.min(...xs),z0=Math.min(...zs),sp=Math.max(Math.max(...xs)-x0,Math.max(...zs)-z0,1);const P=p=>[((p.x-x0)/sp*90+10).toFixed(1),((p.z-z0)/sp*90+10).toFixed(1)];
 $('#arMini').innerHTML=(els?els.map(e=>e.b?`<line x1="${P(e.a)[0]}" y1="${P(e.a)[1]}" x2="${P(e.b)[0]}" y2="${P(e.b)[1]}" stroke="#fff" stroke-width="3"/>`:`<rect x="${P(e.a)[0]-3}" y="${P(e.a)[1]-3}" width="6" height="6" fill="#fff"/>`).join(''):`<polyline points="${caps.map(p=>P(p).join(',')).join(' ')}" fill="none" stroke="#fff" stroke-width="2.5"/>`)
  +A.ctl.map(c=>`<path d="M${P(c.c)[0]},${P(c.c)[1]-5}l4.5,8h-9z" fill="#ffb21f"/>`).join('')+(t?`<circle cx="${P(t)[0]}" cy="${P(t)[1]}" r="4" fill="#ff5a1f"/>`:'')}
function updARst(t){const pts=A.els.flatMap(e=>e.b?[e.a,e.b]:[e.a]);const n=A.els.length;let read=n+' element'+(n===1?'':'s');
 const last=A.pend||pts[pts.length-1];if(t&&last)read+=' · '+hz(t,last).toFixed(3)+' m';$('#arRead').textContent=read;$('#arSess').textContent=sessTxt().replace(/^ · /,'');
 const lin=LIN(S.st),nm=ST[S.st].n.toLowerCase();
 arMsg(!t?(A.track==='lost'?'Tracking lost. Point the camera at a textured area and move slowly.':'Sweep the phone slowly over the floor until the ring turns orange.'):!liveRef()&&!liveReg()&&!A.els.length&&refCands().length>=2?'First tap Align and capture two of this room’s corners or columns, far apart, so the elements land in the right place.':lin?(A.pend?'Now the end of the '+nm+', hold still, tap.':'Put the reference on the start of the '+nm+' centre line, hold still, tap.'):(A.mode==='aim'?'Put the ring on the floor at the centre of the '+nm+' base, hold still, tap.':'Hold the phone against the '+nm+', centred on it, hold still, tap.'));
 mini(pts.concat(A.pend?[A.pend]:[]),t,A.els)}
function updPivot(t){const n=A.poses.length,r=n>=3?Geo.pivot(A.poses.map(p=>p.mat)):null;
 $('#arRead').textContent=n+' of 8 positions'+(r&&!r.err?' · spread '+mm(r.max):'');
 arMsg(!A.mat?'Move slowly until tracking is good.':n<4?'Bottom edge on the cross. Turn the phone about 90° around the cross after each capture.':n<8?'Now tilt the phone forward, back and sideways, edge still on the cross, and capture.':'Enough positions. Tap Done, or add more.')}
function updScale(t){const c=A.sc.length,pairs=Math.floor(c/2),next=c%2?'B':'A';const d=[];for(let i=0;i+1<c;i+=2)d.push(hz(A.sc[i],A.sc[i+1]));
 $('#arRead').textContent=pairs+' of 3 measurements'+(d.length?' · '+d.map(v=>v.toFixed(3)).join(', ')+' m':'')+(t&&c%2?' · '+hz(t,A.sc[c-1]).toFixed(3)+' m':'');
 arMsg(!t?'Move slowly until the target turns orange.':'Put the reference exactly on baseline end '+next+', hold still, tap + Point.'+(pairs>=3?' Or tap Done.':''))}
function updMode(){const b=$('[data-ar=mode]');if(b)b.textContent=A.mode==='aim'?'Aim':'Phone edge';$('#ar').dataset.mode=A.mode;const w=$('#arWarn');if(w){const unc=A.mode==='touch'&&!getCal().pivot&&A.kind!=='pivot';w.hidden=!unc;w.textContent='Phone edge is not calibrated. Readings use the camera position and can be several cm out. Calibrate first.'}}
function pickMarker(){const ms=S.sv.ctrl.filter(m=>m.level===S.room.level);const p=$('#arPick');
 if(!ms.length){toast('No control markers on '+S.room.level+'. Add them in Floor plan, or use Check to control drift.');return}
 p.innerHTML=`<b>Which marker is under the reference?</b><div class=row>${ms.map(m=>`<button class=ib data-arm="${esc(m.id)}">${esc(m.lab)}${A.ctl.some(c=>c.m===m.id)?' ✓':''}</button>`).join('')}<button class=ib data-arm="">Cancel</button></div>`;p.hidden=false}
/* reference points already in the room (corners, columns): capturing two of them puts a new AR session in the room's own frame */
function refCands(){const r=S.room;if(!r)return[];const out=r.pts.map((p,i)=>({id:'c'+i,lab:'C'+(i+1),x:p.x,y:p.y,k:'c'}));
 for(const e of r.els)if(e.t==='col')out.push({id:'e'+e.id,lab:e.lab||'Col',x:e.x,y:e.y,k:'e'});return out}
function pickRef(){const cs=refCands(),p=$('#arPick');if(cs.length<2){toast('This room has no corners or columns to align to yet');return}
 const xs=cs.map(c=>c.x),ys=cs.map(c=>c.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),W=300,H=170,pd=22,k=Math.min((W-2*pd)/Math.max(.1,x1-x0),(H-2*pd)/Math.max(.1,y1-y0));
 const X=x=>pd+(x-x0)*k+((W-2*pd)-(x1-x0)*k)/2,Y=y=>pd+(y-y0)*k+((H-2*pd)-(y1-y0)*k)/2,done=new Set((A.refs||[]).map(q=>q.id));const r=S.room;
 const outline=r.pts.length>1?`<polyline points="${[...r.pts,...(r.closed?[r.pts[0]]:[])].map(q=>X(q.x)+','+Y(q.y)).join(' ')}" fill="none" stroke="#8aa0b8" stroke-width="2"/>`:'';
 p.innerHTML=`<b>Aim at a corner or column the room already has, then tap it here</b><svg viewBox="0 0 ${W} ${H}" style="width:100%;background:#0e1114;border-radius:10px">${outline}${cs.map(c=>`<g data-arr="${esc(c.id)}" style="cursor:pointer"><circle cx="${X(c.x)}" cy="${Y(c.y)}" r="15" fill="${done.has(c.id)?'#2f9e5b':c.k==='e'?'#5b6b7c':'#e8590c'}" stroke="#fff" stroke-width="2"/><text x="${X(c.x)}" y="${Y(c.y)+5}" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">${esc(c.lab)}</text></g>`).join('')}</svg>
 <div class="small" style="color:#cfd6de">${(A.refs||[]).length?(A.refs.length)+' captured. Two far apart are enough; three are better.':'Pick two points far apart, for example opposite corners.'}</div><div class=row><button class=ib data-arr="">Cancel</button></div>`;p.hidden=false}
function liveRef(){if(!A||!A.refs||new Set(A.refs.map(q=>q.id)).size<2)return null;return Geo.helmert(A.refs.map(q=>({s:{x:q.c.x,y:q.c.z},t:q.p})),{fixScale:scaleK()})}
async function arAct(k,arg){if(!A||!A.s)return;
 if(k==='mode'){if(!A.hs){toast('This phone cannot aim at surfaces; phone edge mode only');return}A.mode=A.mode==='aim'?'touch':'aim';S.arMode=A.mode;updMode();return}
 if(k==='undo'){if(A.kind==='pivot')A.poses.pop();else if(A.kind==='scale')A.sc.pop();else if(A.kind==='st'){if(A.pend)A.pend=null;else A.els.pop()}else A.pts.pop();updAR();return}
 if(k==='done'){A.s.end();return}
 if(k==='cancel'){A.cancel=true;A.s.end();return}
 if(k==='ctl'){pickMarker();return}
 if(k==='align'){pickRef();return}
 if(k==='ceil'&&A.floorY==null){toast('Tap Floor first');return}
 if(!tgt()){toast('No position yet. Move the phone slowly.');return}
 const c=await capture();if(!c||!A)return;
 if(k==='add'){
  if(A.kind==='pivot'){A.poses.push(c)}
  else if(A.kind==='scale'){A.sc.push(c)}
  else if(A.kind==='st'){const sec={...S.sec[S.st]};if(LIN(S.st)){if(!A.pend){A.pend=c;toast('Start set. Now the end.')}else{A.els.push({t:S.st,sec,a:A.pend,b:c});A.pend=null}}else A.els.push({t:S.st,sec,a:c})}
  else A.pts.push(c)}
 else if(k==='ref'){const q=refCands().find(x=>x.id===arg);if(q){A.refs=(A.refs||[]).filter(x=>x.id!==arg);A.refs.push({id:q.id,lab:q.lab,p:{x:q.x,y:q.y},c});const r=liveRef();toast(q.lab+' captured'+(r?'. Aligned to the room, fit '+mm(r.max)+' worst':'. Now one more, far from it.'))}}
 else if(k==='marker'){A.ctl.push({m:arg,c});const r=liveReg();toast('Marker '+mk(S.sv,arg).lab+' captured'+(r?'. Fit to control '+mm(r.max)+' worst':''))}
 else if(k==='chk'){if(!A.ref0){A.ref0=c;toast('Check point set. Come back to the same mark now and then, and at the end, and tap Check again.')}else{const dx=c.x-A.ref0.x,dz=c.z-A.ref0.z,d=Math.hypot(dx,dz);A.checks.push({t:c.t,dx,dz,d});toast('Drift since start: '+mm(d)+(d>.03?'. That is large; recapture recent points if you can.':''))}}
 else if(k==='pin'){A.pins.push(c);toast('Pin dropped. Add details after you finish.')}
 else if(k==='floor'){A.floorY=c.y;toast('Floor level set. Now hold the phone at the ceiling, or aim at it, and tap Ceiling.')}
 else if(k==='ceil'){A.h=c.y-A.floorY}
 updAR()}
$('#arCtl').addEventListener('beforexrselect',e=>e.preventDefault());$('#arPick').addEventListener('beforexrselect',e=>e.preventDefault());
$('#arCtl').addEventListener('click',e=>{const b=e.target.closest('[data-ar]');if(b)arAct(b.dataset.ar)});
$('#arPick').addEventListener('click',e=>{const rb=e.target.closest('[data-arr]');if(rb){$('#arPick').hidden=true;if(rb.dataset.arr)arAct('ref',rb.dataset.arr);return}const b=e.target.closest('[data-arm]');if(!b)return;$('#arPick').hidden=true;if(b.dataset.arm)arAct('marker',b.dataset.arm)});

/* ---------- processing a session: drift, scale, control fit, quality ---------- */
function processAR(a){const k=scaleK(),t0=a.ref0?a.ref0.t:0,useDrift=a.checks.length>0;
 const fix=c=>{if(!c)return c;const d=useDrift?Geo.driftAt(a.checks,c.t,t0):{dx:0,dz:0};return{...c,x:c.x+d.dx,z:c.z+d.dz}};
 const pts=a.pts.map(fix),els=a.els.map(e=>({...e,a:fix(e.a),b:e.b?fix(e.b):null})),pins=a.pins.map(fix),ctl=a.ctl.map(c=>({m:c.m,c:fix(c.c)}));
 const all=[...pts,...els.flatMap(e=>e.b?[e.a,e.b]:[e.a])];
 let reg=null,T=null;
 let local=false;const refs=(a.refs||[]).map(q=>({...q,c:fix(q.c)}));
 if(new Set(ctl.map(c=>c.m)).size>=2){reg=Geo.helmert(ctl.map(c=>({s:{x:c.c.x,y:c.c.z},t:mk(S.sv,c.m)})),{fixScale:k});T=p=>Geo.apply2(reg,{x:p.x,y:p.z})}
 else if(new Set(refs.map(q=>q.id)).size>=2){reg=Geo.helmert(refs.map(q=>({s:{x:q.c.x,y:q.c.z},t:q.p})),{fixScale:k});T=p=>Geo.apply2(reg,{x:p.x,y:p.z});local=true}
 const caps=[...a.pts,...a.els.flatMap(e=>e.b?[e.a,e.b]:[e.a]),...a.ctl.map(c=>c.c)];
 const spread=caps.length?Math.max(...caps.map(c=>c.sd||0)):0,drift=a.checks.length?Math.max(...a.checks.map(c=>c.d)):null;
 const cal=getCal(),usedTouch=caps.some(c=>c.mode==='touch');
 const q={reg:reg?reg.max:null,drift,spread,pivot:usedTouch?(cal.pivot?cal.pivot.rms:.05):null,lost:a.lost>0&&!a.checks.length,unchecked:!reg&&!a.checks.length};
 const gr=Geo.grade(q);
 return{pts,els,pins,ctl,reg,T,k,q,grade:gr,usedTouch,n:all.length,drift,spread,local,refs}}

function endAR(){const ov=$('#ar');ov.hidden=true;$('#arPick').hidden=true;tgOverlay([],1,1);const a=A;A=null;if(!a||a.cancel)return;
 if(a.kind==='pivot')return finishPivot(a);if(a.kind==='scale')return finishScale(a);
 const P=processAR(a);if(!P.n&&!P.pins.length){toast('AR closed with nothing captured');return}
 const g=P.grade,c=getCal();
 const rows=[['Points captured',String(P.n)+(a.pins.length?' + '+a.pins.length+' pins':'')],['Capture steadiness','worst '+mm(P.spread)],
  ['Control fit',P.local?'Aligned to this room’s '+P.refs.map(q=>q.lab).join(', ')+': RMS '+mm(P.reg.rms)+', worst '+mm(P.reg.max):P.reg?P.reg.n+' observations, RMS '+mm(P.reg.rms)+', worst '+mm(P.reg.max):a.ctl.length?'1 marker: room anchored, set its rotation on the floor plan':refCands().length>=2?'Not aligned. Use Align on two existing corners or columns, or these will not line up with what the room already has':'None. Room is in its own local coordinates'],
  ['Printed targets',Object.keys(a.tg||{}).length?Object.keys(a.tg).map(k=>'T'+k).join(', ')+' recognised':'None seen'],
  ['Drift check',a.checks.length?a.checks.length+' check'+(a.checks.length>1?'s':'')+', largest '+mm(P.drift)+', spread back over the session':'Not checked'],
  ['Scale',P.k!==1?'Corrected by '+((P.k-1)*100).toFixed(2)+'% from the baseline check':c.scale?'Checked, no correction needed':'Not checked'],
  ['Reference point',P.usedTouch?(c.pivot?'Phone edge, calibrated to '+mm(c.pivot.rms):'Phone edge, not calibrated'):'Aimed at surfaces']];
 if(a.lost)rows.push(['Tracking','Lost '+a.lost+' time'+(a.lost>1?'s':'')+(a.jumps?', jumped '+a.jumps:'')]);
 if(P.reg)rows.push(['Residuals',P.reg.res.map((r,i)=>esc(P.local?P.refs[i].lab:mk(S.sv,P.ctl[i].m).lab)+' '+mm(r.d)).join(' · ')]);
 sheet(`<div class=stack><div class=row style="gap:14px"><span class="grade g${g.g}">${g.g}</span><div class=grow><h2 style="margin:0">Session check</h2><p class="mut small" style="margin:0">${esc(g.t)}</p></div></div>
  <table class=kv><tbody>${rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${v.includes('<')?v:esc(v)}</td></tr>`).join('')}</tbody></table>
  ${a.kind==='walls'&&S.room.pts.length?'<p class="small mut">Accepting replaces this room’s current walls.</p>':''}
  <div class=row><button class="btn go" id=arOk>Accept</button><button class="btn ghost" id=arNo>Discard</button></div></div>`,p=>{
  p.querySelector('#arOk').onclick=()=>{closeSheet();commitAR(a,P)};p.querySelector('#arNo').onclick=()=>{closeSheet();toast('Session discarded')}})}

function commitAR(a,P){const r=S.room,sv=S.sv;let T,tie;
 if(P.T){/* floor coordinates; bring them into the room's own frame if it is already placed */
  const inv=!P.local&&r.pos&&(r.anch>=2||r.els.length||r.pts.length)&&a.kind==='st'?r.pos:null;
  T=p=>{const f=P.T(p);if(!inv)return{x:r3(f.x),y:r3(f.y)};const c=Math.cos(-(inv.rot||0)*Math.PI/180),s=Math.sin(-(inv.rot||0)*Math.PI/180),x=f.x-inv.x,y=f.y-inv.y;return{x:r3(x*c-y*s),y:r3(x*s+y*c)}}}
 else{const all=a.kind==='st'?P.els.flatMap(e=>e.b?[e.a,e.b]:[e.a]):P.pts;const o=all[0]||{x:0,z:0},nx=all.find(q=>hz(q,o)>.3),th=nx?Math.atan2(nx.z-o.z,nx.x-o.x):0,c=Math.cos(-th),sn=Math.sin(-th);
  const ref=a.kind==='st'?{x:r.grid.x.length?r.grid.x[0]:0,y:r.grid.y.length?r.grid.y[0]:0}:{x:0,y:0};
  T=p=>{const x=(p.x-o.x)*P.k,z=(p.z-o.z)*P.k;return{x:r3(ref.x+x*c-z*sn),y:r3(ref.y+x*sn+z*c)}}}
 tie=P.ctl.map(c=>({id:'t'+uid(),m:c.m,...T(c.c)}));
 if(a.kind==='st'){P.els.forEach(e=>r.els.push(mkEl(r,e.t,T(e.a),e.b?T(e.b):null,e.sec)));r.ties.push(...tie)}
 else if(P.pts.length>=2){r.pts=P.pts.map(T);r.closed=r.pts.length>=3;r.open=[];r.mis=null;r.ties=tie}
 P.pins.forEach((p,i)=>r.pins.push({id:'p'+uid(),...T(p),k:'defect',r:2,el:a.kind==='st'?'Structure':'Walls',t:'AR pin '+(i+1),n:'',ph:[],at:new Date().toISOString()}));
 if(a.h!=null&&a.h>1&&a.h<8)r.h=r2(a.h);
 const c=getCal();sv.qa=sv.qa||[];sv.qa.push({id:'q'+uid(),at:new Date().toISOString(),room:r.id,kind:a.kind,n:P.n,device:devName(),grade:P.grade.g,
  reg:P.reg?{n:P.reg.n,rms:+P.reg.rms.toFixed(4),max:+P.reg.max.toFixed(4)}:null,drift:P.drift!=null?+P.drift.toFixed(4):null,checks:a.checks.length,spread:+P.spread.toFixed(4),
  scale:P.k!==1?+((P.k-1)*100).toFixed(3):0,pivot:P.usedTouch&&c.pivot?+c.pivot.rms.toFixed(4):null,touch:P.usedTouch,lost:a.lost});
 solveAll(sv);save(true);drawPanel();drawPlan();
 toast(a.kind==='st'?'Placed '+P.els.length+' elements. Drag any to fine-tune.':P.pts.length>=2?'Captured '+P.pts.length+' corners. Tap a wall to fine-tune it, or Square up.':'Saved')}

function finishPivot(a){const r=Geo.pivot(a.poses.map(p=>p.mat));if(r.err){toast(r.err);return}
 const tilt=(()=>{let m=0;for(const p of a.poses)for(const q of a.poses){const u=[p.mat[4],p.mat[5],p.mat[6]],v=[q.mat[4],q.mat[5],q.mat[6]];const d=Math.acos(Math.max(-1,Math.min(1,u[0]*v[0]+u[1]*v[1]+u[2]*v[2])))*180/Math.PI;m=Math.max(m,d)}return m})();
 const ok=r.rms<=.01&&r.span>=90;const msg=r.span<90?'Turn the phone further around the cross (at least a quarter turn between captures).':tilt<20?'Tilt the phone more (forward, back, sideways) so the edge height can be solved.':r.rms<=.005?'Excellent. The phone edge is located to within 5 mm.':r.rms<=.01?'Good. Within 1 cm.':'Too much spread. Keep the edge exactly on the cross and try again.';
 sheet(`<div class=stack><div class=row style="gap:14px"><span class="grade g${ok&&tilt>=20?(r.rms<=.005?'A':'B'):'C'}">${ok&&tilt>=20?(r.rms<=.005?'A':'B'):'C'}</span><div class=grow><h2 style="margin:0">Reference point</h2><p class="mut small" style="margin:0">${esc(msg)}</p></div></div>
  <table class=kv><tbody><tr><th>Positions</th><td>${r.n}</td></tr><tr><th>Turned through</th><td>${r.span.toFixed(0)}° · tilted ${tilt.toFixed(0)}°</td></tr><tr><th>Spread on the cross</th><td>RMS ${mm(r.rms)} · worst ${mm(r.max)}</td></tr><tr><th>Edge from camera</th><td>${(r.o.x*1000).toFixed(0)}, ${(r.o.y*1000).toFixed(0)}, ${(r.o.z*1000).toFixed(0)} mm</td></tr></tbody></table>
  <div class=row><button class="btn go" id=cOk ${ok?'':'disabled'}>Save calibration</button><button class="btn ghost" data-act=close>Discard</button></div></div>`,p=>{
  p.querySelector('#cOk').onclick=()=>{const c=getCal();const rec={at:new Date().toISOString(),device:devName(),o:r.o,rms:r.rms,max:r.max,n:r.n,span:r.span,tilt};c.pivot=rec;(c.hist=c.hist||[]).push({k:'pivot',...rec});setCal(c);closeSheet();toast('Reference point calibration saved');if(S.view==='calib')render()}})}
function finishScale(a){const ref=a.opt.ref,obs=[];for(let i=0;i+1<a.sc.length;i+=2)obs.push({ar:hz(a.sc[i],a.sc[i+1])});
 if(obs.length<2){toast('Measure the baseline at least twice');return}const r=Geo.scaleCheck(obs,ref);
 const g=Math.abs(r.pct)<=.5&&r.sd<=.005?'A':Math.abs(r.pct)<=1.5&&r.sd<=.015?'B':'C';
 sheet(`<div class=stack><div class=row style="gap:14px"><span class="grade g${g}">${g}</span><div class=grow><h2 style="margin:0">Scale check</h2><p class="mut small" style="margin:0">AR read ${r.mean.toFixed(3)} m on a ${ref.toFixed(3)} m laser baseline: ${r.err>=0?'+':'−'}${mm(Math.abs(r.err))} (${r.pct>=0?'+':''}${r.pct.toFixed(2)}%).</p></div></div>
  <table class=kv><tbody><tr><th>Readings</th><td>${obs.map(o=>o.ar.toFixed(3)).join(', ')} m</td></tr><tr><th>Repeatability</th><td>±${mm(r.sd)} (1σ)</td></tr><tr><th>Scale error</th><td>${r.sig?'Real, outside the reading noise':'Within the reading noise'}</td></tr></tbody></table>
  <label class=row style="gap:8px"><input type=checkbox id=cApply ${r.sig?'checked':''} style="width:22px;height:22px"> Correct AR distances by ${((r.factor-1)*100).toFixed(2)}%</label>
  <div class=row><button class="btn go" id=cOk>Save check</button><button class="btn ghost" data-act=close>Discard</button></div></div>`,p=>{
  p.querySelector('#cOk').onclick=()=>{const c=getCal();const rec={at:new Date().toISOString(),device:devName(),ref,obs:obs.map(o=>+o.ar.toFixed(4)),mean:r.mean,pct:r.pct,sd:r.sd,factor:r.factor,apply:p.querySelector('#cApply').checked,mode:a.sc[0]&&a.sc[0].mode};c.scale=rec;(c.hist=c.hist||[]).push({k:'scale',...rec});setCal(c);closeSheet();toast('Scale check saved');if(S.view==='calib')render()}})}

/* ---------- calibration screen ---------- */
function vCalib(){const st=calState(),c=st.c;const badge=(s)=>({good:'<span class="tag ok">Good</span>',ok:'<span class="tag warn">Usable</span>',poor:'<span class="tag bad">Redo</span>',old:'<span class="tag warn">Over 30 days old</span>',none:'<span class="tag bad">Not done</span>'})[s];
 const dis=S.ar?'':'disabled';
 return `<header class=bar><button class=ib data-act=${S.sv?'calBack':'home'} aria-label=Back>‹</button><div class=grow><h1>Calibration</h1><div class=sub>${esc(devName())}</div></div></header>
 <main class=band>
 <div class="box status ${st.ready?'ok':'warn'}"><b>${st.ready?'This phone is calibrated for AR capture.':'Calibrate this phone before relying on AR measurements.'}</b><p class="small mut" style="margin:4px 0 0">Calibration is stored on this phone. Repeat it every ${CAL_DAYS} days, after an OS or Chrome update, or if a phone case changes the edge position.</p></div>
 ${S.ar?'':`<p class="box small" style="background:var(--card);border:0">${framed?'AR needs this page opened from its own address in Chrome on Android.':'AR is not available in this browser. Use Chrome on an ARCore Android phone.'}</p>`}
 <div class=box><div class=row style="justify-content:space-between"><h3 style="margin:0">1. Phone edge reference point</h3>${badge(st.piv)}</div>
 <p class="small">When you hold the phone against a column or corner, the app needs to know exactly where the phone’s bottom edge is relative to its camera. This is a pivot calibration.</p>
 <ol class=small><li>Stick a small tape cross on the floor in good light, away from walls.</li><li>Hold the middle of the phone’s bottom edge on the cross, camera facing out.</li><li>Capture, turn the phone a quarter turn around the cross, capture again. Go all the way round.</li><li>Then tilt forward, back and sideways, edge still on the cross, and capture 4 more.</li></ol>
 ${c.pivot?`<p class="small mut">Last: ${new Date(c.pivot.at).toLocaleDateString()} · RMS ${mm(c.pivot.rms)} over ${c.pivot.n} positions.</p>`:''}
 <button class="btn go" data-act=calPivot ${dis}>Calibrate reference point</button></div>
 <div class=box><div class=row style="justify-content:space-between"><h3 style="margin:0">2. Scale check on a laser baseline</h3>${badge(st.sc)}</div>
 <p class="small">Proves the AR distances against a laser meter, the way you would check a tape. If the phone reads consistently long or short, the app corrects it.</p>
 <ol class=small><li>Mark two points on the floor 4 to 10 m apart, with a clear view between them.</li><li>Measure between them with the laser meter and enter it below.</li><li>In AR, capture A then B three times. Use the reference you will use on site (aim or phone edge).</li></ol>
 <label class=f>Laser baseline in metres<input type=number inputmode=decimal step=0.001 id=calRef value="${esc(S.calRef||(c.scale?c.scale.ref:''))}" placeholder="e.g. 6.284"></label>
 <div class=chips style="margin:10px 0">${[['aim','Aim at floor'],['touch','Phone edge']].map(([k,l])=>`<button class=chip aria-pressed="${(S.calMode||'aim')===k}" data-act=calMode data-v=${k}>${l}</button>`).join('')}</div>
 ${c.scale?`<p class="small mut">Last: ${new Date(c.scale.at).toLocaleDateString()} · ${c.scale.pct>=0?'+':''}${c.scale.pct.toFixed(2)}% on ${c.scale.ref.toFixed(3)} m, ±${mm(c.scale.sd)}${c.scale.apply?' · correction on':''}.</p>`:''}
 <button class="btn go" data-act=calScale ${dis}>Run scale check</button></div>
 <div class=box><div class=row style="justify-content:space-between"><h3 style="margin:0">Printed targets</h3><span class="tag ok">Optional</span></div><p class="small">Print coded targets and tape them at your control points. The phone recognises each one by itself during AR, with no aiming or tapping, and uses it as a control fix or a drift check.</p><button class=btn data-act=targets>Print targets</button></div>
 <div class=box><h3 style="margin-top:0">3. On site, every session</h3>
 <ul class=small><li><b>Control:</b> before capturing, tap <b>Control</b> on two or more markers fixed with the laser. The room is fitted to them and the residuals are reported.</li><li><b>Check:</b> tap <b>Check</b> on a tape cross at the start, every few minutes and at the end. Any drift is measured and spread back over the session.</li><li><b>Quality meter:</b> the bar at the top turns red and capture is refused while tracking is settling, lost or jumped, the phone moves or turns too fast, it is too dark, or you aim too far or too flat.</li><li><b>Hold still:</b> every point is the average of about 0.6 s of readings. If the phone moves more than 8 mm the point is refused.</li><li>Each session is graded A (within 1 cm), B (within 3 cm) or C, and the grade goes in the report.</li></ul></div>
 ${c.hist&&c.hist.length?`<h3>History</h3><table class=kv><tbody>${c.hist.slice(-8).reverse().map(h=>`<tr><th>${new Date(h.at).toLocaleDateString()}</th><td>${h.k==='pivot'?'Reference point · RMS '+mm(h.rms):'Scale '+(h.pct>=0?'+':'')+h.pct.toFixed(2)+'% · ±'+mm(h.sd)}</td></tr>`).join('')}</tbody></table>
 <div class=row style="margin-top:12px"><button class="btn warn" data-act=calReset>Clear calibration</button></div>`:''}
 </main>`}

/* ---------- 3D model of the survey (three.js, loaded on demand) ---------- */
const loadJS=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('load '+src));document.head.append(s)});
async function loadThree(){if(window.THREE&&THREE.OrbitControls)return;await loadJS('vendor/three.min.js');await loadJS('vendor/OrbitControls.js')}
function lvRank(n,i){const s=String(n).toLowerCase();if(/basement|bodrum|cellar/.test(s))return -1-(+(s.match(/\d+/)||[0])[0]||0)/10;if(/ground|zemin|giriş/.test(s))return 0;if(/roof|çatı|cati/.test(s))return 99;const m=s.match(/(\d+)/);return m?+m[1]:50+i}
const levelsSorted=sv=>lvls(sv).map((n,i)=>({n,k:lvRank(n,i)})).sort((a,b)=>a.k-b.k).map(o=>o.n);
let V3=null;S.v3={hide:{},walls:1,str:1,slab:1,pins:1,xray:0,explode:0};
function v3dView(){const L=levelsSorted(S.sv);
 return `<header class=bar><button class=ib data-act=v3back aria-label=Back>‹</button><div class=grow><h1>3D model</h1><div class=sub>${esc(S.sv.name)}</div></div><button class=ib data-act=v3png>Image</button><button class=ib data-act=v3obj>OBJ</button></header>
 <div class=v3 id=v3><div class=msg3 id=v3msg>Loading the 3D model…</div><div class=info3 id=v3info></div>
 <div class=p3>${L.map(l=>`<button class=chip data-act=v3lv data-v="${esc(l)}" aria-pressed="${!S.v3.hide[l]}">${esc(l)}</button>`).join('')}
 <label><input type=checkbox data-v3=walls ${S.v3.walls?'checked':''}> Walls</label><label><input type=checkbox data-v3=str ${S.v3.str?'checked':''}> Structure</label><label><input type=checkbox data-v3=slab ${S.v3.slab?'checked':''}> Slabs</label><label><input type=checkbox data-v3=pins ${S.v3.pins?'checked':''}> Pins</label><label><input type=checkbox data-v3=xray ${S.v3.xray?'checked':''}> X-ray</label>
 <label>Explode<input type=range min=0 max=4 step=.1 value="${S.v3.explode}" data-v3=explode style="width:90px"></label>
 <button class=chip data-act=v3cam data-v=iso>3D</button><button class=chip data-act=v3cam data-v=top>Top</button><button class=chip data-act=v3cam data-v=front>Front</button></div></div>`}
async function mount3D(){const box=$('#v3');try{await loadThree()}catch(e){$('#v3msg').textContent='Could not load the 3D engine. Open the app once with signal so it is saved for offline use.';return}
 if(!$('#v3'))return;dispose3D();const W=box.clientWidth,H=box.clientHeight;
 const dark=matchMedia('(prefers-color-scheme: dark)').matches&&document.documentElement.dataset.theme!=='light';
 const R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.setSize(W,H);R.setClearColor(dark?0x0d1721:0xf5f8fc);box.prepend(R.domElement);
 const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,W/H,.05,2000);
 scene.add(new THREE.HemisphereLight(0xffffff,0x8090a0,.85));const sun=new THREE.DirectionalLight(0xffffff,.65);sun.position.set(30,60,20);scene.add(sun);
 const ctl=new THREE.OrbitControls(cam,R.domElement);ctl.enableDamping=true;ctl.dampingFactor=.12;ctl.screenSpacePanning=true;ctl.maxPolarAngle=Math.PI*.495;
 V3={R,scene,cam,ctl,root:null,run:true,box};build3D();camView('iso');$('#v3msg').hidden=true;
 const loop=()=>{if(!V3||!V3.run)return;requestAnimationFrame(loop);ctl.update();R.render(scene,cam)};loop();
 V3.ro=new ResizeObserver(()=>{if(!V3)return;const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;R.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix()});V3.ro.observe(box)}
function dispose3D(){if(!V3)return;V3.run=false;if(V3.ro)V3.ro.disconnect();V3.scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose())});V3.R.dispose();V3.R.domElement.remove();V3=null}
function build3D(){const sv=S.sv,{scene}=V3;if(V3.root){scene.remove(V3.root);V3.root.traverse(o=>{if(o.geometry)o.geometry.dispose()})}
 const root=new THREE.Group();V3.root=root;scene.add(root);const o3=S.v3,xr=o3.xray;
 const M=(c,op)=>new THREE.MeshStandardMaterial({color:c,roughness:.85,metalness:0,transparent:xr||op<1,opacity:xr?Math.min(op,.35):op,side:THREE.DoubleSide,depthWrite:!(xr||op<1)});
 const mat={wall:M(0xe9edf2,1),col:M(0x8a96a3,1),beam:M(0x9aa6b3,1),swall:M(0xb8c2cc,1),shear:M(0x6f7b88,1),slab:M(0xc9d2dc,.55),floor:M(0xdfe7f1,1),glass:M(0x7fb3ff,.35),open:M(0xd93025,.5)};
 const box=(w,h,d,m,x,y,z,ry)=>{const g=new THREE.BoxGeometry(Math.max(w,.005),Math.max(h,.005),Math.max(d,.005)),me=new THREE.Mesh(g,m);me.position.set(x,y,z);if(ry)me.rotation.y=ry;return me};
 const seg=(grp,A,B,t,y0,y1,m,off)=>{const L=dist(A,B);if(L<.005||y1-y0<.005)return;const u={x:(B.x-A.x)/L,y:(B.y-A.y)/L},n={x:-u.y*(off||0),y:u.x*(off||0)};grp.add(box(L,y1-y0,t,m,(A.x+B.x)/2+n.x,(y0+y1)/2,(A.y+B.y)/2+n.y,-Math.atan2(B.y-A.y,B.x-A.x)))};
 let base=0,all=new THREE.Box3(),nEl=0;const L=levelsSorted(sv);
 L.forEach((lv,li)=>{const rooms=sv.rooms.filter(r=>(r.level||'Ground floor')===lv);const hh=Math.max(2.4,...rooms.map(r=>+r.h||0).filter(v=>v>0),2.8);const sl=.2;
  const grp=new THREE.Group();grp.position.y=base+li*o3.explode;grp.visible=!o3.hide[lv];root.add(grp);
  const lay=floorLayout(sv,rooms),pts2=[];
  for(const r of rooms){const f=placeRoom(r,lay[r.id].pos),h=+r.h||hh,sgn=sArea(f.pts)>=0?1:-1,t=.12;
   if(o3.walls&&f.pts.length>=2){const ws=walls(f);ws.forEach(([a,b],i)=>{const A=f.pts[a],B=f.pts[b],Lw=dist(A,B);if(!Lw)return;const u={x:(B.x-A.x)/Lw,y:(B.y-A.y)/Lw};
     const ops=r.open.filter(o=>o.w===i).map(o=>({s:Math.max(0,o.o),e:Math.min(Lw,o.o+o.len),k:o.k})).sort((p,q)=>p.s-q.s);let s=0;const P=d=>({x:A.x+u.x*d,y:A.y+u.y*d}),off=-sgn*t/2;
     for(const o of ops){seg(grp,P(s),P(o.s),t,0,h,mat.wall,off);if(o.k==='door')seg(grp,P(o.s),P(o.e),t,2.1,h,mat.wall,off);else{seg(grp,P(o.s),P(o.e),t,0,.9,mat.wall,off);seg(grp,P(o.s),P(o.e),t,2.1,h,mat.wall,off);seg(grp,P(o.s),P(o.e),.02,.9,2.1,mat.glass,off)}s=o.e}
     seg(grp,P(s),P(Lw),t,0,h,mat.wall,off)})}
   if(o3.slab&&f.closed&&f.pts.length>=3){const sh=new THREE.Shape(f.pts.map(p=>new THREE.Vector2(p.x,-p.y)));const g=new THREE.ShapeGeometry(sh);const me=new THREE.Mesh(g,mat.floor);me.rotation.x=-Math.PI/2;me.position.y=.002;grp.add(me)}
   if(o3.str)for(const e of f.els){nEl++;const bw=e.b/100,bd=(e.h||e.b)/100;
    if(e.t==='col'){if(e.shape==='round'){const c=new THREE.Mesh(new THREE.CylinderGeometry(bw/2,bw/2,hh,24),mat.col);c.position.set(e.x,hh/2,e.y);grp.add(c)}else grp.add(box(bw,hh,bd,mat.col,e.x,hh/2,e.y,-(+e.rot||0)*Math.PI/180))}
    else if(e.t==='beam'){const dp=(e.h||50)/100;seg(grp,{x:e.x,y:e.y},{x:e.x2,y:e.y2},bw,hh-dp,hh,mat.beam)}
    else if(e.t==='wall'||e.t==='shear')seg(grp,{x:e.x,y:e.y},{x:e.x2,y:e.y2},bw,0,hh,e.t==='shear'?mat.shear:mat.swall);
    else if(e.t==='open'){grp.add(box(bw,.03,bd,mat.open,e.x,hh+sl/2,e.y,-(+e.rot||0)*Math.PI/180))}}
   if(o3.pins)for(const p of f.pins){const c=new THREE.Mesh(new THREE.SphereGeometry(.12,16,12),new THREE.MeshStandardMaterial({color:new THREE.Color(pinCol(p)),roughness:.5}));c.position.set(p.x,1.4,p.y);grp.add(c)}
   pts2.push(...f.pts,...f.els.flatMap(elPts))}
  if(o3.slab&&pts2.length){const xs=pts2.map(p=>p.x),ys=pts2.map(p=>p.y),x0=Math.min(...xs)-.3,x1=Math.max(...xs)+.3,y0=Math.min(...ys)-.3,y1=Math.max(...ys)+.3;grp.add(box(x1-x0,sl,y1-y0,mat.slab,(x0+x1)/2,-sl/2,(y0+y1)/2))}
  for(const m of sv.ctrl.filter(m=>m.level===lv)){const c=new THREE.Mesh(new THREE.ConeGeometry(.12,.3,16),new THREE.MeshStandardMaterial({color:0xff5a1f}));c.position.set(m.x,.15,m.y);grp.add(c)}
  base+=hh+sl;grp.updateMatrixWorld(true);if(grp.visible)all.expandByObject(grp)});
 V3.bounds=all.isEmpty()?new THREE.Box3(new THREE.Vector3(-5,0,-5),new THREE.Vector3(5,3,5)):all;
 const sz=V3.bounds.getSize(new THREE.Vector3());$('#v3info').textContent=`${L.length} level${L.length>1?'s':''} · ${sv.rooms.length} plans · ${nEl} structural elements · ${sz.x.toFixed(1)} × ${sz.z.toFixed(1)} × ${sz.y.toFixed(1)} m`}
function camView(k){if(!V3)return;const b=V3.bounds,c=b.getCenter(new THREE.Vector3()),s=b.getSize(new THREE.Vector3()),rad=Math.max(2,s.length()/2),fov=V3.cam.fov*Math.PI/360,asp=Math.min(1,V3.cam.aspect),d=rad/Math.tan(fov)/Math.max(.55,asp)*1.05;
 V3.ctl.target.copy(c);if(k==='top')V3.cam.position.set(c.x,c.y+d*1.2,c.z+.001);else if(k==='front')V3.cam.position.set(c.x,c.y+s.y*.2,c.z+d*1.1);else V3.cam.position.set(c.x+d*.6,c.y+d*.55,c.z+d*.6);V3.cam.near=d/500;V3.cam.far=d*20;V3.cam.updateProjectionMatrix();V3.ctl.update()}
function objExport(){let out='# ROLEVE Survey 3D model, metres, Y up\n',vo=1;const v=new THREE.Vector3();
 V3.root.traverse(o=>{if(!o.isMesh||!o.visible)return;let p=o.parent,vis=true;while(p){if(!p.visible)vis=false;p=p.parent}if(!vis)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry,pos=g.attributes.position;o.updateMatrixWorld(true);
  out+='o part'+vo+'\n';for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);out+=`v ${v.x.toFixed(4)} ${v.y.toFixed(4)} ${v.z.toFixed(4)}\n`}for(let i=0;i<pos.count;i+=3)out+=`f ${vo+i} ${vo+i+1} ${vo+i+2}\n`;vo+=pos.count;if(g!==o.geometry)g.dispose()});return out}
Object.assign(ACT,{
 v3d:()=>{S.prev3=S.view;S.view='3d';render()},
 v3back:()=>{dispose3D();S.view=S.prev3&&S.prev3!=='3d'?S.prev3:'survey';render()},
 v3lv:b=>{const l=b.dataset.v;S.v3.hide[l]=!S.v3.hide[l];b.setAttribute('aria-pressed',!S.v3.hide[l]);if(V3)build3D()},
 v3cam:b=>camView(b.dataset.v),
 v3png:async()=>{if(!V3)return;V3.R.render(V3.scene,V3.cam);const d=V3.R.domElement.toDataURL('image/png');const blob=await (await fetch(d)).blob();offer(slug(S.sv.name)+'-3d.png',blob)},
 v3obj:()=>{if(!V3)return;offer(slug(S.sv.name)+'-3d.obj',objExport())}});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.v3;if(!k)return;S.v3[k]=e.target.type==='checkbox'?(e.target.checked?1:0):+e.target.value;if(V3){build3D()}});

/* ---------- network adjustment of control markers, checks and room ties ---------- */
const SIG={laser:.003,fix:.0005,tieA:.005,tieB:.015,tieC:.03,tie:.01};
function markerObs(sv,m){/* laser distances that set a marker: stored, or read from older surveys' text */
 if(Array.isArray(m.obs))return m.obs;const t=String(m.how||'').match(/^From (\S+) ([\d.]+) m and (\S+) ([\d.]+) m$/);if(!t)return[];
 const byLab=l=>sv.ctrl.find(x=>x.lab===l&&x.level===m.level);const A=byLab(t[1]),B=byLab(t[3]);return[A&&{m:A.id,d:+t[2]},B&&{m:B.id,d:+t[4]}].filter(Boolean)}
function roomSig(sv,r){const q=(sv.qa||[]).filter(x=>x.room===r.id).pop();return q?SIG['tie'+q.grade]||SIG.tie:SIG.tie}
function netBuild(sv,lv){const ms=sv.ctrl.filter(m=>m.level===lv);const obs=[],lab=id=>(mk(sv,id)||{}).lab||'?';
 for(const m of ms){if(/^(Origin|Coordinates)$/.test(m.how||''))obs.push({t:'xy',a:m.id,x:m.x,y:m.y,s:SIG.fix,txt:m.lab+' fixed at '+f2(m.x)+', '+f2(m.y)});
  for(const o of markerObs(sv,m))if(mk(sv,o.m))obs.push({t:'dist',a:o.m,b:m.id,d:o.d,s:SIG.laser,txt:'Laser '+lab(o.m)+'–'+m.lab+' '+f2(o.d)+' m'})}
 for(const c of sv.checks||[])if(mk(sv,c.a)&&mk(sv,c.b)&&mk(sv,c.a).level===lv)obs.push({t:'dist',a:c.a,b:c.b,d:c.d,s:SIG.laser,txt:'Check '+lab(c.a)+'–'+lab(c.b)+' '+f2(c.d)+' m'});
 const rooms=sv.rooms.filter(r=>(r.level||'Ground floor')===lv&&new Set((r.ties||[]).filter(t=>mk(sv,t.m)&&mk(sv,t.m).level===lv).map(t=>t.m)).size>=2);
 for(const r of rooms)for(const t of r.ties)if(mk(sv,t.m))obs.push({t:'tie',room:r.id,a:t.m,lx:t.x,ly:t.y,s:roomSig(sv,r),txt:r.name+' at '+lab(t.m)});
 const fixed=obs.filter(o=>o.t==='xy');if(ms.length&&!fixed.length)obs.push({t:'xy',a:ms[0].id,x:ms[0].x,y:ms[0].y,s:SIG.fix,txt:ms[0].lab+' held as origin'});
 if(ms.length>=2&&new Set(obs.filter(o=>o.t==='xy').map(o=>o.a)).size<2){const a=ms[0],b=ms.find(x=>x.id!==a.id&&dist(x,a)>.1)||ms[1];obs.push({t:'brg',a:a.id,b:b.id,v:Math.atan2(b.y-a.y,b.x-a.x),s:1e-5,txt:'Direction '+a.lab+'→'+b.lab+' held'})}
 const pts=ms.map(m=>({id:m.id,x:m.x,y:m.y}));const rp=rooms.map(r=>{const f=fitRoom(r,sv)||{pos:r.pos||{x:0,y:0,rot:0}};return{id:r.id,...f.pos}});
 return{pts,rooms:rp,obs,ms,rs:rooms}}
function runAdjust(){const sv=S.sv,N=netBuild(sv,S.lvl);if(N.ms.length<2){toast('Add at least two markers on this level first');return}
 const red=N.obs.filter(o=>o.t!=='xy'&&o.t!=='brg').length;if(!red){toast('Nothing to adjust yet: add laser distances, check distances or room ties');return}
 const r=Geo.adjust(N.pts,N.rooms,N.obs);if(r.err){toast(r.err);return}S.adj={lvl:S.lvl,r,N,at:Date.now()};S.ftab='adjust';drawFloor();drawFPanel()}
function adjPanel(){const A=S.adj,sv=S.sv;if(!A||A.lvl!==S.lvl)return `<p class="small">Adjusts every laser distance, check distance and room tie on ${esc(S.lvl)} together, the way a total station network is adjusted. You get each marker’s precision as an error ellipse and the app points out a measurement that does not fit.</p><button class="btn go" data-act=adjRun>Adjust network</button>`;
 const r=A.r,lab=id=>(mk(sv,id)||{}).lab||'?',ok=!r.blunder&&(r.s0==null||r.s0<=2),cm=v=>(v*1000).toFixed(1);
 const flagged=r.res.filter(x=>Math.abs(x.w)>3.29).sort((a,b)=>Math.abs(b.w)-Math.abs(a.w));
 let h=`<div class="box status ${ok?'ok':'warn'}"><b>${ok?'The network fits together.':flagged.length?'A measurement does not fit.':'The network fits less well than expected.'}</b><p class="small" style="margin:4px 0 0">${r.nObs} measurements, ${r.dof} redundant. Fit factor ${r.s0!=null?r.s0.toFixed(2):'–'} (1.0 means as good as the laser and tie precision assumed${r.s0!=null&&r.s0<1?'; better here':''}).${flagged.length?' Re-measure the first one listed below; if it is right, check the others.':''}</p></div>`;
 if(flagged.length)h+=`<ul class=list>${flagged.slice(0,4).map(x=>`<li><span class=num style="background:var(--r3)">!</span><div><b>${esc(x.o.txt)}</b><div class="small mut">off by ${cm(Math.abs(x.v))} mm · test value ${Math.abs(x.w).toFixed(1)} (limit 3.3)</div></div></li>`).join('')}</ul>`;
 h+=`<h3>Markers (95% ellipse)</h3><table class=kv><tbody>${r.pts.map(p=>{const m=mk(sv,p.id),d=dist(m,p);return `<tr><th>${esc(lab(p.id))}</th><td>${f2(p.x)}, ${f2(p.y)} m · ±${cm(p.ea)} × ${cm(p.eb)} mm${d>.0005?` · moves ${cm(d)} mm`:''}</td></tr>`}).join('')}</tbody></table>`;
 if(r.rooms.length)h+=`<h3>Rooms</h3><table class=kv><tbody>${r.rooms.map(q=>{const rm=sv.rooms.find(x=>x.id===q.id);return `<tr><th>${esc(rm?rm.name:'')}</th><td>${f2(q.x)}, ${f2(q.y)} m · ${q.rot.toFixed(2)}°</td></tr>`}).join('')}</tbody></table>`;
 h+=`<details style="margin-top:10px"><summary class=small>All measurements and residuals</summary><table class=kv><tbody>${r.res.map(x=>`<tr><th>${esc(x.o.txt)}${x.o.t==='tie'?(x.k?' (Y)':' (X)'):x.o.t==='xy'?(x.k?' (Y)':' (X)'):''}</th><td>${x.o.t==='brg'?'held':cm(x.v)+' mm · '+Math.abs(x.w).toFixed(1)}</td></tr>`).join('')}</tbody></table></details>
 <div class=row style="margin-top:12px"><button class="btn go" data-act=adjApply>Apply adjusted positions</button><button class=btn data-act=adjRun>Recalculate</button><button class="btn ghost" data-act=adjClear>Close</button></div>`;
 return h}
function adjSVG(){const A=S.adj;if(!A||A.lvl!==S.lvl||!S.fT)return'';const T=S.fT,X=x=>x*T.s+T.ox,Y=y=>y*T.s+T.oy,maxE=Math.max(...A.r.pts.map(p=>p.ea),1e-4),k=Math.min(500,Math.max(10,Math.round(28/T.s/maxE/10)*10));
 let g=A.r.pts.map(p=>`<ellipse cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" rx="${Math.max(1.5,p.ea*k*T.s).toFixed(1)}" ry="${Math.max(1.5,p.eb*k*T.s).toFixed(1)}" transform="rotate(${p.et.toFixed(1)} ${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)})" style="fill:rgba(31,79,209,.12);stroke:#1f4fd1;stroke-width:1.5"/>`).join('');
 const fl=A.r.res.filter(x=>Math.abs(x.w)>3.29&&x.o.t==='dist');for(const x of fl){const a=mk(S.sv,x.o.a),b=mk(S.sv,x.o.b);if(a&&b)g+=`<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(b.x)}" y2="${Y(b.y)}" style="stroke:#d93025;stroke-width:3;stroke-dasharray:8 5"/>`}
 g+=`<text x="12" y="${(T.oy>0?0:0)+ ( $('#fBox').clientHeight-40)}" style="fill:#1f4fd1;font:600 13px Barlow,sans-serif">Error ellipses ×${k}</text>`;return g}
Object.assign(ACT,{adjRun:runAdjust,adjClear:()=>{S.adj=null;S.ftab='markers';drawFloor();drawFPanel()},
 adjApply:()=>{const A=S.adj,sv=S.sv;if(!A)return;for(const p of A.r.pts){const m=mk(sv,p.id);if(m){m.x=+p.x.toFixed(4);m.y=+p.y.toFixed(4);m.sx=+p.ea.toFixed(4)}}
  solveAll(sv);sv.adj=sv.adj||{};sv.adj[A.lvl]={at:new Date().toISOString(),n:A.r.nObs,dof:A.r.dof,s0:A.r.s0,worstE:Math.max(...A.r.pts.map(p=>p.ea)),flag:A.r.res.filter(x=>Math.abs(x.w)>3.29).map(x=>x.o.txt)};
  save(true);S.adj=null;drawFloor();drawFPanel();toast('Adjusted positions applied. Rooms tied to the markers moved with them.')}});

/* ---------- printable targets ---------- */
function vTargets(){const c=tgCfg(),from=S.tgFrom||1,to=S.tgTo||8;let pages='';
 try{const D=new AR.Dictionary('ARUCO_MIP_36h12');for(let id=from;id<=to;id++){const W=c.size*10/8,svg=D.generateSVG(id).replace('<svg ',`<svg width="${W}mm" height="${W}mm" `),t=`left:50%;width:.6mm;height:8mm;margin-left:-.3mm`,u=`top:50%;height:.6mm;width:8mm;margin-top:-.3mm`;
  pages+=`<div class=tpage><b>ROLEVE target T${id}</b><div class=tm>${svg}<i class=tk style="${t};top:2mm"></i><i class=tk style="${t};bottom:2mm"></i><i class=tk style="${u};left:2mm"></i><i class=tk style="${u};right:2mm"></i></div><div class=sb></div><small>Black square ${c.size} mm. Check: the bar is exactly 100 mm. Print at 100% (no “fit to page”). The ticks point to the target centre; mark it on the floor or wall and fix it with the laser like any marker.</small></div>`}}catch(e){pages='<p>Could not build targets. Open the app once with signal.</p>'}
 return `<header class=bar><button class=ib data-act=tgBack aria-label=Back>‹</button><div class=grow><h1>Printed targets</h1><div class=sub>Coded targets the phone recognises</div></div><button class="btn go" data-act=tgPrint>Print</button></header>
 <main class=band><div class=box><p class=small>Tape a target flat on the floor or a wall at each control point, or near where you work as a drift check. In AR the phone recognises it by itself, averages its centre over about a second, and records it. Give a marker its target number in Floor plan → Markers.</p>
 <div class=grid3><label class=f>Black square mm<select id=tgSize>${[100,120,140,160].map(v=>`<option${v===c.size?' selected':''}>${v}</option>`).join('')}</select></label><label class=f>From T<input type=number id=tgFrom min=0 max=249 value=${from}></label><label class=f>To T<input type=number id=tgTo min=0 max=249 value=${to}></label></div>
 <p class="small mut" style="margin-top:8px">If your printer scales the page, measure the printed black square and enter that size here, or positions will be off. 140 mm fits on A4 and reads well up to about 2 m away; 160 mm needs a printer that prints almost to the paper edge.</p><button class=btn data-act=tgApply>Update</button></div>
 <div class=tsheet id=tprint>${pages}</div></main>`}
Object.assign(ACT,{targets:async()=>{await loadAruco();S.prevTg=S.view;S.view='targets';render()},tgBack:()=>{S.view=S.prevTg&&S.prevTg!=='targets'?S.prevTg:'calib';render()},tgPrint:()=>window.print(),
 tgApply:()=>{const c=tgCfg();c.size=+$('#tgSize').value||140;try{localStorage.setItem(TG_KEY,JSON.stringify(c))}catch(e){}S.tgFrom=Math.max(0,Math.min(249,+$('#tgFrom').value||0));S.tgTo=Math.max(S.tgFrom,Math.min(249,+$('#tgTo').value||S.tgFrom));if(S.tgTo-S.tgFrom>40)S.tgTo=S.tgFrom+40;render()}});
/* ---------- sample ---------- */
function sampleSurvey(){const P=(x,y,k,r,el,t,n)=>({id:'p'+uid(),x,y,k,r,el,t,n,ph:[],at:new Date().toISOString()});
 return{id:uid(),name:'Sample flat survey',addr:'Sample address, 2nd floor',kind:'Condition',client:'Sample client',date:today(),updated:Date.now(),rooms:[
  {id:uid(),name:'Living room',level:'2nd floor',h:2.75,closed:true,mis:.014,notes:'Plastered walls, laminate floor. Decoration fair.',pts:[{x:0,y:0},{x:5.2,y:0},{x:5.2,y:4.1},{x:2,y:4.1},{x:2,y:3},{x:0,y:3}],
   open:[{w:0,o:1.4,len:1.6,k:'window'},{w:3,o:.1,len:.9,k:'door'}],pins:[P(2.2,.3,'defect',2,'Walls','Hairline crack above window','Diagonal crack from lintel corner, about 40 cm. Likely shrinkage; fill and monitor.'),P(.3,2.5,'defect',3,'Damp','Damp patch at skirting','Meter reading high to 60 cm. Check the external wall and the neighbour’s bathroom.'),P(4.8,2,'note',0,'Services','Radiator works','Thermostatic valve fitted.')]},
  {id:uid(),name:'Kitchen',level:'2nd floor',h:2.7,closed:true,mis:null,notes:'',pts:[{x:0,y:0},{x:3.1,y:0},{x:3.1,y:2.6},{x:0,y:2.6}],open:[{w:1,o:.8,len:1.2,k:'window'},{w:3,o:.9,len:.85,k:'door'}],
   pins:[P(1.5,.35,'defect',1,'Joinery','Worktop sound','Minor wear only.'),P(2.7,1.3,'defect',2,'Services','Extractor fan noisy','Bearing noise; replace unit.')]},
  {id:uid(),name:'Bathroom',level:'2nd floor',h:2.5,closed:true,mis:.008,notes:'Tiled to full height.',pts:[{x:0,y:0},{x:2.2,y:0},{x:2.2,y:1.8},{x:0,y:1.8}],open:[{w:2,o:.6,len:.75,k:'door'}],
   pins:[P(.4,.4,'defect',3,'Services','Leak at WC cistern','Active drip at inlet valve. Repair now to avoid ceiling damage below.'),P(1.9,1,'defect',2,'Walls','Cracked wall tiles','Three tiles cracked behind basin.')]},
  (()=>{const r={id:uid(),name:'Ground floor structure',level:'Ground floor',h:3,closed:true,mis:null,notes:'Reinforced concrete frame, sample data.',pts:[{x:-.35,y:-.45},{x:10.85,y:-.45},{x:10.85,y:6.45},{x:-.35,y:6.45}],open:[],pins:[P(10.2,5.6,'defect',2,'Structure','Spalling at column base','Cover lost, rebar visible on one face.')],els:[],grid:{x:[0,5,10.5],y:[0,6]}};
   const C=(x,y,b,h,rot,n)=>{const e=mkEl(r,'col',{x,y},null,{b,h,shape:'rect',rot});e.n=n||'';r.els.push(e)};
   C(0,0,40,60,0);C(5,0,40,60,0);C(10.5,0,40,60,0);C(0,6,40,60,0);C(5,6,30,60,90);C(10.5,6,40,60,0,'Rebar exposed at base');
   const e7=mkEl(r,'col',{x:7.75,y:3},null,{b:50,shape:'round'});r.els.push(e7);
   const L=(t,a,b,w,h,n)=>{const e=mkEl(r,t,a,b,{b:w,h});e.n=n||'';r.els.push(e)};
   L('beam',{x:0,y:0},{x:5,y:0},30,60);L('beam',{x:5,y:0},{x:10.5,y:0},30,60);L('beam',{x:0,y:6},{x:5,y:6},30,60);L('beam',{x:5,y:6},{x:10.5,y:6},30,60);
   L('shear',{x:0,y:.3},{x:0,y:5.7},25,0,'Stair core wall');L('wall',{x:5,y:.3},{x:5,y:5.7},20,0,'Brick infill, not structural');
   const o=mkEl(r,'open',{x:8.6,y:4.6},null,{b:120,h:200,rot:0});o.n='Stair opening';r.els.push(o);return r})()]}}

function sampleCtrl(sv){const[lv,kt,bt]=sv.rooms;const M=(lab,x,y,how)=>{const m={id:'m'+uid(),lab,level:'2nd floor',x,y,how,n:'',code:+lab.slice(1)||null};sv.ctrl.push(m);return m.id};
 const m1=M('M1',0,0,'Origin'),m2=M('M2',8.45,0,'Coordinates'),m3=M('M3',5.2,4.1,'From M1 6.62 m and M2 5.13 m'),m4=M('M4',5.35,2.6,'From M1 5.93 m and M2 4.07 m'),m5=M('M5',7.55,4.55,'From M3 2.39 m and M2 4.64 m');
 lv.zone='North side';kt.zone='North side';bt.zone='South side';
 lv.ties=[{id:'t'+uid(),m:m1,x:0,y:0},{id:'t'+uid(),m:m3,x:5.21,y:4.1}];kt.ties=[{id:'t'+uid(),m:m2,x:3.1,y:0},{id:'t'+uid(),m:m4,x:.01,y:2.6}];bt.ties=[{id:'t'+uid(),m:m4,x:0,y:-.15},{id:'t'+uid(),m:m5,x:2.2,y:1.81}];
 sv.checks.push({id:'c'+uid(),a:m1,b:m5,d:8.83})}
/* ---------- start ---------- */
(async()=>{await Store.open();S.list=(await Store.all()).filter(x=>x&&x.id&&Array.isArray(x.rooms)).map(norm);
 const l=getLast();if(l&&l.sv){const sv=S.list.find(x=>x.id===l.sv);if(sv){S.sv=sv;S.room=sv.rooms.find(x=>x.id===l.room)||null;S.view=S.room&&l.view==='room'?'room':l.view==='report'?'report':'survey'}}
 render();S.ar=await checkAR();if(S.view==='room')drawPanel();else if(S.view==='calib')render();Cloud.init();
 try{if(navigator.storage&&navigator.storage.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch(e){}
 if('serviceWorker' in navigator&&!framed&&(location.protocol==='https:'||location.hostname==='localhost')){try{const reg=await navigator.serviceWorker.register('sw.js');
  const ask=w=>{if(!w)return;const t=$('#toast');t.innerHTML='A new version is ready. <button class=ib style="margin-inline-start:8px;border-color:#fff" id=upd>Update</button>';t.hidden=false;clearTimeout(toastT);$('#upd').onclick=()=>w.postMessage('update')};
  if(reg.waiting&&navigator.serviceWorker.controller)ask(reg.waiting);
  reg.addEventListener('updatefound',()=>{const w=reg.installing;w&&w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)ask(w)})});
  let rl=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(rl)return;rl=true;location.reload()})}catch(e){}}})();
}
