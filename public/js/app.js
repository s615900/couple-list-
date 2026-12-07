'use strict';
{
// ===== 分類設定（名稱要和 Ragic「分類」欄位的選項一模一樣）=====
const CATS=['運動','吃美食','哪裡玩','去看展覽','電影演唱會','學新東西','出國旅行','挑戰冒險','在家約會','紀念日','買給彼此','登山','大百岳','小百岳'];
const GROUPS=[{n:'動起來',c:[0,11,12,13,7]},{n:'吃喝玩樂',c:[1,2,6]},{n:'藝文娛樂',c:[3,4,5]},{n:'兩人時光',c:[8,9,10]}];
const PK=[12,13]; // 大百岳、小百岳：不放進清單的「全部」
const ICON=['🏃','🍜','🎡','🖼️','🎬','📚','✈️','🪂','🏠','🎉','🎁','🥾','⛰️','🌲']; // 順序同 CATS

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color=c=>`var(--c${c})`;
const catIdx=name=>CATS.indexOf(name);
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PEN=svg('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),TRASH=svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5');
// 只有 http／https 才做成可點的連結
const link=u=>{if(!/^https?:\/\//i.test(u||''))return'';let host='';try{host=new URL(u).hostname.replace(/^www\./,'')}catch(e){return''}
  return `<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener noreferrer">🔗 ${esc(host)}</a>`};
const opts=s=>GROUPS.map(g=>`<optgroup label="${g.n}">${g.c.map(i=>`<option value="${i}"${i===s?' selected':''}>${CATS[i]}</option>`).join('')}</optgroup>`).join('');

let me=null,items=[],people={},cat=-1,tab='home',editing=null,undoItem=null,tTimer=null;
try{const v=JSON.parse(localStorage.getItem('cl-view')||'{}');cat=v.cat??-1;}catch(e){} // 每次打開都從首頁開始

// ===== API =====
async function api(path,opt={}){
  const r=await fetch('/api/'+path,{...opt,headers:{'Content-Type':'application/json',...(opt.headers||{})},credentials:'same-origin'});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){showLogin();throw new Error('請先登入')}
  if(!r.ok)throw new Error(j.error||'伺服器錯誤');
  return j;
}
const status=t=>{$('status').textContent=t};

async function load(quiet){
  if(!quiet)status('讀取中…');
  try{const j=await api('items');people=j.people||{};items=j.items.map(x=>({...x,cat:catIdx(x.cat)}));status('');render()}
  catch(e){status(e.message)}
}

// ===== 登入 =====
function showLogin(){$('app').hidden=true;$('login').hidden=false}
function showApp(){$('login').hidden=true;$('app').hidden=false}
let account={};
function setMe(j){
  me=j.user;account=j;
  $('nick').value=me;$('hello').textContent=me;$('email').textContent=j.email;$('initial').textContent=[...me][0]||'';
  $('pic').hidden=!j.picture;if(j.picture)$('pic').src=j.picture;
  $('resetPic').hidden=!j.custom;
}
$('pic').addEventListener('error',()=>{$('pic').hidden=true});
async function saveMe(body,msg){
  status('儲存中…');
  try{setMe(await api('me',{method:'POST',body:JSON.stringify(body)}));status(msg);toast(msg);render()}catch(err){status(err.message);toast('沒有存成功：'+err.message)}
}
$('nameForm').addEventListener('submit',e=>{e.preventDefault();const name=$('nick').value.trim();if(name)saveMe({name},'名稱已更新')});
// 照片：在手機上先裁成正方形、縮到 200px 再上傳
async function shrink(file){
  const img=new Image(),url=URL.createObjectURL(file);
  try{
    img.src=url;await img.decode();
    const cv=document.createElement('canvas'),s=Math.min(img.naturalWidth,img.naturalHeight);cv.width=cv.height=200;
    cv.getContext('2d').drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,0,0,200,200);
    return cv.toDataURL('image/jpeg',.8);
  }finally{URL.revokeObjectURL(url)}
}
$('pick').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  let avatar;try{avatar=await shrink(f)}catch(e){toast('這張照片讀不出來，請換一張 JPG 或 PNG');return}
  saveMe({avatar},'照片已更新');
});
$('resetPic').addEventListener('click',()=>saveMe({avatar:''},'已改回 Google 照片'));
let pick=null,rolling=false; // 首頁抽到的項目編號
const count=i=>{const a=items.filter(x=>x.cat===i);return{all:a.length,done:a.filter(x=>x.done).length}};
const anyOf=a=>a[Math.floor(Math.random()*a.length)];
// 抽籤：先抽分類、再抽該分類裡未完成的一項，百岳有 200 座才不會每次都抽到山
function suggest(){
  const todo=items.filter(x=>!x.done&&x.cat>=0&&x.id!==pick);
  if(!todo.length)return;
  const c=anyOf([...new Set(todo.map(x=>x.cat))]);
  pick=anyOf(todo.filter(x=>x.cat===c)).id;
}
// 開獎前讓籤滾動一下
function roll(){
  const todo=items.filter(x=>!x.done&&x.cat>=0),el=$('today').querySelector('b');
  if(rolling||!el)return;
  const finish=()=>{rolling=false;suggest();renderHome();$('today').querySelector('b')?.classList.add('pop')};
  if(todo.length<2||matchMedia('(prefers-reduced-motion:reduce)').matches){finish();return}
  rolling=true;$('today').classList.add('rolling');let n=0;
  const t=setInterval(()=>{const x=anyOf(todo);el.textContent=`${ICON[x.cat]} ${x.title}`;
    if(++n>=12){clearInterval(t);$('today').classList.remove('rolling');finish()}},70);
}
function renderHome(){
  const done=items.filter(x=>x.done).length,pct=items.length?Math.round(done/items.length*100):0;
  $('ring').style.setProperty('--p',pct);$('pct').textContent=pct+'%';
  $('greet').textContent=me?`嗨，${me}`:'';
  $('total').textContent=`一起完成 ${done} 件事`;
  $('left').textContent=done?`還有 ${items.length-done} 件等著我們`:'從第一件開始吧！';
  let x=items.find(i=>i.id===pick&&!i.done);if(!x){suggest();x=items.find(i=>i.id===pick&&!i.done)}
  $('today').hidden=!x;
  if(x)$('today').innerHTML=`<small>🎲 抽籤：今天要不要…</small><b>${ICON[x.cat]||'✨'} ${esc(x.title)}</b><span>${esc(x.note||CATS[x.cat])}</span>${link(x.url)}
    <div><button data-a="again">🎲 換一個</button><button data-c="${x.cat}">去看看</button></div>`;
  $('peaks').innerHTML=PK.map(i=>{const c=count(i),next=items.filter(x=>x.cat===i&&!x.done).sort((a,b)=>a.n-b.n)[0];
    return `<button data-c="${i}" style="--cc:${color(i)}"><span>${CATS[i]}</span><b>${c.done}<small> / ${c.all}</small></b><em>${next?'下一座：'+esc(next.title):'全部攻頂！'}</em>
      <svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 28 14l12 11L68 2l22 24 10-7 20 21z"/></svg></button>`}).join('');
  $('groups').innerHTML=GROUPS.map(g=>`<div><h3>${g.n}</h3><div>${g.c.filter(i=>!PK.includes(i)).map(i=>{const c=count(i);
    return `<button data-c="${i}" style="--cc:${color(i)}"><i>${ICON[i]}</i><span>${CATS[i]}</span><small>${c.done}/${c.all}</small></button>`}).join('')}</div></div>`).join('');
}
const STATS={
  add:['我新增的',x=>x.by===me,'還沒有你新增的項目。'],
  done:['我打勾的',x=>x.done&&x.doneBy===me,'你還沒有打勾完成的項目。'],
  both:['一起完成',x=>x.done,'還沒有完成的項目。'],
};
$('stats').addEventListener('click',e=>{
  const b=e.target.closest('[data-k]');if(!b)return;
  const [title,match,none]=STATS[b.dataset.k],a=items.filter(match).sort((x,y)=>(y.doneAt||'').localeCompare(x.doneAt||'')||y.id-x.id);
  $('statTitle').textContent=`${title}（${a.length}）`;
  $('statList').innerHTML=a.length?a.map(x=>`<li style="--cc:${color(x.cat)}"><button data-id="${x.id}"><span>${esc(x.title)}<small>${esc(CATS[x.cat]||'未分類')}</small></span><small>${x.done?'✓ '+esc(x.doneAt):'待完成'}</small></button></li>`).join('')
    :`<li class="none">${none}</li>`;
  $('statSheet').hidden=false;
});
// 點某一項：跳到它所在的清單
$('statList').addEventListener('click',e=>{
  const b=e.target.closest('[data-id]');if(!b)return;const x=items.find(i=>String(i.id)===b.dataset.id);if(!x)return;
  $('statSheet').hidden=true;$('q').value=x.title;tab=x.done?'done':'list';cat=x.done?-1:x.cat;status('');render();scrollTo(0,0);
});
$('statClose').addEventListener('click',()=>{$('statSheet').hidden=true});
$('statSheet').addEventListener('click',e=>{if(e.target===$('statSheet'))$('statSheet').hidden=true});
function renderMe(){
  const done=items.filter(x=>x.done);
  $('sAdd').textContent=items.filter(STATS.add[1]).length;
  $('sDone').textContent=items.filter(STATS.done[1]).length;
  $('sBoth').textContent=done.length;
  const last=[...done].sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,3);
  $('recent').innerHTML=last.length?last.map(x=>`<li style="--cc:${color(x.cat)}"><span>${esc(x.title)}</span><small>${esc(x.doneAt)}</small></li>`).join('')
    :'<li class="none">還沒有完成的項目，一起去完成第一個吧！</li>';
}
$('logout').addEventListener('click',async()=>{try{await api('logout',{method:'POST'})}catch(e){}me=null;items=[];showLogin()});

