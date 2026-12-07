// GET    /api/items          讀全部
// POST   /api/items          新增（新增者＝登入的人）
// PATCH  /api/items?id=123   修改／打勾（完成者＝登入的人）
// DELETE /api/items?id=123   刪除
const { requireUser, nameOf } = require('../lib/auth');
const ragic = require('../lib/ragic');
const { fail } = require('../lib/error');

// 只收 http／https；貼上「店名 https://…」會自動取出網址，沒打 https 會補上
function cleanUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const found = s.match(/https?:\/\/[^\s]+/i)?.[0] || (/^[^\s/:]+\.[a-z]{2,}(\/\S*)?$/i.test(s) ? 'https://' + s : null);
  if (!found || found.length > 1000) return null;
  try { return new URL(found).href; } catch { return null; }
}
const BAD_URL = '網址格式不對';

module.exports = async (req, res) => {
  try {
    const me = requireUser(req, res);
    if (!me) return;
    const who = async () => (await ragic.getProfile(me.email)).name || me.name; // 寫入時用自訂名稱
    const id = Number(req.query.id);
    const b = req.body || {};

    if (req.method === 'GET') {
      const { items, profiles } = await ragic.listWithProfiles();
      // 名字 → 照片；改名前的紀錄用的是預設名稱，兩個名字都對到同一張
      const people = {};
      for (const p of profiles) {
        const base = nameOf(p.email);
        if (!base || !p.avatar) continue;
        people[p.name || base] = p.avatar;
        people[base] ??= p.avatar;
      }
      return res.json({ items, people });
    }

    if (req.method === 'POST') {
      const title = String(b.title || '').trim().slice(0, 60);
      if (!title) return res.status(400).json({ error: '請輸入項目' });
      if (ragic.isReserved(title)) return res.status(400).json({ error: '這個名稱是系統保留字，請換一個' });
      const url = cleanUrl(b.url);
      if (url === null) return res.status(400).json({ error: BAD_URL });
      const item = await ragic.create({
        title, url, cat: String(b.cat || ''), note: String(b.note || '').slice(0, 300),
        n: b.n ? Number(b.n) : '', done: b.done === true,
      }, await who());
      return res.json({ item });
    }

    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '缺少 id' });

    if (req.method !== 'PATCH' && req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
    await ragic.assertItem(id);

    if (req.method === 'PATCH') {
      if (ragic.isReserved(b.title)) return res.status(400).json({ error: '這個名稱是系統保留字，請換一個' });
      if (typeof b.title === 'string') b.title = b.title.trim().slice(0, 60);
      if (typeof b.note === 'string') b.note = b.note.slice(0, 300);
      if (typeof b.url === 'string' && (b.url = cleanUrl(b.url)) === null) return res.status(400).json({ error: BAD_URL });
      return res.json({ item: await ragic.update(id, b, typeof b.done === 'boolean' ? await who() : '') });
    }
    await ragic.remove(id);
    res.json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
};
