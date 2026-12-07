// 只有我們自己寫的中文訊息會顯示給使用者；其他系統錯誤只記在伺服器紀錄
const publicError = (message, status = 500) => Object.assign(new Error(message), { public: true, status });

function fail(res, e) {
  console.error(e);
  res.status(e.public ? e.status : 500).json({ error: e.public ? e.message : '伺服器暫時有問題，請稍後再試' });
}

module.exports = { publicError, fail };
