'use strict';
{
// ===== 分類設定（名稱要和 Ragic「分類」欄位的選項一模一樣）=====
const CATS=['運動','吃美食','哪裡玩','去看展覽','電影演唱會','學新東西','出國旅行','挑戰冒險','在家約會','紀念日','買給彼此','登山','大百岳','小百岳'];
const GROUPS=[{n:'動起來',c:[0,11,12,13,7]},{n:'吃喝玩樂',c:[1,2,6]},{n:'藝文娛樂',c:[3,4,5]},{n:'兩人時光',c:[8,9,10]}];
const PK=[12,13]; // 大百岳、小百岳：不放進「全部」和總進度

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color=c=>`var(--c${c})`;
const catIdx=name=>CATS.indexOf(name);
const opts=s=>GROUPS.map(g=>`<optgroup label="${g.n}">${g.c.map(i=>`<option value="${i}"${i===s?' selected':''}>${CATS[i]}</option>`).join('')}</optgroup>`).join('');

let me=null,items=[],cat=-1,stat='todo',editing=null,undoItem=null,tTimer=null;
try{const v=JSON.parse(localStorage.getItem('cl-view')||'{}');cat=v.cat??-1;stat=v.stat||'todo'}catch(e){}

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
  try{const j=await api('items');items=j.items.map(x=>({...x,cat:catIdx(x.cat)}));status('');render()}
  catch(e){status(e.message)}
}

// ===== 登入 =====
function showLogin(){$('app').hidden=true;$('login').hidden=false}
function showApp(){$('login').hidden=true;$('app').hidden=false;$('who').innerHTML=`目前登入：<b>${esc(me)}</b>`}
$('logout').addEventListener('click',async()=>{try{await api('logout',{method:'POST'})}catch(e){}me=null;items=[];showLogin()});

// ===== 畫面 =====
function render(){
  const base=items.filter(x=>!PK.includes(x.cat));const tot=base.length,dn=base.filter(x=>x.done).length;
  $('big').innerHTML=`${dn}<small> / ${tot} 完成</small>`;
  const bar=i=>{const a=items.filter(x=>x.cat===i),d=a.filter(x=>x.done).length;const p=a.length?d/a.length*100:0;
    return `<div class="bar"><span>${CATS[i]}</span><i><b style="width:${p}%;background:${color(i)}"></b></i><span>${d}/${a.length}</span></div>`};
  $('bars').innerHTML=GROUPS.map(g=>`<div class="grp"><div class="gl">${g.n}</div>${g.c.map(bar).join('')}</div>`).join('');
  $('chips').innerHTML=`<button class="chip" data-c="-1" aria-pressed="${cat===-1}">全部 ${tot}</button>`+GROUPS.map(g=>`<div class="crow"><span class="cgl">${g.n}</span><div>`+g.c.map(i=>
    `<button class="chip" data-c="${i}" aria-pressed="${cat===i}"><span class="dot" style="background:${color(i)}"></span>${CATS[i]} ${items.filter(x=>x.cat===i&&!x.done).length}</button>`).join('')+'</div></div>').join('');
  for(const b of $('seg').children)b.setAttribute('aria-pressed',b.dataset.s===stat);
  const q=$('q').value.trim();
  let a=items.filter(x=>(cat<0?(!PK.includes(x.cat)||q):x.cat===cat)&&(stat==='all'||(stat==='done')===!!x.done)&&(!q||(x.title+x.note).includes(q)));
  const pk=PK.includes(cat)&&stat!=='done';
  a.sort((x,y)=>pk?(x.done-y.done)||(x.n-y.n):stat==='done'?(y.doneAt||'').localeCompare(x.doneAt||''):(x.done-y.done)||(y.id-x.id));
  const L=$('list');
  if(!a.length)L.innerHTML=`<li class="empty"><span class="hn">${stat==='done'?'還沒完成任何一項':'這裡空空的'}</span>${stat==='done'?'打勾完成後會出現在這裡，附上完成日期和完成的人。':'在上面輸入一個想一起做的事吧。'}</li>`;
  else L.innerHTML=a.map(x=>{
    const ed=editing===x.id;
    return `<li class="it${x.done?' done':''}" style="--cc:${color(x.cat)}" data-id="${x.id}">
      <button class="chk" data-a="tog" aria-label="${x.done?'標為未完成':'標為完成'}">${x.done?'✓':''}</button>
      <div><div class="tt">${esc(x.title)}</div>
        <div class="meta"><span>${esc(CATS[x.cat]||'未分類')}</span>${x.by?`<span>${esc(x.by)} 新增</span>`:''}${x.done?`<span>✓ ${esc(x.doneAt)}${x.doneBy?' · '+esc(x.doneBy)+' 打勾':''}</span>`:''}</div>
        ${x.note&&!ed?`<div class="note">${esc(x.note)}</div>`:''}</div>
      <div class="acts">${ed?'':`<button class="ib" data-a="edit" aria-label="編輯">✎</button><button class="ib" data-a="del" aria-label="刪除">✕</button>`}</div>
      ${ed?`<form class="ed" data-id="${x.id}">
        <input name="title" value="${esc(x.title)}" maxlength="60" required aria-label="項目">
        <select name="cat" aria-label="分類">${opts(x.cat)}</select>
        <textarea name="note" rows="2" placeholder="備註：地點、預算、想約的日期…" maxlength="300">${esc(x.note)}</textarea>
        <div class="row2"><button type="button" class="ghost" data-a="cancel">取消</button><button class="btn">儲存</button></div></form>`:''}
    </li>`}).join('');
  if(cat<0&&!q)L.insertAdjacentHTML('beforeend','<li class="sample">大百岳、小百岳各 100 座收在「動起來」的分類裡，點上方分類就看得到。</li>');
  $('aCat').innerHTML=opts(cat<0?(+$('aCat').value||0):cat);
  try{localStorage.setItem('cl-view',JSON.stringify({cat,stat}))}catch(e){}
}