// ===== 畫面 =====
// 圓圈裡的頭貼：自己用目前的照片，其他人用上傳過的照片，沒有就顯示名字第一個字
function face(name){
  if(!name)return'';
  const src=(name===me&&account.picture)||people[name]||'';
  return `<span class="face">${esc([...name][0])}${/^(data:image\/|https:\/\/)/.test(src)?`<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">`:''}</span>`;
}
function render(){
  renderMe();
  const base=items.filter(x=>!PK.includes(x.cat));const tot=base.length;
  renderHome();
  $('chips').innerHTML=`<button class="chip" data-c="-1" aria-pressed="${cat===-1}">全部 ${tot}</button>`+GROUPS.map(g=>`<div class="crow"><span class="cgl">${g.n}</span><div>`+g.c.map(i=>
    `<button class="chip" data-c="${i}" aria-pressed="${cat===i}"><span class="dot" style="background:${color(i)}"></span>${CATS[i]} ${items.filter(x=>x.cat===i&&!x.done).length}</button>`).join('')+'</div></div>').join('');
  for(const b of $('tabs').querySelectorAll('[data-t]'))b.setAttribute('aria-pressed',b.dataset.t===tab);
  $('vHome').hidden=tab!=='home';$('vList').hidden=tab!=='list'&&tab!=='done';$('vMe').hidden=tab!=='me';
  $('title').textContent={home:'首頁',list:'清單',done:'已完成',me:'我的'}[tab];
  $('title').parentElement.hidden=tab==='home'; // 首頁名稱已經在頂列
  const stat=tab==='done'?'done':'todo',c=tab==='done'?-1:cat; // 已完成頁列出所有分類（含百岳）
  $('filter').hidden=tab!=='list';$('filter').textContent=`${c<0?'全部分類':CATS[c]}　▾`;
  const q=$('q').value.trim();
  let a=items.filter(x=>(c<0?(stat==='done'||!PK.includes(x.cat)||q):x.cat===c)&&(stat==='done')===!!x.done&&(!q||(x.title+x.note).includes(q)));
  const pk=PK.includes(c)&&stat!=='done';
  a.sort((x,y)=>pk?(x.done-y.done)||(x.n-y.n):stat==='done'?(y.doneAt||'').localeCompare(x.doneAt||''):(x.done-y.done)||(y.id-x.id));
  const L=$('list');
  // 清單頁看「全部分類」時，上方顯示各分類總覽
  const ov=tab==='list'&&c<0&&!q;
  $('overview').innerHTML=ov?GROUPS.map(g=>`<h3 class="sec">${g.n}</h3><div class="tiles">`+g.c.map(i=>{
    const all=items.filter(x=>x.cat===i),d=all.filter(x=>x.done).length;
    return `<button class="tile" data-c="${i}" style="--cc:${color(i)}"><span>${CATS[i]}</span><b>${all.length-d}</b><small>${all.length?`完成 ${d}／${all.length}`:'還沒有項目'}</small><i><em style="width:${all.length?d/all.length*100:0}%"></em></i></button>`}).join('')+'</div>').join('')
    +(a.length?'<h3 class="sec">想做的事</h3>':''):'';
  if(!a.length&&ov)L.innerHTML='';
  else if(!a.length)L.innerHTML=`<li class="empty"><span class="hn">${stat==='done'?'還沒完成任何一項':'這裡空空的'}</span>${stat==='done'?'打勾完成後會出現在這裡，附上完成日期和完成的人。':'按下面的 ＋ 加一件想一起做的事吧。'}</li>`;
  else L.innerHTML=a.map(x=>{
    const ed=editing===x.id;
    return `<li class="it${x.done?' done':''}" style="--cc:${color(x.cat)}" data-id="${x.id}">
      <button class="chk" data-a="tog" aria-label="${x.done?'標為未完成':'標為完成'}">${face(x.done?x.doneBy||x.by:x.by)||(x.done?'✓':'')}${x.done&&(x.doneBy||x.by)?'<span class="tick">✓</span>':''}</button>
      <div><div class="tt">${esc(x.title)}</div>
        <div class="meta"><span>${esc(CATS[x.cat]||'未分類')}</span>${x.by?`<span>${esc(x.by)} 新增</span>`:''}${x.done?`<span>✓ ${esc(x.doneAt)}${x.doneBy?' · '+esc(x.doneBy)+' 打勾':''}</span>`:''}</div>
        ${x.note&&!ed?`<div class="note">${esc(x.note)}</div>`:''}${ed?'':link(x.url)}</div>
      <div class="acts">${ed?'':`<button class="ib" data-a="edit" aria-label="編輯">${PEN}</button><button class="ib del" data-a="del" aria-label="刪除">${TRASH}</button>`}</div>
      ${ed?`<form class="ed" data-id="${x.id}">
        <input name="title" value="${esc(x.title)}" maxlength="60" required aria-label="項目">
        <select name="cat" aria-label="分類">${opts(x.cat)}</select>
        <input name="url" value="${esc(x.url)}" inputmode="url" autocapitalize="off" placeholder="網址（選填）" aria-label="網址">
        <textarea name="note" rows="2" placeholder="備註：地點、預算、想約的日期…" maxlength="300">${esc(x.note)}</textarea>
        <div class="row2"><button type="button" class="ghost danger" data-a="del">${TRASH}刪除</button><button type="button" class="ghost" data-a="cancel">取消</button><button class="btn">儲存</button></div></form>`:''}
    </li>`}).join('');
  try{localStorage.setItem('cl-view',JSON.stringify({cat,tab}))}catch(e){}
}

