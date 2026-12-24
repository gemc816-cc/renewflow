# 續期簿 Renewflow — PWA 開發版 v0.5.0

跨國、多帳號、多卡片、多幣別的訂閱續費追蹤工具。不是支付處理商，也不控制第三方訂閱或代扣款。

> v0.5：新增完整 Profile 頁、私有頭像與個人資料、Email/密碼變更、匯出與危險區、安全活動；保留 v0.4：完整 Auth UI、雲端同步、一鍵本地遷移、RLS/匯入 migration、帳號刪除、保留免登入模式。實際檢查結果見 docs/TEST_RESULTS.txt；真實 Supabase SMTP/Storage、通知與部署仍待整合驗證。

## 名稱候選（尚未查商標／網域）
- 續期簿 Renewflow（推薦）：簡潔、適合多語系，強調每期的追蹤流程。
- 訂閱管家 SubKeeper：直觀易懂。
- 續費日曆 RenewCalendar：強調日期，但較難延伸支付管理。
- 訂閱羅盤 SubCompass：強調多跨國帳單。
- 續享 SubLoop：短好記，但名稱可能與既有服務重疊。

使用「續期簿 Renewflow」為此開發版暫定名稱。正式上線前做商標/網域查重。

## 快速啟動（Node.js 22.13+、npm）
### 模式 A：本地模式（預設，不需帳號或 Supabase）
解壓縮後在包含 package.json 的目錄執行：
```bash
npm ci
npm run dev
```
也可使用 npm install。開啟 http://127.0.0.1:3000；先新增付款方式，再新增訂閱。
不需建立 .env.local。若既有雲端設定，將 NEXT_PUBLIC_DATA_MODE 設為 local 後重啟／重建。
本地資料在同一瀏覽器 origin 的 localStorage（renewflow.local.v1），包括語言偏好、付款資料、訂閱、歷史、自訂圖示。可確認續費、重排、取消、記錄備援付款與顯示站內提醒。App 開啟時約每 30 秒及回到前景檢查提醒；不提供關閉 App 後的背景排程、Email 或 Web Push。不同瀏覽器、裝置、port 和網域的資料獨立，清除網站資料會失去紀錄；未加密，請勿使用共用瀏覽器存敏感資料。本地資料不會自動同步；雲端登入後可於設定手動一鍵匯入（預設保留備份）。

### 模式 B：Supabase 雲端（選配）
```bash
npm ci
cp .env.example .env.local
# 設定 NEXT_PUBLIC_DATA_MODE=cloud，填入 URL、publishable key
# 若使用本機 Supabase，而非已建立的雲端：
supabase start
supabase db reset
# supabase status -o env 查連線資訊
npm run dev
```
開啟 http://127.0.0.1:3000，建立帳號並驗證 Email；使用忘記密碼流程可寄重設信。Auth SMTP、Redirect URLs、密碼安全設定與完整步驟見 docs/AUTH_CLOUD_SYNC.md。
使用雲端專案不需本機 Docker；先部署 migration/seed，配置 Auth URL、Cron、VAPID、Email provider。參考 docs/DEVELOPMENT.md。雲端模式須在 build 前設定 public env；缺少 URL/key 會退回本地模式。

### 檢查與 production 預覽
```bash
npm run typecheck
npm run build
npm test
npm run start
```
雲端 Auth 模擬瀏覽器測試：使用公開 dummy URL/key 在 build 前設定 NEXT_PUBLIC_DATA_MODE=cloud、NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321、NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock-key，啟動 npm run start -- --port 3220，在另一終端執行 CHROME_PATH=/path/to/chromium BASE_URL=http://127.0.0.1:3220 npm run test:auth-browser（不使用/寄信至真實 Supabase）。

選配本地瀏覽器測試：安裝 Chromium，另一個終端執行 `npm run start -- --port 3217`，再執行 `CHROME_PATH=/path/to/chromium npm run test:browser`。測試使用隔離的瀏覽器 context，不會變更原有紀錄。

