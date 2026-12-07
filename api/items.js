// GET    /api/items          讀全部
// POST   /api/items          新增（新增者＝登入的人）
// PATCH  /api/items?id=123   修改／打勾（完成者＝登入的人）
// DELETE /api/items?id=123   刪除
const { requireUser } = require('../lib/auth');
const ragic = require('../lib/ragic');

module.exports = async (req, res) => {
  try {
    const me = requireUser(req, res);
    if (!me) return;
    const who = async () => (await ragic.getProfile(me.email)).name || me.name; // 寫入時用自訂名稱
    const id = Number(req.query.id);
    const b = req.body || {};

    if (req.method === 'GET') return res.json({ items: await ragic.list() });

    if (req.method === 'POST') {
      const title = String(b.title || '').trim().slice(0, 60);
      if (!title) return res.status(400).json({ error: '請輸入項目' });
      const item = await ragic.create({
        title, cat: String(b.cat || ''), note: String(b.note || '').slice(0, 300),
        n: b.n ? Number(b.n) : '', done: b.done === true,
      }, await who());
      return res.json({ item });
    }

    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: '缺少 id' });

    if (req.method === 'PATCH') {
      if (typeof b.title === 'string') b.title = b.title.trim().slice(0, 60);
      if (typeof b.note === 'string') b.note = b.note.slice(0, 300);
      return res.json({ item: await ragic.update(id, b, typeof b.done === 'boolean' ? await who() : '') });
    }
    if (req.method === 'DELETE') {
      await ragic.remove(id);
      return res.json({ ok: true });
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