// ===== 操作：先更新畫面，再寫進 Ragic；失敗就重新讀取 =====
async function act(fn,msg){
  render();status('儲存中…');
  try{await fn();status(msg||'已儲存')}catch(e){await load(true);status('沒有存成功：'+e.message);toast('沒有存成功：'+e.message)}
}
$('add').addEventListener('submit',e=>{e.preventDefault();const t=$('aTitle').value.trim();if(!t)return;
  const u=$('aUrl').value.trim();
  const tmp={id:Date.now(),cat:+$('aCat').value,title:t,url:'',note:'',n:0,done:false,doneAt:'',by:me,doneBy:''};
  items.unshift(tmp);$('aTitle').value='';$('aUrl').value='';$('sheet').hidden=true;tab='list';cat=tmp.cat; // 跳到該分類，馬上看得到剛加的
  act(async()=>{try{const j=await api('items',{method:'POST',body:JSON.stringify({title:t,url:u,cat:CATS[tmp.cat]})});Object.assign(tmp,j.item,{cat:catIdx(j.item.cat)});render()}
    catch(err){$('aTitle').value=t;$('aUrl').value=u;$('sheet').hidden=false;throw err}}); // 失敗就把新增視窗打開，內容還在
});
$('chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;cat=+b.dataset.c;$('catSheet').hidden=true;tab='list';render();scrollTo(0,0)});
$('overview').addEventListener('click',e=>{const b=e.target.closest('.tile');if(!b)return;cat=+b.dataset.c;render();scrollTo(0,0)});
$('vHome').addEventListener('click',e=>{
  if(rolling)return;
  if(e.target.closest('[data-a="again"]')){roll();return}
  const b=e.target.closest('[data-c]');if(!b)return;cat=+b.dataset.c;tab='list';$('q').value='';render();scrollTo(0,0)});
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;
  tab=b.dataset.t;editing=null;status('');$('q').value='';render();scrollTo(0,0)});
