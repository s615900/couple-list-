# 兩人清單 v2：Google 登入 ＋ Ragic

兩個人各自用 Google 帳號登入，名單以外的帳號進不來。新增項目時 Ragic 會記「新增者」，打勾完成時會記「完成者」和日期，都由伺服器依登入的人填入。

## 檔案結構

```
couple-list/
├── public/              前端（Vercel 直接當靜態網站）
│   ├── index.html
│   ├── css/style.css
│   ├── js/app.js        分類設定在最上面的 CATS、GROUPS
│   ├── manifest.webmanifest、sw.js、offline.html   手機桌面 App
│   └── icons/、apple-touch-icon.png               圖示
├── api/                 Vercel 函式（後端）
│   ├── auth/google.js   GET 導去 Google 登入
│   ├── auth/callback.js GET Google 登入完跳回來
│   ├── logout.js        POST 登出
│   ├── me.js            GET 目前登入的人／POST 改名稱／照片
│   └── items.js         GET／POST／PATCH／DELETE 清單項目
├── lib/
│   ├── auth.js          登入名單、簽章 cookie
│   └── ragic.js         Ragic 讀寫（用欄位名稱自動找欄位編號）
├── dev.js               本機開發伺服器（npm run dev）
├── .env.example         環境變數範本
├── package.json
└── README.md
```

沒有任何 npm 套件，Node 18 以上就能跑。

## Ragic 表單：只要一張

| 欄位名稱 | 類型 | 誰填 |
|---|---|---|
| 項目名稱 | 文字 | 使用者 |
| 分類 | 單選（14 個選項，名稱和 `CATS` 一樣） | 使用者 |
| 編號 | 數字 | 只有百岳用 |
| 狀態 | 單選：待完成／已完成 | 打勾時自動 |
| 完成日期 | 日期 | 打勾時自動 |
| 備註 | 多行文字 | 使用者 |
| 新增者 | 文字 | 伺服器依登入者 |
| 完成者 | 文字 | 伺服器依登入者 |
| 網址 | 文字 | 使用者（選填） |

**欄位名稱要一字不差**。程式啟動時會用名稱去找欄位編號，少了哪個欄位，畫面上會直接告訴你。

建立方式：Ragic →「從檔案匯入建立新表單」→ 上傳 `兩人清單_Ragic匯入.csv`，然後照上表改欄位類型。

**個人資料**：在「我的」改的名稱和照片，會以一列「〔暱稱〕信箱」存在同一張表單（備註欄是 JSON），網站清單不顯示。

## 設定步驟

1. **Ragic API 金鑰**：☰ → Service Account 建立服務帳號（或個人設定 → API 金鑰），給它這張表單的讀寫權限。自動找欄位編號需要「帳號管理員」權限；如果沒有，就在 `RAGIC_FIELD_IDS` 手動填欄位編號。
2. **本機測試**
   ```bash
   cp .env.example .env.local   # 填好所有值
   npm run dev                  # 打開 http://localhost:3012
   ```
3. **上線**：推到 GitHub → Vercel 匯入專案（Framework 選 Other）→ Settings → Environment Variables 填同樣的值 → Redeploy → 回 Google Cloud 把正式網址的 `/api/auth/callback` 加進「已授權的重新導向 URI」。

## 環境變數

| 名稱 | 說明 |
|---|---|
| `ALLOWED_USERS` | 可登入的 Gmail 和顯示名稱：`{"a@gmail.com":"WD","b@gmail.com":"另一半"}`，名稱就是寫進 Ragic 的名字 |
| `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` | Google Cloud Console 的 OAuth 用戶端（網頁應用程式） |
| `SESSION_SECRET` | 隨機長字串，`openssl rand -base64 32` 產生 |
| `RAGIC_SHEET_URL` | 表單網址，例：`https://ap15.ragic.com/qsprint/couple-list/1` |
| `RAGIC_API_KEY` | Ragic API 金鑰 |

換人或改名字：改 `ALLOWED_USERS` 再重新部署。舊資料的新增者還是舊名字。

## Google 登入設定

Google Cloud Console → API 和服務 → 憑證 → 建立 OAuth 用戶端 ID（網頁應用程式），重新導向 URI 填 `http://localhost:3012/api/auth/callback` 和正式網址的同一路徑。

## 安全性

- API 金鑰和 Google 用戶端密鑰只存在 Vercel 環境變數，不會出現在網頁原始碼。
- 登入狀態是 HttpOnly、簽章過的 cookie，30 天有效，前端改不了。
- 新增者、完成者由伺服器依 cookie 填入，前端傳什麼名字都沒用。
