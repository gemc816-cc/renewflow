# v0.6 QA
- Clean npm ci, strict TypeScript 0 errors, Next production local/cloud builds, Vite local/cloud static builds, 40/40 tests, cap sync both builds. Existing Web Chromium 29/29, static preview 14/14, native cloud mock 3/3, CORS 204/403; actual logs TEST_RESULTS.txt. APK not generated (Gradle network unavailable and Android SDK absent). Hosted CI, native device, real Supabase and notifications remain required. See ANDROID_APK.md.

# v0.5 QA
- 乾淨目錄 npm ci（本地與雲端）成功；strict typecheck 零錯誤；兩種 production build 成功；38/38 自動測試（包含實際 PGlite SQL）；Chromium 本地回歸 7/7、Auth/同步 mock 回歸 8/8、Profile 本地 7/7、Profile 雲端 mock 7/7，共 29/29。詳實際紀錄 TEST_RESULTS.txt。
- Node / TypeScript / Next build / PGlite / browser 結果見 TEST_RESULTS.txt。v0.5 新增 profile 規則、local avatar、SQL 004 backfill/CAS/RLS/username/取消 email、兩種 browser smoke。
- Hosted Supabase 仍需測試 secure email change（兩封信、過期、取消後舊連結無效、重寄）、密碼變更及 revoke scope、真實 Storage upload/signed URL/cleanup、帳號刪除並檢查其他帳號；MFA 不啟用。
- 檢查長姓名/九語、鍵盤 focus、瀏覽器返回攔截、手機 Safari Canvas、localStorage quota、匯出檔隱私及移除本地/雲端分開。
- 部署前仍需 CSP、IP rate limiting、SMTP、RLS 與 release staging。詳 PROFILE.md。

# 驗證與上線門檻

## v0.4 驗證摘要
- 已安裝 npm 依賴並鎖定 package-lock.json；strict TypeScript 及 production build 實際執行通過。
- 33/33 自動測試（原 26 + Auth/同步/遷移 6 + PGlite SQL 1），本地 Chromium 7/7、mock 雲端 Auth/API Chromium 8/8；詳 TEST_RESULTS.txt。
- 九份 JSON 各 254 鍵；插值、語言偵測、提醒模板及 Intl 已測。
- 已用 PGlite 執行 SQL migration/seed、尚未部署實際 Supabase 專案、未發送真實通知、未簽署 APK/IPA；仍屬開發版。
- 所有 seed 服務、銀行、付款類型 icon_path 均有本機檔案（文字識別圖示，非官方 logo）。
- 本地模式不需要 Supabase，使用 localStorage；不提供背景 Email/Push、加密備份或自動雲端同步。

## 正式上線前待驗證
1. 在 CI 持續執行 npm ci、typecheck、build、test、瀏覽器測試。
2. supabase start / db reset；執行 docs/SQL_SMOKE_TEST.sql。驗證 migration、seed、storage、RLS 與所有 RPC。
3. 建立兩個測試帳號 A/B，A 建立的訂閱、付款方式、平台帳號、自訂服務、icon signed URL B 不可讀寫；用 REST 直接呼叫驗證 composite FK / RLS。驗證匿名 API 401、cron 錯誤 secret 401。
4. 建立 1/31 月訂閱 → 確認 → 2/28 → 確認 → 3/31；2024/2/29 年週期 + 2028/2/29；UTC+14 / UTC-8、DST nonexistent/ambiguous 本地時間，確認採 PostgreSQL timezone conversion（DST 遇到跳時以 PostgreSQL 解析為準，UI 應解釋）。
5. 更新付款方式保留日期；改期重建 D−1/D0；修改價格不推日；取消不再發送；暫停/恢復；confirm 雙擊、過期 revision、重放 request_id、兩並行 cron；檢查僅一筆 confirmed transaction。
6. 模擬 worker crash、外部 429、timeout、410、無有效裝置、失去網路。確認 unknown 不自動重發；管理員對帳後決定補發。外部通知不能嚴格 exactly-once；服務呼叫和 DB commit 非同交易。
7. Web Push 實機 iOS 16.4+/Android、HTTPS 安裝、裝置解除註冊、Email provider domain 驗證及收到信；進行通知通道偏好與兩封提醒測試。
8. Offline opt-in/opt-out、登出、切換帳號、共享裝置、瀏覽器清理站點資料；快取僅名稱、日期、金額、幣別、狀態。使用者應清除共享裝置本機資料。
9. 用真實官方 SIX List One 最新 XML 重新匯入，舊幣別保留 inactive，測試全部國家與 ISO 代碼查詢、minor unit、特殊/基金代碼顯示。現有資料僅 bootstrap。
10. 品牌官方資產核准、逐個匯入、測深淺背景；地域付款相容性逐國逐服務核對。支付選項是紀錄欄位，不會替服務商收款或驗證付款資格。
11. i18n 實機：未登入選語、登入同步及兩裝置、快速切換、離線設定、缺少翻譯鍵、Email/Web Push 語言、站內既有提醒、RTL 不在此次範圍；核對長文溢出、母語審校。
12. 進行加密備份/復原、稽核資料保留期限、資料刪除權利、Auth rate limiting、CSP、依賴掃描、負載測試、可及性與手機瀏覽器。

## v0.7 iOS
真機首裝、冷/熱 Auth 回跳/PKCE、WKWebView quota、CORS、外部連結、照片選擇、iOS Share/Files、Safe Area、signed IPA/ASC processing、Web Push 真機仍需驗證；參 IOS_APP.md/TEST_RESULTS.txt。Linux cap sync ios 跳過 pod install/Xcode clean，只驗證資產和插件配置。