### 本專案已有的可用原始碼
- App Router、TypeScript、Tailwind CSS + original CSS、Lucide icon；沒有引入 shadcn/ui 元件庫，避免為骨架增加額外套件。可後續採用。
- Supabase Auth Email/password、PostgreSQL/RLS、Storage、Cron+pg_net+Vault、Vercel API worker。
- 九語即時 UI / 站內提醒 / Email / Web Push、偏好資料庫同步與 localStorage；355 個翻譯鍵，詳 docs/I18N.md。
- 日期計算、釘選幣別搜尋、支付順序、增修刪/取消/恢復、確認續費、提醒/稽核、PWA offline read 和 Web Push。
- 183 筆初始 ISO code candidates（包含歷史/特殊代碼，不等同已驗證的即時全集），99 個支付機構，48 個訂閱服務，24 個付款類型、16 筆區域付款提示（以 JSON 實際數量為準）。
- 每個品牌、銀行、卡種都有本地圖示檔；目前為自行產生文字縮寫圖示，未宣稱是官方商標；可合法核准後以 scripts/approve-brand-icon.mjs 替換。

### 文件導覽
- docs/PROFILE.md：Profile、頭像、帳號安全、匯出/刪除、004 migration 與驗證限制。
- docs/AUTH_CLOUD_SYNC.md：Auth、雲端同步、遷移、安全、Free tier 與部署。
- docs/DEVELOPMENT.md：A–I 完整實作規格、API、表單與部署。
- docs/REQUIREMENTS.md：原規格 + 補充 14 項對照；未完成項目明示。
- docs/I18N.md：九語架構、偏好同步、格式化、擴充語言步驟。
- docs/MOBILE.md：iOS PWA、Android TWA/APK、Capacitor 與原生通知。
- docs/QA.md：已測及正式驗收項目。
- docs/FILE_TREE.md：實際目錄。
- docs/SQL_SMOKE_TEST.sql：在本地 PostgreSQL/Supabase 驗證用。

### 重要安全界線
只追蹤已知事實，不保存完整 PAN、CVV、OTP、平台密碼；帳號欄只填識別名稱。付款失敗時可記錄備用方式的結果，但不觸發任何扣款；取消/暫停只改追蹤狀態，仍需到官方平台執行。外部 API 同步、大量匯入、跨幣別估值與正式稽核尚待擴充。

## v0.5 Profile
從側邊、設定或手機頂部頭像開啟 /profile。雲端從 v0.4 升級只套用 004_profile.sql；Auth Redirect URLs 加 /auth/email-change，Secure email change 開啟；完整 MFA/TOTP 尚未實作，請勿啟用。詳 docs/PROFILE.md。

## Android APK (v0.6)
預設將共用 React UI 內置於 Capacitor APK，本地模式不需後端即可離線運作。
最快 GitHub Actions → Renewflow Android Debug APK → Run workflow → renewflow-debug-apk artifact。
本機：npm ci → npm run build:android → npm run cap:sync → npm run android:open；或 npm run android:debug（JDK 21、SDK 35）。
雲端需要獨立 HTTPS Next.js 後端與 Supabase。詳 [Android APK 新手指南](docs/ANDROID_APK.md)。

## iPhone / iOS (v0.7)
沒有 Mac 最推薦先以免費個人 HTTPS 網站安裝 PWA（離線只讀快照）。真正全離線本地模式可使用 Capacitor iOS 經 macOS CI 產生未簽署 IPA，再由 AltStore/SideStore 個人簽署；未簽 IPA 不能直接安裝。Apple paid signing/TestFlight 另提供手動 workflow 模板。
詳 [iOS 三條路線、費用及操作指南](docs/IOS_APP.md)。本機 Mac: npm ci → npm run build:ios → npm run cap:sync:ios → npm run ios:open。無 Mac/Xcode 不可編譯 IPA，CI 及真機仍待驗證。