// ===== 操作：先更新畫面，再寫進 Ragic；失敗就重新讀取 =====
async function act(fn,msg){
  render();status('儲存中…');
  try{await fn();status(msg||'已儲存')}catch(e){status(e.message);load(true)}
}
$('add').addEventListener('submit',e=>{e.preventDefault();const t=$('aTitle').value.trim();if(!t)return;
  const tmp={id:Date.now(),cat:+$('aCat').value,title:t,note:'',n:0,done:false,doneAt:'',by:me,doneBy:''};
  items.unshift(tmp);$('aTitle').value='';if(stat==='done')stat='todo';
  act(async()=>{const j=await api('items',{method:'POST',body:JSON.stringify({title:t,cat:CATS[tmp.cat]})});Object.assign(tmp,j.item,{cat:catIdx(j.item.cat)});render()});
});
$('chips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;cat=+b.dataset.c;render()});
$('seg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;stat=b.dataset.s;render()});
$('q').addEventListener('input',()=>render());
$('list').addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const li=b.closest('.it');const x=items.find(i=>String(i.id)===li?.dataset.id);if(!x)return;
  const a=b.dataset.a;
  if(a==='tog'){x.done=!x.done;
    act(async()=>{const j=await api('items?id='+x.id,{method:'PATCH',body:JSON.stringify({done:x.done})});Object.assign(x,j.item,{cat:catIdx(j.item.cat)});render()});
    toast(x.done?`完成「${x.title}」🎉`:'已改回待完成')}
  else if(a==='edit'){editing=x.id;render();document.querySelector('.ed input')?.focus()}
  else if(a==='cancel'){editing=null;render()}
  else if(a==='del'){const idx=items.indexOf(x);items.splice(idx,1);undoItem={x,idx};
    act(()=>api('items?id='+x.id,{method:'DELETE'}),'已刪除');toast('已刪除',true)}
});
$('list').addEventListener('submit',e=>{e.preventDefault();const F=e.target.elements;const x=items.find(i=>String(i.id)===e.target.dataset.id);if(!x)return;
  x.title=F.title.value.trim()||x.title;x.cat=+F.cat.value;x.note=F.note.value.trim();editing=null;
  act(()=>api('items?id='+x.id,{method:'PATCH',body:JSON.stringify({title:x.title,cat:CATS[x.cat],note:x.note})}));
});
function toast(m,undo){$('tmsg').textContent=m;$('undo').hidden=!undo;$('toast').hidden=false;clearTimeout(tTimer);tTimer=setTimeout(()=>{$('toast').hidden=true;undoItem=null},4000)}
// 復原刪除：Ragic 已刪除，所以重新建立一筆
$('undo').addEventListener('click',()=>{const u=undoItem;undoItem=null;$('toast').hidden=true;if(!u)return;
  items.splice(u.idx,0,u.x);
  act(async()=>{const j=await api('items',{method:'POST',body:JSON.stringify({title:u.x.title,cat:CATS[u.x.cat],note:u.x.note,n:u.x.n,done:u.x.done})});Object.assign(u.x,j.item,{cat:catIdx(j.item.cat)});render()});
});
// 切回這個分頁時重新讀取，才看得到另一半剛加的
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me)load(true)});

// ===== 啟動 =====
// Google 登入失敗時會帶 ?err= 回到首頁
const LOGIN_ERR={denied:'這個 Google 帳號不在名單裡',cancel:'已取消登入',expired:'登入逾時，請再按一次',failed:'Google 登入失敗，請再試一次',config:'伺服器的 Google 登入還沒設定好'};
const errCode=new URLSearchParams(location.search).get('err');
if(errCode)history.replaceState(null,'',location.pathname);
api('me').then(j=>{me=j.user;showApp();load()}).catch(e=>{showLogin();$('lErr').textContent=LOGIN_ERR[errCode]||(e.message!=='請先登入'?e.message:'')});
}
