// Ragic 讀寫：欄位用「名稱」對應，程式啟動時自動查欄位編號，不用手動填 ID
const { publicError } = require('./error');
const SHEET = (process.env.RAGIC_SHEET_URL || '').replace(/\/$/, ''); // 例：https://ap15.ragic.com/qsprint/couple-list/1
const KEY = process.env.RAGIC_API_KEY || '';

// 程式用的名字 → Ragic 欄位名稱
const NAMES = {
  title: '項目名稱', cat: '分類', n: '編號', status: '狀態',
  doneAt: '完成日期', note: '備註', by: '新增者', doneBy: '完成者', url: '網址',
};
const OPTIONAL = ['url']; // 表單沒有這欄時其他功能照常，只有存網址會提示

function url(path = '', extra = '') {
  if (!SHEET || !KEY) throw publicError('伺服器未設定 RAGIC_SHEET_URL 或 RAGIC_API_KEY');
  return `${SHEET}${path}?api&v=3&APIKey=${encodeURIComponent(KEY)}${extra}`;
}
async function call(u, opt) {
  const r = await fetch(u, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status === 'ERROR' || j.code === 204) {
    console.error('Ragic', r.status, j.code, j.msg || j.message);
    throw publicError('資料庫暫時讀寫失敗，請稍後再試');
  }
  return j;
}

// 欄位名稱 → 欄位編號（也可以用環境變數 RAGIC_FIELD_IDS 直接指定）
let FIELDS = null;
async function fields() {
  if (FIELDS) return FIELDS;
  if (process.env.RAGIC_FIELD_IDS) return (FIELDS = JSON.parse(process.env.RAGIC_FIELD_IDS));
  const j = await call(url('/metadata/schema'));
  const map = {};
  for (const [k, name] of Object.entries(NAMES)) {
    const f = (j.fields || []).find((x) => x.fieldName === name);
    if (f) map[k] = String(f.fieldId);
  }
  const miss = Object.keys(NAMES).filter((k) => !map[k] && !OPTIONAL.includes(k)).map((k) => NAMES[k]);
  if (miss.length) throw publicError('Ragic 表單缺少欄位：' + miss.join('、'));
  if (OPTIONAL.some((k) => !map[k])) return map; // 欄位還沒補齊就不快取，補上後立刻生效
  return (FIELDS = map);
}

// 台灣時間的今天，Ragic 日期格式 YYYY/MM/DD
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date()).replace(/-/g, '/');

function toItem(r, F) {
  return {
    id: Number(r._ragicId),
    title: r[F.title] || '',
    cat: r[F.cat] || '',
    n: Number(r[F.n]) || 0,
    done: r[F.status] === '已完成',
    doneAt: (r[F.doneAt] || '').replace(/\//g, '-'),
    note: r[F.note] || '',
    by: r[F.by] || '',
    doneBy: r[F.doneBy] || '',
    url: (F.url && r[F.url]) || '',
  };
}

// 個人資料（暱稱、照片）存在同一張表單：項目名稱是「〔暱稱〕信箱」，備註放 JSON。清單畫面不顯示這種列
const PROFILE = '〔暱稱〕';

async function rows() {
  const F = await fields();
  const out = [];
  for (let off = 0; ; off += 1000) {
    const j = await call(url('', `&naming=EID&limit=1000&offset=${off}`));
    const page = Object.values(j).filter((r) => r && r._ragicId);
    out.push(...page.map((r) => toItem(r, F)));
    if (page.length < 1000) break;
  }
  return out;
}
const list = async () => (await rows()).filter((x) => !x.title.startsWith(PROFILE));
// 一次讀出清單和大家的個人資料
async function listWithProfiles() {
  const all = await rows();
  return {
    items: all.filter((x) => !x.title.startsWith(PROFILE)),
    profiles: all.filter((x) => x.title.startsWith(PROFILE)).map((x) => ({ email: x.title.slice(PROFILE.length), ...parseProfile(x) })),
  };
}
const profileRow = async (email) => (await rows()).find((x) => x.title === PROFILE + email);
function parseProfile(row) {
  try { const p = JSON.parse(row.note); return { name: p.n || '', avatar: p.a || '' }; }
  catch { return { name: '', avatar: '' }; }
}
const getProfile = async (email) => { const row = await profileRow(email); return row ? parseProfile(row) : { name: '', avatar: '' }; };

async function get(id) {
  const F = await fields();
  const j = await call(url('/' + id, '&naming=EID'));
  const r = j[id];
  if (!r) throw publicError('找不到這筆資料，請重新整理', 404);
  return toItem({ ...r, _ragicId: id }, F);
}

// 把程式的資料轉成 Ragic 表單欄位
function body(F, data) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) if (v !== undefined && F[k]) p.append(F[k], v ?? '');
  return p;
}

const needUrl = (F, link) => { if (link && !F.url) throw publicError('Ragic 表單還沒有「網址」欄位，請先新增'); };

async function create({ title, cat, note = '', url: link = '', n = '', done = false }, user) {
  const F = await fields();
  needUrl(F, link);
  const data = { title, cat, note, url: link, n, by: user, status: done ? '已完成' : '待完成' };
  if (done) Object.assign(data, { doneAt: today(), doneBy: user });
  const j = await call(url('', '&doAIAgent=false'), { method: 'POST', body: body(F, data) });
  const id = Number(j.ragicId);
  if (!(id > 0)) throw publicError('Ragic 沒有回傳新增的編號');
  return get(id);
}

async function update(id, patch, user) {
  const F = await fields();
  const data = {};
  if (typeof patch.title === 'string') data.title = patch.title;
  if (typeof patch.cat === 'string') data.cat = patch.cat;
  if (typeof patch.note === 'string') data.note = patch.note;
  if (typeof patch.url === 'string') { needUrl(F, patch.url); data.url = patch.url; }
  if (typeof patch.done === 'boolean') {
    data.status = patch.done ? '已完成' : '待完成';
    data.doneAt = patch.done ? today() : '';
    data.doneBy = patch.done ? user : ''; // 誰打勾由登入者決定
  }
  await call(url('/' + id, '&doAIAgent=false'), { method: 'POST', body: body(F, data) });
  return get(id);
}

// patch 只帶要改的欄位：{ name } 或 { avatar }（avatar 空字串＝改回 Google 照片）
async function setProfile(email, patch) {
  const row = await profileRow(email);
  const next = { ...(row ? parseProfile(row) : { name: '', avatar: '' }), ...patch };
  const note = JSON.stringify({ n: next.name, a: next.avatar });
  if (row) await update(row.id, { note });
  else await create({ title: PROFILE + email, cat: '', note }, '');
  return next;
}

// 清單的修改／刪除不可以動到個人資料列
const isReserved = (title) => String(title || '').trim().startsWith(PROFILE);
async function assertItem(id) {
  if (isReserved((await get(id)).title)) throw publicError('這筆資料不能從清單修改', 403);
}

async function remove(id) {
  await call(url('/' + id), { method: 'DELETE' });
}

module.exports = { isReserved, assertItem, list, listWithProfiles, create, update, remove, getProfile, setProfile };