$('filter').addEventListener('click',()=>{$('catSheet').hidden=false});
$('catSheet').addEventListener('click',e=>{if(e.target===$('catSheet'))$('catSheet').hidden=true});
$('fab').addEventListener('click',()=>{$('aCat').innerHTML=opts(cat<0?(+$('aCat').value||0):cat);$('sheet').hidden=false;$('aTitle').focus()});
$('aClose').addEventListener('click',()=>{$('sheet').hidden=true});
$('sheet').addEventListener('click',e=>{if(e.target===$('sheet'))$('sheet').hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape')$('sheet').hidden=$('catSheet').hidden=$('statSheet').hidden=true});
$('q').addEventListener('input',()=>render());
$('list').addEventListener('error',e=>{if(e.target.matches('.face img'))e.target.remove()},true);
$('list').addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const li=b.closest('.it');const x=items.find(i=>String(i.id)===li?.dataset.id);if(!x)return;
  const a=b.dataset.a;
  if(a==='tog'){x.done=!x.done;
    act(async()=>{const j=await api('items?id='+x.id,{method:'PATCH',body:JSON.stringify({done:x.done})});Object.assign(x,j.item,{cat:catIdx(j.item.cat)});render()});
    toast(x.done?`完成「${x.title}」🎉`:'已改回待完成')}
  else if(a==='edit'){editing=x.id;render();document.querySelector('.ed input')?.focus()}
  else if(a==='cancel'){editing=null;render()}
  else if(a==='del'){editing=null;const idx=items.indexOf(x);items.splice(idx,1);undoItem={x,idx};
    act(()=>api('items?id='+x.id,{method:'DELETE'}),'已刪除');toast('已刪除',true)}
});
$('list').addEventListener('submit',e=>{e.preventDefault();const F=e.target.elements;const x=items.find(i=>String(i.id)===e.target.dataset.id);if(!x)return;
  x.title=F.title.value.trim()||x.title;x.cat=+F.cat.value;x.note=F.note.value.trim();x.url=F.url.value.trim();editing=null;
  act(async()=>{const j=await api('items?id='+x.id,{method:'PATCH',body:JSON.stringify({title:x.title,cat:CATS[x.cat],note:x.note,url:x.url})});Object.assign(x,j.item,{cat:catIdx(j.item.cat)});render()});
});
function toast(m,undo){$('tmsg').textContent=m;$('undo').hidden=!undo;$('toast').hidden=false;clearTimeout(tTimer);tTimer=setTimeout(()=>{$('toast').hidden=true;undoItem=null},4000)}
// 復原刪除：Ragic 已刪除，所以重新建立一筆
$('undo').addEventListener('click',()=>{const u=undoItem;undoItem=null;$('toast').hidden=true;if(!u)return;
  items.splice(u.idx,0,u.x);
  act(async()=>{const j=await api('items',{method:'POST',body:JSON.stringify({title:u.x.title,cat:CATS[u.x.cat],note:u.x.note,url:u.x.url,n:u.x.n,done:u.x.done})});Object.assign(u.x,j.item,{cat:catIdx(j.item.cat)});render()});
});
// 切回這個分頁時重新讀取，才看得到另一半剛加的
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me)load(true)});

// ===== 啟動 =====
// 手機桌面 App 用；本機開發不註冊，避免快取干擾
if('serviceWorker' in navigator&&location.hostname!=='localhost')navigator.serviceWorker.register('/sw.js').catch(()=>{});
// Google 登入失敗時會帶 ?err= 回到首頁
const LOGIN_ERR={denied:'這個 Google 帳號不在名單裡',cancel:'已取消登入',expired:'登入逾時，請再按一次',failed:'Google 登入失敗，請再試一次',config:'伺服器的 Google 登入還沒設定好'};
const errCode=new URLSearchParams(location.search).get('err');
if(errCode)history.replaceState(null,'',location.pathname);
api('me').then(j=>{setMe(j);showApp();load()}).catch(e=>{showLogin();$('lErr').textContent=LOGIN_ERR[errCode]||(e.message!=='請先登入'?e.message:'')});
}
