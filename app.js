{
const $=s=>document.querySelector(s), main=$('#main');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const DAY=864e5, R={x:1,t:3,o:4}; // ✕=Again △=Good ○=Easy
const MARK={x:'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 7 25 25M25 7 7 25"/></svg>',t:'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5 28 26H4Z"/></svg>',o:'<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11.5"/></svg>'};
const NAME={x:'想不起來',t:'普通',o:'熟悉'};
const F=FSRS.fsrs({request_retention:.9,maximum_interval:365,enable_fuzz:true,enable_short_term:true,learning_steps:['10m'],relearning_steps:['10m']});

/* ---------- 單字 ---------- */
let W=[],T={},by={};
// 例句標記：{漢字|かな} 是注音，[ ] 是單字本身
const ruby=s=>esc(s).replace(/\{(.*?)\|(.*?)\}/g,'<ruby>$1<rt>$2</rt></ruby>').replace(/\[/g,'<mark>').replace(/\]/g,'</mark>');
const plain=s=>s.replace(/\{(.*?)\|(.*?)\}/g,'$1'), kana=s=>s.replace(/\{(.*?)\|(.*?)\}/g,'$2');
const head=w=>w.k||w.r;
const topic=t=>'Chapter '+t+(T[t]?.ja?' '+T[t].ja:'（標題待補）');
const no=n=>n<1e4?n:'補充';
const tkeys=()=>Object.keys(T).filter(k=>k[0]!=='_'&&!T[k].x).sort((a,b)=>{const [c,d]=a.split('-'),[e,f]=b.split('-');return c-e||d-f});
const uk=()=>tkeys().filter(t=>W.some(w=>w.t===t));
const types=w=>w.k?['kana','kanji','zh']:['kana','zh'];
const MIX={3:[[1],[.3,.7],[.2,.3,.5]],2:[[1],[.4,.6]]};
const pick=(w,st)=>{const ty=types(w),mix=MIX[ty.length][Math.min(st,ty.length)-1];let x=Math.random();for(let i=0;i<mix.length;i++)if((x-=mix[i])<0)return ty[i];return ty[mix.length-1]};

/* ---------- 資料：全部存在這支手機的 IndexedDB ---------- */
let P={}, S={perDay:10,round:10,order:'book',off:[]}, col=true, ready=false, view='home', PACK=null, IDB=null;
const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('tango',1);r.onupgradeneeded=()=>{r.result.createObjectStore('p');r.result.createObjectStore('kv')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const put=(store,pairs)=>new Promise((ok,no)=>{const t=IDB.transaction(store,'readwrite'),o=t.objectStore(store);for(const [k,v] of pairs)o.put(JSON.parse(JSON.stringify(v)),k);t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)});
const all=store=>new Promise((ok,no)=>{const o=IDB.transaction(store).objectStore(store),k=o.getAllKeys(),v=o.getAll();v.onsuccess=()=>ok(Object.fromEntries(k.result.map((x,i)=>[x,v.result[i]])));v.onerror=()=>no(v.error)});
const fail=()=>toast('這筆沒有存進手機，請確認手機還有空間',6e3);
function save(id,body){
  body={...body,u:Date.now()};
  if(id==='settings')S=body;else P[id]=body;
  put(id==='settings'?'kv':'p',[[id,body]]).catch(fail);
}
// 書上打勾（或自己標記）的字視為已經會了，還沒考過之前不排進度
const known=w=>{const k=P['w'+w.n]?.k;return k===undefined?!!w.ck:!!k};
const st=w=>{const s=P['w'+w.n]?.s;return s&&known(w)&&!s.kn&&s.l!=='x'?undefined:s}, dt=ms=>{const d=new Date(ms-4*36e5);d.setHours(4,0,0,0);return +d}; // 一天從凌晨 4 點算起
const today=()=>dt(Date.now());
const isDue=s=>s&&(!s.c||s.c.due<=(s.c.state===2?today()+DAY-1:Date.now()));
const on=()=>true; // 所有單元都會出現（舊設定的 off 不再使用）
let extra=0;
function stats(){
  const t0=today(),a=W.filter(w=>on(w));
  const due=a.filter(w=>isDue(st(w))), fresh=a.filter(w=>!st(w)&&!known(w));
  const got=W.filter(w=>st(w)?.i>=t0).length;
  return{due,fresh,quota:Math.max(0,Math.min(fresh.length,S.perDay+extra-got)),done:W.filter(w=>st(w)?.c?.last_review>=t0&&!st(w).m).length};
}

function goals(){ // 今天的目標：新單字，加上今天排定要複習的
  const t0=today(),f=stats(),got=W.filter(w=>st(w)?.i>=t0).length;let done=0,left=0,plus=0;
  for(const w of W){const s=st(w);if(!s||s.i>=t0)continue;
    if(s.c?.last_review>=t0){if(!s.m)s.du!==0?done++:plus++}
    else if(on(w)&&isDue(s))left++}
  const g=Math.min(S.perDay,got+f.fresh.length);
  return[{n:'新單字',done:Math.min(got,g),goal:g,plus:Math.max(0,got-g)},{n:'複習',done,goal:done+left,plus}];
}
function goalHTML(){ // 首頁下方的小進度條：黑色是超過目標的部分
  const g=goals(),ok=g.every(x=>x.done>=x.goal)&&g.some(x=>x.goal);
  return `<section class="panel goal"><p><b>今日進度</b>${ok?'<span>目標完成</span>':''}<button type="button" data-log="open">練習紀錄</button></p>${g.map(x=>{const all=x.goal+x.plus,p=v=>v/all*100+'%';
    return `<div class="gl"><span>${x.n}</span><span class="gb" role="img" aria-label="目標 ${x.goal} 個，完成 ${x.done} 個${x.plus?`，多做 ${x.plus} 個`:''}">${x.goal||!all?`<span style="width:${all?p(x.goal):'100%'}"><i style="width:${x.goal?x.done/x.goal*100:0}%"></i></span>`:''}${x.plus?`<i class="ov" style="width:${p(x.plus)}"></i>`:''}</span><span>${x.goal?`${x.done} / ${x.goal}`:x.plus?'':'今天沒有'}${x.plus?` <b>${x.goal&&x.done>=x.goal?'超過':'多做'} ${x.plus}</b>`:''}</span></div>`}).join('')}</section>`;
}

/* ---------- 複習排程 ---------- */
const lastX=s=>s?.x||(s?.l==='x'?s.c?.last_review:0)||0;
const weak=w=>{const s=st(w),x=lastX(s);return !!x&&(s.l==='x'||s.c.last_review<dt(x)+DAY)}; // 隔天以後答對才算脫離「不熟」
const missed=s=>s?.l==='x'&&!s.m&&s.c?.last_review>=today();
function plan(w,type){ // 三個按鍵各自會得到的結果
  const now=new Date(),ty=types(w),s=st(w)||(known(w)?0:{i:+now,g:1})||{i:1,g:ty.length,kn:1,c:{due:+now,stability:30,difficulty:4,elapsed_days:0,scheduled_days:30,learning_steps:0,reps:1,lapses:0,state:2,last_review:+now-30*DAY}};
  const card=s.c?{...s.c}:FSRS.createEmptyCard(now),rec=F.repeat(card,now),out={};
  for(const k in R){
    const c={...rec[R[k]].card};c.due=+c.due;c.last_review=+now;
    let g=s.g;
    if(k==='x'){g=Math.max(1,g-1);if(missed(s)){c.due=today()+DAY;c.scheduled_days=1}} // 同一天第二次想不起來，就留到明天
    else if(g<ty.length&&type===ty[g-1]){g++;const cap=g===2?4:7; // 換成更難的題型時，不讓間隔一下拉太長
      if(c.due>+now+cap*DAY){c.due=+now+cap*DAY;c.scheduled_days=cap}}
    out[k]={i:s.i,g,c,t:type,l:k,m:0,du:s.c?.last_review>=today()&&!s.m?+(s.du!==0):+!!(s.i<today()&&isDue(st(w))),x:k==='x'?+now:lastX(s)};if(s.kn||known(w))out[k].kn=1;
  }
  return out;
}
const when=ms=>{const m=(ms-Date.now())/6e4;if(m<60)return Math.max(1,Math.round(m))+' 分鐘後';const d=Math.max(1,Math.round((dt(ms)-today())/DAY));return d<2?'明天':d<30?d+' 天後':d<360?'約 '+Math.round(d/30)+' 個月後':'約 1 年後'};

/* ---------- 狀態：○ △ ✕ 尚未學 ---------- */
const SYM={o:'○',t:'△',x:'✕'};
const cur=w=>{const s=st(w);return !s?known(w)?'o':'':s.l||'seen'}; // seen：看過但還沒考
const level=w=>{const c=cur(w);return c==='o'?2:c?1:0}; // 2 已經會、1 學過還不熟、0 尚未學
function setStatus(n,k){
  const w=by[n],id='w'+n,b={...P[id]},old=st(w),now=new Date;
  if(cur(w)===k)return; const before=JSON.stringify(P[id]||{});
  if(k===''){delete b.s;b.k=0}
  else if(k==='o'){delete b.s;b.k=1} // 只會偶爾考
  else{ // 自己標的 △ ✕ 都重新起算，不沿用之前的長間隔；m 表示不是考試結果
    const c={...F.repeat(FSRS.createEmptyCard(now),now)[R[k]].card};c.due=k==='x'?+now:+c.due;c.last_review=+now; // ✕ 馬上就能考
    b.k=0;b.s={i:old?.i||1,g:k==='x'?Math.max(1,(old?.g||1)-1):old?.g||1,c,t:'',l:k,m:1,du:0,kn:0,x:k==='x'?+now:0};
  }
  save(id,b);
  toast('狀態改為 '+(SYM[k]||'尚未學'),6e3,()=>{const p=JSON.parse(before),q={...P[id]};for(const f of ['s','k'])if(p[f]===undefined)delete q[f];else q[f]=p[f];save(id,q);if(SEE&&$('.study'))see(SEE.l[SEE.i],SEE.l)});
}

/* ---------- 一回合 ---------- */
let Q=null;
const shuf=a=>{a=[...a];for(let i=a.length;i>1;){const j=Math.random()*i--|0;[a[i],a[j]]=[a[j],a[i]]}return a};
let G={do:'',sc:'day',ts:new Set,n:0,test:'all',view:'new'}; // 首頁的選擇：看單字或考試、範圍
const inSc=w=>G.sc==='sec'?G.ts.has(w.t):on(w);
const again0=w=>st(w)?.c?.last_review>=today()&&!st(w).m&&!isDue(st(w)); // 今天考過，而且還沒到下次複習
const KIND={test:[['all','全部單字','會的、不熟的、還沒學的都考',()=>1],['weak','只考不熟的','✕、△，和看過還沒考的',w=>level(w)===1]],
  view:[['new','只看還沒學的','',w=>!level(w)],['all','全部單字','學過的也再看一次',()=>1]]};
function secPick(){ // 選章節時：符合條件的全部單字，和這次要出的
  const ks=KIND[G.do].map(([k,n,d,f])=>({k,n,d,l:W.filter(w=>inSc(w)&&f(w))})),
    c=ks.find(x=>x.k===G[G.do]&&x.l.length)||ks.find(x=>x.l.length)||ks[0],n=G.n&&G.n<c.l.length?G.n:c.l.length;
  let l=c.l;if(G.do==='test')l=shuf(l).sort((x,y)=>!!again0(x)-!!again0(y)); // 今天還沒考過的先考
  l=l.slice(0,n);return{ks,k:c.k,all:c.l,n,l:G.do==='test'?shuf(l):l};
}
function choose(){ // 依選擇列出這次的單字
  if(G.sc==='sec')return secPick();
  const a=W.filter(inSc),N=S.round,fresh=a.filter(w=>!st(w)&&!known(w)),seen=a.filter(w=>st(w)||known(w)),due=a.filter(w=>isDue(st(w))).sort((x,y)=>(st(x).c?.due??0)-(st(y).c?.due??0));
  if(G.do==='view'){
    const f=G.sc==='rand'||S.order==='rand'?shuf(fresh):fresh;
    if(G.sc==='day')return{l:f.slice(0,Math.min(N,stats().quota)),fresh:1};
    return f.length?{l:f.slice(0,N),fresh:1}:{l:(G.sc==='rand'?shuf(a):a).slice(0,G.sc==='rand'?N:200),fresh:0};
  }
  if(G.sc==='day'){const l=due.slice(0,N);if(l.length)l.push(...shuf(a.filter(w=>known(w)&&!st(w))).slice(0,Math.max(1,Math.round(N/10))));return{l:shuf(l)}}
  if(!seen.length)return{l:shuf(fresh).slice(0,N),raw:1};
  const left=G.all?seen:seen.filter(w=>!(st(w)?.c?.last_review>=today())||isDue(st(w)));if(!left.length)return{l:[],over:1}; // 今天考過的不重複考
  const d=new Set(due);return{l:shuf(G.sc==='rand'?shuf(left).slice(0,N):[...shuf(due),...shuf(left.filter(w=>!d.has(w)))].slice(0,N))};
}
function start(l,prac,back){
  prac??=G.all;l??=choose().l;G.all=0;if(!l.length)return;
  Q=G.do==='view'?{view:1,back,q:l.map(w=>w.n),i:0}:{prac,back,q:l.map(w=>({n:w.n})),i:0,open:0,hist:[],res:{},fail:{},seen:new Set,ps:l.filter(again0).map(w=>w.n)};study();
}
const intro=n=>{const w=by[n];if(!st(w)&&!known(w))setS(n,{i:Date.now(),g:1})};
function viewing(el){ // 看單字：只看不考
  const n=Q.q[Q.i];
  if(!n){const t=Q.q.filter(n=>!known(by[n])).length;
    el.innerHTML=`<div class="top"><button type="button" data-a="quit">回首頁</button></div><div style="flex:1;overflow:auto"><h1 style="margin-top:20px">看完 ${Q.q.length} 個單字了</h1><p style="margin-top:14px">${t?'可以現在就考，也可以晚點再考。隔一段時間再考，記得會比較牢。':'這些都是你已經會的單字。'}</p><div class="panel vl">${Q.q.map(n=>`<div><b lang="ja">${esc(head(by[n]))}</b><span>${esc(by[n].m)}</span></div>`).join('')}</div></div><div class="acts ${t?'two':'one'}">${t?'<button type="button" data-a="quit">晚點再考</button><button type="button" data-a="testnow">現在考這些字</button>':'<button type="button" data-a="quit">回首頁</button>'}</div>`;return}
  const w=by[n];
  el.innerHTML=`<div class="top"><button type="button" data-a="quit">離開</button><div class="prog"><i style="width:${Q.i/Q.q.length*100}%"></i></div><span>${Q.i+1} / ${Q.q.length}</span></div><div class="card" data-sw="view">${RING}<div class="scr">${answerHTML(w)}</div></div><div class="acts three"><button type="button" data-a="prev" ${Q.i?'':'disabled'}>上一個</button><button type="button" data-a="know">${known(w)?'已經會了':'我已經會了'}</button><button type="button" data-a="next">${Q.i+1<Q.q.length?'下一個':'看完了'}</button></div>`;
}
// 把讀音拆到每個漢字上；沒有逐字資料時，用送假名推算
function segs(w){
  if(w.f&&plain(w.f)===w.k&&(kana(w.f)===w.r||w.r.includes('／')))return w.f;
  const p=w.k.match(/[ぁ-んァ-ヶー]+|[^ぁ-んァ-ヶー]+/g)||[],isK=s=>/^[ぁ-んァ-ヶー]/.test(s);
  const m=w.r.split(/[／/]/)[0].trim().match(new RegExp('^'+p.map(s=>isK(s)?s:'(.+?)').join('')+'$'));let i=1;
  return m?p.map(s=>isK(s)?s:`{${s}|${m[i++]}}`).join(''):`{${w.k}|${w.r}}`;
}
const wordHTML=w=>w.k?segs(w).split(/(\{.*?\})/).map(s=>{const m=s.match(/^\{(.*?)\|(.*?)\}$/);return m?`<span class="sg"><span>${esc(m[1])}</span><small>${esc(m[2])}</small></span>`:esc(s)}).join(''):esc(w.r);
const sent=w=>{const f=w.k&&segs(w);return ruby(f&&!f.includes('／')?w.s.split(`{${w.k}|${w.r}}`).join(f):w.s)};
function answerHTML(w){
  const p=P['w'+w.n]||{},qs=[...(w.q||[]),...(p.q||[])];
  return `<div class="w" lang="ja">${w.pre?`<i>〔${esc(w.pre)}〕</i>`:''}${wordHTML(w)}${w.suf?`<i>〈${esc(w.suf)}〉</i>`:''}</div>
  <div class="r"><span>${w.a.length?'<span class="muted">重音</span> '+w.a.map(a=>`<span class="acc">${+a}</span>`).join(''):'<span class="muted">重音未查到</span>'}</span></div>
  ${(w.ha||[]).some(x=>!w.a.includes(x))?`<p class="remark">備註：你查過這個字有不同的念法，書上寫的是 ${w.ha.map(x=>`<span class="acc">${+x}</span>`).join('')}</p>`:''}
  ${w.a.length&&w.as===1?'<div class="muted">重音只在一份資料查到</div>':''}
  <div class="m"><span class="pos">${esc(w.p)}</span>${esc(w.m)}</div>
  <div class="ex"><p lang="ja">${sent(w)}</p><p>${esc(w.z)}</p></div>
  ${w.rel||w.tip?`<div class="rel">${(w.rel||[]).map(r=>{const [a,b,...c]=r.split(' ');return `<p><b>${esc(a)}</b><span lang="ja">${ruby(b)}</span> ${esc(c.join(' '))}</p>`}).join('')}${w.tip?`<p>${ruby(w.tip)}</p>`:''}</div>`:''}
  <div class="tabs"><button type="button" data-tab="n" aria-expanded="false" class="${p.n?'has':''}">筆記</button><button type="button" data-tab="q" aria-expanded="false" class="${qs.length?'has':''}">名言</button></div>
  <div data-pane="n" hidden><textarea id="memo" data-w="${w.n}" placeholder="寫下你的延伸筆記，會自動儲存" aria-label="筆記">${esc(p.n)}</textarea></div>
  <div data-pane="q" hidden>${quotesHTML(w)}</div>
  <div class="corner">${w.n<1e4?'No. '+w.n+'　':''}${esc(topic(w.t))}</div>`;
}
function quotesHTML(w,more){
  const mine=P['w'+w.n]?.q||[];
  return (w.q||[]).map(q=>`<div class="quote"><p lang="ja">「${ruby(q.x)}」</p><div>${esc(q.z)}<span class="muted">（中譯由 Claude 翻譯）</span></div><div class="muted">原作台詞　<span lang="ja">${esc(q.who)}</span>，${esc(q.from)}，${esc(q.at)}</div></div>`).join('')
  +mine.map((q,i)=>`<div class="quote"><p lang="ja">「${ruby(q.x)}」</p><div class="muted">我加的　${esc([q.who,q.from].filter(Boolean).join('，'))} <button type="button" class="hint" data-delq="${i}" data-w="${w.n}">刪除</button></div></div>`).join('')
  +(w.q?.length?'':mine.length&&!more?`<button type="button" class="hint" data-moreq="${w.n}" style="margin-top:12px">再加一句</button>`:`<form class="form" data-addq="${w.n}"><input type="text" id="qx" placeholder="加入你喜歡的台詞（日文）" aria-label="台詞" lang="ja" required><input type="text" id="qwho" placeholder="角色" aria-label="角色"><input type="text" id="qfrom" placeholder="作品與集數" aria-label="作品與集數"><button class="btn">加入台詞</button></form>`);
}
const ASK={kana:'是什麼意思？',kanji:'怎麼唸？是什麼意思？',zh:'日文怎麼說？'};
function study(){
  view='study'; let el=$('.study'); if(!el){el=document.createElement('div');el.className='study';document.body.append(el)}
  if(Q.view)return viewing(el);
  if(Q.i>=Q.q.length)return finish(el);
  const it=Q.q[Q.i],w=by[it.n];
  if(!Q.open)it.t??=pick(w,st(w)?.g||(known(w)?types(w).length:1));
  const top=`<div class="top"><button type="button" data-a="quit">離開</button><div class="prog"><i style="width:${Q.i/Q.q.length*100}%"></i></div><button type="button" data-a="undo" ${Q.hist.length?'':'disabled style="opacity:.35"'}>上一步</button></div>`;
  const ring=RING;
  if(!Q.open){
    const q=it.t==='kana'?w.r:it.t==='kanji'?w.k:w.m;
    el.innerHTML=top+`<div class="card">${ring}<div class="q"><p class="muted">${ASK[it.t]}</p><div class="big" ${it.t==='zh'?'':'lang="ja"'}>${esc(q)}</div><button type="button" class="hint" data-a="hint">看例句提示</button></div><button type="button" class="sheet" data-a="open">翻開看答案<small>先在心裡回答</small></button></div>`;
  }else{
    const pl=Q.pl;
    el.innerHTML=top+`<div class="card">${ring}<div class="scr">${answerHTML(w)}</div></div><div class="acts">${['x','t','o'].map(k=>`<button type="button" data-a="rate" data-k="${k}">${MARK[k]}<b>${NAME[k]}</b><span>${k==='x'&&(Q.prac?!Q.fail[w.n]:!missed(st(w)))?'等一下再考一次':Q.prac||k!=='x'&&Q.ps.includes(w.n)?'只是練習':when(pl[k].c.due)}</span></button>`).join('')}</div>`;
  }
}
const RING='<svg class="ring" viewBox="0 0 46 66" aria-hidden="true"><circle cx="23" cy="46" r="8" fill="var(--bg)"/><path d="M23 46C5 40 5 6 23 6s18 34 0 40" fill="none" stroke="#8d8587" stroke-width="5"/><path d="M12 14c3-5 7-6 11-6" fill="none" stroke="#e9e4e5" stroke-width="2" stroke-linecap="round"/></svg>';
function hintText(w,t){
  if(t==='kana')return kana(w.s).replace(/[\[\]]/g,'');
  if(t==='kanji')return plain(w.s).replace(/[\[\]]/g,'');
  return w.s.includes('[')?plain(w.s).replace(/\[.*?\]/g,'＿＿＿'):plain(w.s).split(head(w)).join('＿＿＿');
}
function snap(){Q.hist.push({i:Q.i,q:Q.q.map(x=>({...x})),n:Q.q[Q.i].n,k:P['w'+Q.q[Q.i].n]?.k,s:JSON.stringify(P['w'+Q.q[Q.i].n]?.s??null),res:{...Q.res},fail:{...Q.fail},ps:Q.ps})}
const setS=(n,s)=>{const b={...P['w'+n]};if(s)b.s=s;else delete b.s;save('w'+n,b)};
function rate(k){
  const it=Q.q[Q.i],w=by[it.n],again=k==='x'&&(Q.prac?!Q.fail[w.n]:!missed(st(w))); snap();
  if(Q.prac){if(again)Q.fail[w.n]=1}else if(k==='x'||!Q.ps.includes(w.n)){setS(w.n,Q.pl[k]);Q.ps=Q.ps.filter(n=>n!==w.n)} Q.res[w.n]??=k; Q.seen.add(w.n);
  if(again)Q.q.splice(Math.min(Q.i+4,Q.q.length),0,{n:w.n});
  Q.i++;Q.open=0;study();
}
function act(a,el){
  if(a==='quit'){memoNow();const b=Q.back||'home';$('.study')?.remove();Q=null;go(b)}
  if(a==='prev'&&Q.i){memoNow();Q.i--;study()}
  if(a==='next'){memoNow();intro(Q.q[Q.i]);Q.i++;study()}
  if(a==='know'){memoNow();const n=Q.q[Q.i];if(!known(by[n])){save('w'+n,{...P['w'+n],k:1});toast('之後只會偶爾考你這個字')}Q.i++;study()}
  if(a==='testnow'){const l=Q.q.map(n=>by[n]).filter(w=>!known(w));const p=!!Q.back,b=Q.back;G.do='test';start(shuf(l),p,b)}
  if(a==='open'&&!Q.open){const it=Q.q[Q.i];Q.open=1;Q.pl=plan(by[it.n],it.t);const s=$('.sheet');s.classList.add('off');setTimeout(()=>Q?.open&&study(),matchMedia('(prefers-reduced-motion:reduce)').matches?0:160)}
  if(a==='hint'){const it=Q.q[Q.i];el.outerHTML=`<p class="hintx" lang="ja">${esc(hintText(by[it.n],it.t)).replace(/\n/g,'<br>')}</p>`}
  if(a==='rate'){memoNow();rate(el.dataset.k)}
  if(a==='undo'&&Q.hist.length){memoNow();const h=Q.hist.pop(),b={...P['w'+h.n]};if(h.k===undefined)delete b.k;else b.k=h.k;P['w'+h.n]=b;setS(h.n,JSON.parse(h.s));Object.assign(Q,{i:h.i,q:h.q,res:h.res,fail:h.fail,ps:h.ps,open:0});study()}
  if(a==='again'){Q=null;start();if(!Q){$('.study').remove();go('home')}}
}

/* ---------- 名言小遊戲：只用原作台詞或使用者自己加的台詞 ---------- */
const hitOf=(w,x)=>[w.k,w.r,w.p==='動'?head(w).slice(0,-1):''].find(y=>y&&y.length>(w.p==='動'?1:0)&&plain(x).includes(y));
// 挖空時連同注音一起遮住
const gapHTML=(x,h)=>{const i=x.indexOf('{'+h+'|'),G='<span class="gap">？</span>';if(i>=0){const j=x.indexOf('}',i)+1;return ruby(x.slice(0,i))+G+ruby(x.slice(j))}const p=x.includes(h)?x:plain(x),k=p.indexOf(h);return ruby(p.slice(0,k))+G+ruby(p.slice(k+h.length))};
function game(){
  const pool=[];
  for(const n of Q.seen){const w=by[n];
    for(const q of w.q||[]){pool.push({w,q,hit:q.h,kind:'gap'});if(q.o)pool.push({w,q,kind:'who'})}
    for(const q of P['w'+n]?.q||[]){const h=hitOf(w,q.x);if(h)pool.push({w,q,hit:h,kind:'gap'})}}
  return pool.length?shuf(pool)[0]:null;
}
function finish(el){
  if(Q.g===undefined)Q.g=game();
  const c=k=>Object.values(Q.res).filter(x=>x===k).length,more=!Q.prac&&(G.sc==='sec'?G.n&&secPick().all.some(w=>!again0(w)):choose().l.length);
  let g='';
  if(Q.g){const {w,q,hit,kind}=Q.g;
    Q.go??=kind==='gap'?shuf([hit,...shuf(W.filter(x=>x.p===w.p&&x.n!==w.n&&head(x)!==hit&&!plain(q.x).includes(head(x)))).slice(0,3).map(head)]):shuf([q.who,...q.o]);
    const right=kind==='gap'?hit:q.who;
    g=`<div class="panel"><h2>名言小遊戲　${kind==='gap'?'填回缺少的字':'這是誰說的？'}</h2><div class="quote"><p lang="ja">「${kind==='gap'&&!Q.ga?gapHTML(q.x,hit):ruby(q.x)}」</p><div class="muted">${esc([kind==='gap'||Q.ga?q.who:'',q.from,q.at].filter(Boolean).join('，'))}　${w.q?.includes(q)?'原作台詞':'我加的'}</div></div>
    <div class="opts" lang="ja">${Q.go.map((o,i)=>`<button type="button" data-opt="${i}" ${Q.ga?'disabled':''} class="${Q.ga?o===right?'ok':Q.ga===o?'no':'':''}">${esc(o)}</button>`).join('')}</div></div>`}
  else g=chatHTML();
  el.innerHTML=`<div class="top"><button type="button" data-a="quit">回首頁</button><span style="flex:1"></span><button type="button" data-a="undo">上一步</button></div><div style="flex:1;overflow:auto"><h1 style="margin-top:20px">這回合完成了</h1><div class="res">${['x','t','o'].map(k=>`<div>${MARK[k]}<b>${c(k)}</b>${NAME[k]}</div>`).join('')}</div>${g}</div><div class="acts one"><button type="button" data-a="${more?'again':'quit'}">${more?'再考一回合':Q.back?'回今天的練習':'回首頁'}</button></div>`;
}

/* ---------- 沒有合適的台詞時，動漫朋友傳來的訊息 ---------- */
let CH=[];
const iso=()=>{const d=new Date;return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
function nextChat(){if(!left())S={...S,seen:[]};const ok=CH.filter(c=>c.to>=iso()&&!(S.seen||[]).includes(c.id)),ns=new Set(Q.q.map(x=>x.n??x)),c=ok.find(c=>c.w?.some(n=>ns.has(n)))||ok.find(c=>!c.w)||ok[0]; // 先找用到這回合單字的訊息
  if(!c)return;Q.chat.push(c);save('settings',{...S,seen:[...(S.seen||[]),c.id]})}
const left=()=>CH.some(c=>c.to>=iso()&&!(S.seen||[]).includes(c.id));
function chatHTML(){
  if(!Q.chat){Q.chat=[];nextChat()}
  if(!Q.chat.length)return '';
  return `<div class="panel chat"><h2>動漫朋友傳來訊息</h2>${Q.chat.map((c,i)=>`<div class="bub"><p lang="ja">${ruby(c.x)}</p>${c.z?c.open?`<p class="zh">${esc(c.z)}</p>`:`<button type="button" class="tr" data-tr="${i}">看中文翻譯</button>`:''}${/^https:\/\//.test(c.u||'')?`<a href="${esc(c.u)}" target="_blank" rel="noopener">消息來源</a>`:''}</div>`).join('')}
  ${left()?'<button type="button" class="hint" data-chat="1">還有嗎？</button>':''}<p class="muted" style="margin-top:12px">這位朋友由 Claude 扮演，動漫消息會附上來源。</p></div>`;
}

/* ---------- 首頁 ---------- */
function home(){
  const {due}=stats();G.do||=due.length?'test':'view';
  main.innerHTML=`<h1>N3 單字</h1>${hintBar()}
  <div class="deck"><i></i><i></i>${RING}<div class="front">
  <div class="pick" role="group" aria-label="要做什麼"><button type="button" data-do="view" aria-pressed="${G.do==='view'}"><b>看單字</b><span>慢慢看，不考試</span></button><button type="button" data-do="test" aria-pressed="${G.do==='test'}"><b>考試</b><span>${due.length?due.length+' 個待考':'用 ✕ △ ○ 作答'}</span></button></div>
  <h2>範圍</h2><div class="pick three" role="group" aria-label="範圍">${[['day','今天的進度'],['sec','選章節'],['rand','隨機']].map(([k,n])=>`<button type="button" data-sc="${k}" aria-pressed="${G.sc===k}"><b>${n}</b></button>`).join('')}</div>
  ${G.sc==='sec'?secHTML():''}
  <div id="plan"></div></div></div>
  ${goalHTML()}`;
  planBox();
}
/* ---------- 進度 ---------- */
function prog(){
  const t0=today(),cnt=Array(7).fill(0),wk='日一二三四五六';
  for(const w of W){const s=st(w);if(!s||!on(w))continue;const d=s.c?Math.max(0,Math.round((dt(s.c.due)-t0)/DAY)):0;if(d<7)cnt[d]++}
  const mx=Math.max(...cnt,1);
  main.innerHTML=`<h1>進度</h1>
  <section class="panel"><h2>接下來 7 天要複習的單字</h2>${cnt.map((c,i)=>`<div class="bar"><span>${i?i===1?'明天':'星期'+wk[new Date(t0+i*DAY).getDay()]:'今天'}</span><span class="trk"><i style="width:${c/mx*100}%"></i></span><span>${c} 個</span></div>`).join('')}</section>
  ${unitsHTML()}`;
  main.querySelectorAll('.uch').forEach(x=>x.ontoggle=()=>x.open?UO.add(x.dataset.ch):UO.delete(x.dataset.ch));
}
let UO=null; // 進度頁展開的 Chapter
const chaps=()=>[...new Set(tkeys().map(k=>k.split('-')[0]))];
function unitsHTML(){
  UO??=new Set(uk().map(k=>k.split('-')[0]));
  const cnt=a=>{const c=[0,0,0];for(const w of a)c[level(w)]++;return c},all=cnt(W);
  const bar=(c,n)=>`<span class="trk two" role="img" aria-label="已經會 ${c[2]} 個，學過還不熟 ${c[1]} 個，共 ${n} 個"><i class="deep" style="width:${c[2]/n*100}%"></i><i class="mid" style="width:${c[1]/n*100}%"></i></span>`;
  return `<section class="panel units"><h2>各單元的進度</h2><p class="leg"><span><i class="deep"></i>已經會 ${all[2]}</span><span><i class="mid"></i>學過，還不熟 ${all[1]}</span><span><i></i>尚未學 ${all[0]}</span></p>
  ${chaps().map(c=>{const ks=tkeys().filter(k=>k.split('-')[0]===c),a=W.filter(w=>w.t.split('-')[0]===c),cn=T._cn?.[c]||{},hd=`<span class="cn">Chapter <b>${c}</b></span><span class="ct"><b lang="ja">${esc(cn.ja||'')}</b><small>${esc(cn.zh||'')}</small></span>`;
    if(!a.length)return `<div class="uno">${hd}<small>未收錄</small></div>`;
    const t=cnt(a);
    return `<details class="uch" data-ch="${c}" ${UO.has(c)?'open':''}><summary>${hd}<small>${t[2]+t[1]} / ${a.length}</small>${bar(t,a.length)}</summary>${ks.map(k=>{const b=a.filter(w=>w.t===k),u=cnt(b);return `<button type="button" class="ur" data-sec="${k}" ${b.length?'':'disabled'}><i class="no">${k}</i><span><b lang="ja">${esc(T[k].ja)}</b> <small>${esc(T[k].zh||'')}</small></span><small>${b.length?`${u[2]+u[1]} / ${b.length}`:'未收錄'}</small>${b.length?bar(u,b.length):''}</button>`}).join('')}</details>`}).join('')}</section>`;
}
function secHTML(){
  if(!G.ts.size)return '<button type="button" class="tocb" data-toc="1"><span>還沒選章節</span><b>選章節</b></button>';
  const {ks,k,all,n}=secPick(),c=[0,0,0];for(const w of W)if(inSc(w))c[level(w)]++;
  const m=all.length,ns=[10,20,30].filter(x=>x<m),q=G.do==='test';
  return `<button type="button" class="tocb" data-toc="1"><span>${esc(scName())}<small>已經會 ${c[2]}，不熟 ${c[1]}，還沒學 ${c[0]}</small></span><b>換章節</b></button>
  <h2>${q?'要考哪些單字':'要看哪些單字'}</h2><div class="kinds" role="radiogroup" aria-label="${q?'要考哪些單字':'要看哪些單字'}">${ks.map(x=>`<button type="button" role="radio" data-kind="${x.k}" aria-checked="${x.k===k}" ${x.l.length?'':'disabled'}><span class="rd"></span><span><b>${x.n}</b>${x.d?`<small>${x.d}</small>`:''}</span><b>${x.l.length} 個</b></button>`).join('')}</div>
  ${ns.length?`<h2>這次${q?'考':'看'}幾個</h2><div class="cnts" role="radiogroup" aria-label="這次幾個">${[...ns,0].map(x=>`<button type="button" role="radio" data-num="${x}" aria-checked="${x?n===x:n===m}">${x||'全部 '+m}</button>`).join('')}</div>`:''}`;
}
function planBox(){
  const {l,fresh,raw,over,all}=choose(),n=l.length,left=stats().fresh.length;let t,more='';
  if(G.sc==='sec'){
    t=!G.ts.size?'先選章節，可以一次選很多個。':G.do==='view'?`會看 ${n} 個單字。`:`${n===all.length?`這 ${n} 個全部都考`:`從 ${all.length} 個裡面考 ${n} 個`}，約 ${Math.max(1,Math.round(n*8/60))} 分鐘。中途離開，答過的也會留下。`;
  }else if(G.do==='view')t=n?fresh?`看 ${n} 個還沒學過的單字，看完再決定要不要考。`:`這個範圍都看過了，會再看一次這 ${n} 個單字。`:left?'今天的新單字都看完了。':'已收錄的單字都看過了，可以到「收錄」新增。';
  else t=n?raw?`這個範圍你還沒看過，會直接考 ${n} 個字。`:`考 ${n} 個${G.sc==='day'?'該複習的':'學過的'}單字，約 ${Math.max(1,Math.round(n*8/60))} 分鐘。`:over?(f=>f?`看過的單字今天都考過了，還有 ${f} 個沒看過，可以先看單字。`:'這個範圍的單字今天都考過了。')(W.filter(w=>inSc(w)&&!st(w)&&!known(w)).length):'現在沒有該複習的單字。可以先看單字，或選章節、隨機來考。';
  if(over)more='<button class="btn" type="button" id="allagain">還是要再考一次</button>';
  if(G.sc!=='sec'&&!n&&G.do==='view'&&left)more='<button class="btn" type="button" id="more">再多看 5 個新單字</button>';
  $('#plan').innerHTML=`<p>${t}</p><button class="btn pri" type="button" id="go" ${n?'':'disabled'}>${G.do==='view'?'開始看單字':'開始考試'}</button>${more}`;
}

/* ---------- 目錄：選章節 ---------- */
const secs=c=>uk().filter(k=>k.split('-')[0]===c); // 這一章已收錄的單元
function scName(){ // 整章都選就寫 Chapter 4，否則列出單元
  const full=[],part=[];
  for(const c of chaps()){const a=secs(c),s=a.filter(k=>G.ts.has(k));if(!s.length)continue;s.length===a.length&&a.length>1?full.push(c):part.push(...s)}
  const p=part.length>6?part.slice(0,5).join('、')+` 等 ${part.length} 個單元`:part.join('、');
  if(G.ts.size===1)return topic(part[0]);
  return [full.length?'Chapter '+full.join('、'):'',p].filter(Boolean).join('，加上 ');
}
function toc(){
  let el=$('.study'),y=el?.querySelector('.toc')?.scrollTop;if(!el){el=document.createElement('div');el.className='study';document.body.append(el)}
  const has=k=>G.ts.has(k),state=c=>{const a=secs(c),n=a.filter(has).length;return !n?'false':n===a.length?'true':'mixed'},n=W.filter(w=>has(w.t)).length;
  el.innerHTML=`<div class="top"><button type="button" id="tocx">返回</button><span style="flex:1"></span><button type="button" data-pick="" ${n?'':'disabled'}>全部取消</button></div>
  <p class="qh">直接選整個 Chapter</p><div class="qk">${chaps().map(c=>`<button type="button" role="checkbox" aria-checked="${state(c)}" data-pick="${c}" aria-label="Chapter ${c}" ${secs(c).length?'':'disabled'}>${c}</button>`).join('')}</div>
  <div class="toc">${chaps().map(c=>{
    const a=tkeys().filter(k=>k.split('-')[0]===c),m=W.filter(w=>w.t.split('-')[0]===c).length,cn=T._cn?.[c]||{};
    return `<section><button type="button" role="checkbox" class="tch" data-pick="${c}" ${m?'':'disabled'} aria-checked="${state(c)}"><i class="ck"></i><span class="cn">Chapter <b>${c}</b></span><span><b lang="ja">${esc(cn.ja||'')}</b><small>${esc(cn.zh||'')}</small></span><small>${m?m+' 個':'未收錄'}</small></button>${a.map(k=>{const b=W.filter(w=>w.t===k),u=b.filter(w=>level(w)===1).length;return `<button type="button" role="checkbox" class="tse" data-pick="${k}" ${b.length?'':'disabled'} aria-checked="${has(k)}"><i class="ck"></i><i class="no">${k}</i><span><b lang="ja">${esc(T[k].ja||topic(k))}</b> <small>${esc(T[k].zh||'')}</small></span><small>${b.length?`${b.length} 個${u?`<br>不熟 ${u}`:''}`:'未收錄'}</small></button>`}).join('')}</section>`}).join('')}</div>
  <div class="tocf"><span>${n?`已選 ${G.ts.size} 個單元<b>${n} 個單字</b>`:'還沒選章節'}</span><button type="button" class="btn pri" id="tocok" ${n?'':'disabled'}>選好了</button></div>`;
  if(y!==undefined)el.querySelector('.toc').scrollTop=y;else el.querySelector('.toc [aria-checked=true]')?.scrollIntoView({block:'center'});
}
function pickSec(v){
  if(!v)G.ts.clear();
  else if(v.includes('-'))G.ts.has(v)?G.ts.delete(v):G.ts.add(v);
  else{const a=secs(v),all=a.every(k=>G.ts.has(k));for(const k of a)all?G.ts.delete(k):G.ts.add(k)}
  G.n=0;toc();
  (v?$('.study').querySelector(`${document.activeElement?.closest?.('.qk')?'.qk':'.toc'} [data-pick="${v}"]`):null)?.focus({preventScroll:true});
}

/* ---------- 今天的練習 ---------- */
let LG='today';
function todayLog(){
  const t0=today(),r={x:[],t:[],o:[],look:[]};
  for(const w of W){const s=st(w);if(!s)continue;
    if(s.c?.last_review>=t0&&!s.m)r[lastX(s)>=t0?'x':s.l==='o'?'o':'t'].push(w);
    if(s.i>=t0&&!s.kn)r.look.push(w)}
  return r;
}
function log(){
  const t=todayLog(),wk=W.filter(weak),row=w=>`<button type="button" class="li two" data-see="${w.n}"><span><b lang="ja">${esc(head(w))}</b><small lang="ja">${w.k?esc(w.r):''}</small><br><small>${esc(w.m)}</small></span><small class="d">${status(w)}</small></button>`;
  const btn=k=>`<div class="row"><button type="button" class="btn" data-log="view-${k}">再看一次</button><button type="button" class="btn pri" data-log="test-${k}">再考一次</button></div>`;
  const sec=(k,mark,name,l)=>l.length?`<section class="panel grp"><h2>${mark}<span>${name}</span><span>${l.length} 個</span></h2>${btn(k)}<div>${l.map(row).join('')}</div></section>`:'';
  main.innerHTML=`<h1>練習紀錄</h1><div class="pick" style="margin-top:16px" role="group" aria-label="範圍"><button type="button" class="sm" data-log="today" aria-pressed="${LG==='today'}"><b>今天</b></button><button type="button" class="sm" data-log="weak" aria-pressed="${LG==='weak'}"><b>所有不熟的字</b></button></div>
  <p class="muted" style="margin-top:12px">${LG==='today'?'按過 ✕ 的字，就算後來答對，今天也會留在「想不起來」。':'按過 ✕ 的字會留在這裡，直到之後的日子答對為止。'}在這裡再考只是練習，不會改變原本的複習時間。</p>
  ${LG==='weak'?sec('x',MARK.x,'還不熟',wk)||'<p class="panel">目前沒有不熟的字。</p>':sec('x',MARK.x,'想不起來',t.x)+sec('t',MARK.t,'普通',t.t)+sec('o',MARK.o,'熟悉',t.o)+sec('look','','今天看的新單字',t.look)||'<p class="panel">今天還沒有練習。回「首頁」選看單字或考試，做完就會出現在這裡。</p>'}`;
}

/* ---------- 單字列表 ---------- */
let L={q:'',t:'',f:'',max:200};
const status=w=>{const s=st(w),c=cur(w);return !s?c?'○ 已經會':'尚未學':c==='seen'?'還沒考':SYM[c]+' '+(isDue(s)?'待複習':when(s.c.due))};
const hits=()=>W.filter(w=>(!L.t||w.t===L.t)&&(!L.q||[w.k,w.r,w.m,w.n,P['w'+w.n]?.n].join(' ').includes(L.q))&&(!L.f||(['o','t','x','seen'].includes(L.f)?cur(w)===L.f:L.f==='new'?cur(w)==='':L.f==='note'?P['w'+w.n]?.n:L.f==='weak'?st(w)?.l==='x'||st(w)?.c?.lapses>1:w.q||P['w'+w.n]?.q?.length)));
function list(){
  main.innerHTML=`<h1>單字</h1><div class="flt"><input type="search" id="lq" placeholder="搜尋單字、讀音、意思、編號" aria-label="搜尋" value="${esc(L.q)}"><select id="lt" aria-label="章節"><option value="">所有章節</option>${chaps().map(c=>`<optgroup label="Chapter ${c} ${esc(T._cn?.[c]?.ja||'')}">${tkeys().filter(k=>k.split('-')[0]===c).map(k=>`<option value="${k}" ${L.t===k?'selected':''} ${W.some(w=>w.t===k)?'':'disabled'}>${k} ${esc(T[k].ja)}</option>`).join('')}</optgroup>`).join('')}</select><select id="lf" aria-label="篩選">${[['','全部'],['o','○ 已經會'],['t','△ 普通'],['x','✕ 想不起來'],['seen','看過，還沒考'],['new','尚未學'],['note','有筆記'],['quote','有名言']].map(([v,n])=>`<option value="${v}" ${L.f===v?'selected':''}>${n}</option>`).join('')}</select></div><div class="panel" id="rows"></div>`;
  rows();
}
function rows(){const a=hits();$('#rows').innerHTML=a.slice(0,L.max).map(w=>`<button type="button" class="li" data-see="${w.n}"><small>${no(w.n)}</small><span><b lang="ja">${esc(head(w))}</b><small lang="ja">${w.k?esc(w.r):''}</small><br><small>${esc(w.m)}</small></span><small class="d">${status(w)}</small></button>`).join('')+(a.length>L.max?'<button class="btn" type="button" id="lmore" style="width:100%;margin-top:12px">顯示更多</button>':'')||'<p>沒有符合的單字，換個關鍵字或篩選試試。</p>'}
addEventListener('claude:export',e=>$('#rows')&&e.detail.setRows('#rows',W.map(w=>({編號:w.n,單字:head(w),讀音:w.r,重音:w.a.join(','),意思:w.m,狀態:status(w),筆記:P['w'+w.n]?.n||''}))));
let SEE=null; // 正在翻的單字：l 是列表順序
function see(n,l){
  n=+n;l??=[n];SEE={l,i:Math.max(0,l.indexOf(n))};
  const w=by[n],c=cur(w),i=SEE.i;let el=$('.study');if(!el){el=document.createElement('div');el.className='study';document.body.append(el)}
  el.innerHTML=`<div class="top"><button type="button" id="shut">返回</button><span class="pos2">${l.length>1?`${i+1} / ${l.length}`:''}</span>${col?`<button type="button" data-edit="${n}">修改</button>`:'<span style="width:44px"></span>'}</div>
  <div class="stat" role="group" aria-label="狀態"><span>狀態：${c==='seen'?'<small>看過，還沒考</small>':''}</span>${['o','t','x'].map(k=>`<button type="button" data-st="${k}" aria-pressed="${c===k}" aria-label="${NAME[k]}">${MARK[k]}</button>`).join('')}<button type="button" data-st="" aria-pressed="${c===''}">尚未學</button></div>
  <div class="card" data-sw="see">${RING}<div class="scr">${answerHTML(w)}</div></div>${l.length>1?`<div class="acts pn"><button type="button" data-mv="-1" ${i?'':'disabled'}>上一個</button><button type="button" data-mv="1" ${i<l.length-1?'':'disabled'}>下一個</button></div>`:''}`;
}
const canMove=d=>Q?.view?d>0?Q.i<Q.q.length:Q.i>0:SEE&&!Q&&SEE.l[SEE.i+d]!==undefined;
function move(d){if(!canMove(d))return;memoNow();if(Q?.view)act(d>0?'next':'prev');else see(SEE.l[SEE.i+d],SEE.l)}
/* 左右滑動翻卡片：往左滑是下一個，往右滑是上一個 */
{
  let t=null;const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  document.addEventListener('touchstart',e=>{t=null;const c=e.target.closest?.('.card[data-sw]');if(!c||e.touches.length>1||e.target.closest('textarea,input'))return;const p=e.touches[0];if(p.clientX<18)return;t={c,x:p.clientX,y:p.clientY,at:e.timeStamp,d:0}},{passive:true});
  document.addEventListener('touchmove',e=>{if(!t)return;const p=e.touches[0],dx=p.clientX-t.x,dy=p.clientY-t.y;
    if(!t.h){if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){t=null;return}if(Math.abs(dx)<10)return;t.h=1}
    if(e.cancelable)e.preventDefault();t.d=canMove(dx<0?1:-1)?dx:dx/4;t.c.style.transition='none';t.c.style.translate=t.d+'px'},{passive:false});
  const end=e=>{if(!t?.h){t=null;return}const {c,d,at}=t,dir=d<0?1:-1,ok=e.type==='touchend'&&canMove(dir)&&(Math.abs(d)>80||Math.abs(d)>30&&e.timeStamp-at<250);t=null;
    c.style.transition=calm()?'none':'translate .15s ease-out';
    if(!ok){c.style.translate='0px';return}
    c.style.translate=-dir*110+'%';
    setTimeout(()=>{if(!c.isConnected)return;move(dir);const k=$('.card[data-sw]');if(k&&!calm()){k.style.transition='none';k.style.translate=dir*40+'%';k.offsetWidth;k.style.transition='translate .16s ease-out';k.style.translate='0px'}},calm()?0:140)};
  document.addEventListener('touchend',end);document.addEventListener('touchcancel',end);
  document.addEventListener('keydown',e=>{if(Q||!SEE||!$('.card[data-sw=see]')||/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1);if(e.key==='Escape')$('#shut')?.click()});
}

/* ---------- 收錄：查詢進度、用照片新增、修改單字 ---------- */
let BASE=[],BT={},BQ='';
function rebuild(){BASE=PACK?.words||[];BT=PACK?.topics||{};CH=PACK?.chat||[];T=BT;W=BASE.filter(w=>!T[w.t]?.x).sort((a,b)=>a.n-b.n);by={};for(const w of W)by[w.n]=w}
function book(){
  main.innerHTML=`<h1>收錄</h1><div class="panel"><div class="nums one"><div><b>${W.length}</b>已收錄的單字</div></div>
  <input type="search" id="bq" placeholder="編號、單字或標題，例如 120" aria-label="查詢收錄狀況" value="${esc(BQ)}"><div id="bres"></div></div>
  <div class="panel"><h2>加入新單字</h2><p class="muted">匯入新的單字檔，新單字會加進來，原本的進度和筆記都會保留。${PACK?.made?'目前的單字檔日期：'+esc(PACK.made):''}</p>${FILE('匯入單字檔')}</div>`;
  bres();
}
function bres(){
  const el=$('#bres');if(!el)return;if(!BQ){el.innerHTML='';return}
  if(/^\d+$/.test(BQ)){const w=by[BQ];el.innerHTML=w?`<p class="found"><b>No. ${w.n} 已收錄</b></p><button type="button" class="sec" data-see="${w.n}"><span><b lang="ja">${esc(head(w))}</b><small>${esc(w.m)}</small></span><small>${esc(topic(w.t))}</small></button>`:`<p class="found"><b>No. ${esc(BQ)} 還沒收錄</b></p>`;return}
  const q=BQ.toLowerCase(),s=tkeys().filter(k=>(topic(k)+(T[k].zh||'')).toLowerCase().includes(q)),w=W.filter(w=>[w.k,w.r,w.m].join(' ').includes(BQ));
  el.innerHTML=s.map(k=>{const c=W.filter(w=>w.t===k).length;return `<button type="button" class="sec" data-sec="${k}"><span><b>${esc(topic(k))}</b></span><small>${c?'已收錄 '+c+' 個':'還沒收錄'+(T[k].p?'，第 '+T[k].p[0]+' 頁起':'')}</small></button>`}).join('')+w.slice(0,20).map(w=>`<button type="button" class="sec" data-see="${w.n}"><span><b lang="ja">${esc(head(w))}</b><small>${esc(w.m)}</small></span><small>No. ${w.n}</small></button>`).join('')||'<p class="found"><b>沒有找到，可能還沒收錄。</b></p>';
}
const bal=s=>(s.match(/\{/g)||[]).length===(s.match(/\{[^{}|]+\|[^{}|]*\}/g)||[]).length&&(s.match(/\[/g)||[]).length===(s.match(/\]/g)||[]).length;
/* 修改一個字 */
let ED=null;
function edit(o){
  ED=o;const w=o.w;let el=$('.study');if(!el){el=document.createElement('div');el.className='study';document.body.append(el)}
  const f=(id,l,v,ja,big)=>`<label for="e_${id}">${l}${big?`<textarea id="e_${id}" ${ja?'lang="ja"':''}>${esc(v)}</textarea>`:`<input type="text" id="e_${id}" ${ja?'lang="ja"':''} value="${esc(v)}">`}</label>`;
  el.innerHTML=`<div class="top"><button type="button" data-book="edx">取消</button><span style="flex:1"></span><b>${w.n<1e4?'No. '+w.n:'補充'}</b></div><div class="card"><form class="scr eform" id="eform">
  ${f('k','漢字寫法（沒有漢字就留空）',w.k,1)}${f('r','讀音',w.r,1)}${f('a','重音數字，多種用逗號分開',(w.a||[]).join(','))}${f('p','詞性',w.p)}${f('m','中文意思',w.m)}${f('s','例句',w.s,1,1)}<p class="muted">例句寫法：{漢字|かな} 會變成注音，單字本身用 [ ] 包起來。</p>${f('z','例句中譯',w.z,0,1)}${f('t','單元，例如 1-1',o.t||'')}
  <button class="btn pri">儲存</button></form></div>`;
}
async function edSave(){
  const v=k=>$('#e_'+k).value.trim(),t=v('t').replace(/\s/g,''),s=v('s');
  if(!/^[1-9]\d*-[1-9]\d*$/.test(t))return toast('單元請寫成 1-1 這樣的格式');if(!v('r')||!v('m'))return toast('讀音和意思不能空白');if(!bal(s))return toast('例句的 { | } 或 [ ] 沒有成對');
  const w={...ED.w,k:v('k'),r:v('r'),a:v('a').split(/[,，、\s]+/).filter(x=>/^\d+$/.test(x)).map(Number),p:v('p')||'名',m:v('m'),s,z:v('z')};delete w.as;
  w.t=t;w.ed=1;PACK={...PACK,words:[...PACK.words.filter(x=>x.n!==w.n),w]};
  try{await put('kv',[['pack',PACK]]);rebuild();toast('已儲存');see(w.n,SEE?.l)}catch{fail()}
}
function bookClick(b,d){
  if(d.edit)edit({w:by[d.edit],t:by[d.edit].t});
  else if(d.sec){L={...L,q:'',t:d.sec,f:''};go('list')}
  else if(d.book==='edx')see(ED.w.n,SEE?.l);
  else return false;
  return true;
}
document.addEventListener('submit',e=>{if(e.target.id==='eform'){e.preventDefault();edSave()}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='bq'){BQ=t.value.trim();bres()}});

/* ---------- 匯入與備份 ---------- */
const FILE=t=>`<label class="btn pri file">${t}<input type="file" class="imp" accept=".json,application/json"></label>`;
const phone=/iPhone|iPad|iPod/.test(navigator.userAgent), app=navigator.standalone===true||matchMedia('(display-mode:standalone)').matches;
const HOW='<ol class="how"><li>按 Safari 下方的「分享」按鈕</li><li>選「加入主畫面」，再按「加入」</li><li>從主畫面的圖示打開，在那裡匯入單字</li></ol>';
function hintBar(){
  if(phone&&!app)return `<div class="panel"><h2>請從主畫面的圖示使用</h2><p>在 Safari 裡的進度，和主畫面圖示裡的進度是分開的，而且可能會被系統清掉。</p>${HOW}</div>`;
  const n=Object.values(P).filter(p=>p.s||p.n||p.q).length,old=Date.now()-(S.bk||S.t0||Date.now())>7*DAY;
  return n&&old?`<div class="panel bk"><span>${S.bk?'超過 7 天沒有備份了':'還沒有備份過進度'}</span><button type="button" class="btn" data-bk="1">匯出備份</button></div>`:'';
}
function empty(){
  document.querySelector('nav').hidden=true;
  main.innerHTML=`<h1>日文單字卡</h1><div class="deck"><i></i><i></i>${RING}<div class="front">${phone&&!app?`<h2>先加入主畫面</h2>${HOW}<p class="muted">一定要從圖示打開後再匯入，進度才會好好留著。</p>`:`<h2>還沒有單字</h2><p style="margin:10px 0 4px">選擇單字檔（japanese-words.json），匯入一次就好。</p>${FILE('匯入單字')}<p class="muted" style="margin-top:14px">檔案只會存在這支手機裡，不會上傳到任何地方。</p>`}</div></div>`;
}
async function importFile(f){
  let x;try{x=JSON.parse(await f.text())}catch{return toast('讀不了這個檔案，請確認選的是單字檔或備份檔',5e3)}
  if(Array.isArray(x?.words)&&x.topics){ // 單字檔
    const ok=x.words.filter(w=>w&&w.n>0&&typeof w.r==='string'&&typeof w.m==='string'&&typeof w.s==='string'&&typeof w.t==='string'&&Array.isArray(w.a));
    if(!ok.length)return toast('這個單字檔裡沒有單字',5e3);
    const m={},had=W.length;for(const w of PACK?.words||[])m[w.n]=w;for(const w of ok)if(!m[w.n]?.ed)m[w.n]=w; // 自己改過的字不覆蓋
    const next={type:'tango-words',made:String(x.made||''),topics:x.topics,chat:Array.isArray(x.chat)?x.chat:[],words:Object.values(m)};
    try{await put('kv',[['pack',next]])}catch{return fail()}
    PACK=next;rebuild();if(!S.t0)save('settings',{...S,t0:Date.now()});navigator.storage?.persist?.().catch(()=>{});
    document.querySelector('nav').hidden=false;go('home');toast(had?`已匯入，新增 ${W.length-had} 個單字，共 ${W.length} 個`:`已匯入 ${W.length} 個單字`,5e3);
  }else if(x?.words&&typeof x.words==='object'){ // 備份檔
    if(!PACK)return toast('這是備份檔。請先匯入單字檔，再匯入備份',5e3);
    IMP=x;go('set');$('#impask').innerHTML=`<p style="margin-top:12px">備份裡有 ${Object.keys(x.words).length} 個單字的紀錄，會蓋過手機上相同單字的紀錄。</p><button class="btn pri" type="button" id="impgo" style="margin-top:8px">確定匯入</button>`;$('#impask').scrollIntoView({block:'center'});
  }else toast('這不是單字檔或備份檔',5e3);
}
async function backup(){
  const {u,...s}=S,d=iso(),txt=JSON.stringify({type:'tango-backup',v:1,made:d,settings:s,words:P}),name=`japanese-backup-${d}.json`;
  const done=()=>{save('settings',{...S,bk:Date.now()});toast('備份檔已匯出');if(view==='home'&&!$('.study'))home()};
  const f=new File([txt],name,{type:'application/json'});
  if(phone&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return done()}catch(e){if(e.name==='AbortError')return toast('沒有匯出備份')}}
  const l=document.createElement('a');l.href=URL.createObjectURL(f);l.download=name;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),6e4);done();
}

/* ---------- 設定 ---------- */
function sett(){
  main.innerHTML=`<h1>設定</h1><div class="panel set"><label for="s1">每天幾個新單字<input type="number" id="s1" min="0" max="100" inputmode="numeric" value="${S.perDay}"></label><label for="s2">一回合幾張<select id="s2">${[5,10,15,20].map(n=>`<option ${n===S.round?'selected':''}>${n}</option>`).join('')}</select></label><label for="s3">新單字的順序<select id="s3"><option value="book">照書的順序</option><option value="rand" ${S.order==='rand'?'selected':''}>隨機</option></select></label><p class="muted">新單字越多，之後每天要複習的就越多。覺得太多時，把新單字調成 0，先把複習消化完。</p></div>
  <div class="panel"><h2>備份</h2><p class="muted">進度只存在這支手機裡。建議每週匯出一次，存到 iCloud 雲碟或傳到電腦。${S.bk?'上次備份：'+new Date(S.bk).toLocaleDateString('zh-TW'):'還沒有備份過。'}</p><div class="row"><button class="btn pri" type="button" data-bk="1">匯出備份</button><label class="btn file" style="margin:0">匯入備份<input type="file" class="imp" accept=".json,application/json"></label></div><div id="impask"></div></div>
  <div class="panel"><h2>資料來源</h2><p class="muted">重音資料來自 <a href="https://github.com/mifunetoshiro/kanjium" target="_blank" rel="noopener">Kanjium</a>（CC BY-SA 4.0，已整理成只含數字的格式）。複習排程使用 ts-fsrs。</p></div>
  <div class="panel"><h2>電腦鍵盤</h2><p>看單字時，空白鍵或 → 是下一個，← 是上一個。考試時，空白鍵翻開，1 是 ✕，2 是 △，3 是 ○。Z 回上一步。</p></div>`;
}

/* ---------- 操作 ---------- */
let tm;function toast(t,ms=2500,undo){const n=$('#note');n.textContent=t;if(undo){const b=document.createElement('button');b.type='button';b.textContent='復原';b.onclick=()=>{n.hidden=true;undo()};n.append(b)}n.hidden=false;clearTimeout(tm);tm=setTimeout(()=>n.hidden=true,ms)}
const refresh=()=>({home,list:rows,prog,book,log,set:sett})[view]();
function go(v){view=v;document.querySelectorAll('nav button').forEach(b=>b.dataset.go===(v==='log'?'home':v)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));({home,list,prog,book,log,set:sett})[v]();scrollTo(0,0)}
let mt;function memoNow(){clearTimeout(mt);const m=$('#memo');if(!m)return;const id='w'+m.dataset.w,v=m.value;if(v===(P[id]?.n||''))return;const b={...P[id]};if(v.trim())b.n=v;else delete b.n;save(id,b);document.querySelector('[data-tab=n]')?.classList.toggle('has',!!v.trim())}
addEventListener('pagehide',memoNow);document.addEventListener('visibilitychange',()=>{if(document.hidden)memoNow();else if(ready&&view==='home')home()});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!ready)return;const d=b.dataset;
  if(d.go)go(d.go);
  else if(d.a)act(d.a,b);
  else if(d.do){G.do=d.do;home()}
  else if(d.sc){G.sc=d.sc;home();if(d.sc==='sec'&&!G.ts.size)toc()}
  else if(d.kind){G[G.do]=d.kind;G.n=0;home()}
  else if(d.num!==undefined){G.n=+d.num;home()}
  else if(d.toc)toc();
  else if(d.pick!==undefined)pickSec(d.pick);
  else if(b.id==='tocx'||b.id==='tocok'){$('.study').remove();home()}
  else if(d.log){if(d.log==='open')go('log');else if(d.log==='today'||d.log==='weak'){LG=d.log;log()}else{const [m,k]=d.log.split('-'),t=todayLog(),l=LG==='weak'?W.filter(weak):t[k];G.do=m;start(m==='test'?shuf(l):l,1,'log')}}
  else if(b.id==='go')start();
  else if(b.id==='allagain'){G.all=1;start()}
  else if(b.id==='more'){extra+=5;home()}
  else if(b.id==='lmore'){L.max+=200;rows()}
  else if(d.see)see(d.see,view==='list'?hits().map(w=>w.n):[...new Set([...main.querySelectorAll('[data-see]')].map(x=>+x.dataset.see))]);
  else if(d.st!==undefined){memoNow();const n=SEE.l[SEE.i],l=SEE.l;setStatus(n,d.st);see(n,l)}
  else if(d.mv)move(+d.mv);
  else if(b.id==='shut'){memoNow();const n=SEE?.l[SEE.i];SEE=null;$('.study').remove();if(view==='list'){const i=hits().findIndex(w=>w.n===n);if(i>=L.max)L.max=Math.ceil((i+1)/200)*200}refresh();main.querySelector(`[data-see="${n}"]`)?.scrollIntoView({block:'center'})}
  else if(d.chat==='1'){nextChat();finish($('.study'))}
  else if(bookClick(b,d)){}
  else if(d.tab){const p=document.querySelector(`[data-pane=${d.tab}]`);p.hidden=!p.hidden;b.setAttribute('aria-expanded',!p.hidden);if(!p.hidden)p.scrollIntoView({block:'nearest'})}
  else if(d.moreq)b.closest('[data-pane]').innerHTML=quotesHTML(by[d.moreq],1);
  else if(d.delq){const id='w'+d.w,c={...P[id],q:P[id].q.filter((_,i)=>i!=d.delq)};if(!c.q.length)delete c.q;save(id,c);b.closest('[data-pane]').innerHTML=quotesHTML(by[d.w])}
  else if(d.opt){Q.ga=Q.go[d.opt];finish($('.study'))}
  else if(d.bk)backup();
  else if(b.id==='impgo'&&IMP){const x=IMP;IMP=null;const l=Object.entries(x.words).filter(([i,v])=>/^w\d+$/.test(i)&&v&&typeof v==='object');for(const [i,v] of l)P[i]=v;S={...S,...x.settings,u:Date.now()};Promise.all([put('p',l),put('kv',[['settings',S]])]).then(()=>{go('set');toast('已匯入備份')}).catch(fail)}
});
let IMP=null;
document.addEventListener('submit',e=>{const f=e.target;if(!f.dataset.addq)return;e.preventDefault();const id='w'+f.dataset.addq,x=$('#qx').value.trim().replace(/^「|」$/g,'');if(!x)return;save(id,{...P[id],q:[...(P[id]?.q||[]),{x,who:$('#qwho').value.trim(),from:$('#qfrom').value.trim()}]});toast(hitOf(by[f.dataset.addq],x)?'已儲存，之後考到這個字會用這句出填空題':'已儲存。句子裡沒有找到這個單字，所以只會顯示，不會拿來出題',5e3);document.querySelector('[data-tab=q]').classList.add('has');f.parentNode.innerHTML=quotesHTML(by[f.dataset.addq])});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='memo'){clearTimeout(mt);mt=setTimeout(memoNow,700)}if(t.id==='lq'){L.q=t.value.trim();rows()}});
document.addEventListener('change',async e=>{const t=e.target,b={...S};
  if(t.classList.contains('imp')){const f=t.files[0];t.value='';if(f)importFile(f);return}
  if(t.id==='lt'){L.t=t.value;return rows()} if(t.id==='lf'){L.f=t.value;return rows()}
  if(t.id==='s1')t.value=b.perDay=Math.max(0,Math.min(100,Math.round(+t.value||0)));
  else if(t.id==='s2')b.round=+t.value; else if(t.id==='s3')b.order=t.value;
  else return;
  save('settings',b);toast('已儲存')});
document.addEventListener('keydown',e=>{if(!Q||/INPUT|TEXTAREA/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.repeat)return;const k=e.key;
  if(k===' '||k==='Enter'){if(e.target.closest?.('.tabs,.opts,.top,.hint'))return;const b=$('.sheet')||$('[data-a=next]')||$('.acts.one button');if(b){e.preventDefault();b.click()}else if(Q.open)e.preventDefault()}
  else if(Q.view&&/^Arrow(Left|Right)$/.test(k))$(`[data-a=${k==='ArrowLeft'?'prev':'next'}]`)?.click();
  else if(Q.open&&'123'.includes(k))$(`[data-k=${'xto'[k-1]}]`)?.click();
  else if(k.toLowerCase()==='z')$('[data-a=undo]')?.click()});

/* ---------- 啟動 ---------- */
(async()=>{
  try{IDB=await openDB();const [kv,p]=await Promise.all([all('kv'),all('p')]);PACK=kv.pack||null;S={...S,...kv.settings};P=p}
  catch{$('#boot').textContent='這個瀏覽器不能儲存資料。請關閉私密瀏覽，再重新打開。';return}
  rebuild();ready=true;PACK?go('home'):empty();
  if('serviceWorker' in navigator){
    const old=navigator.serviceWorker.controller; // 有新版時，在首頁就自動換成新版
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(old&&view==='home'&&!$('.study')&&!$('#impask *'))location.reload()});
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
})();
}
