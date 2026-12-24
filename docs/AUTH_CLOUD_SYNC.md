# Renewflow v0.4：Auth、雲端同步、匯入與安全

## 1. 架構
- 預設沒有 Supabase URL/key 時是 v0.3 相容本地模式；明確 NEXT_PUBLIC_DATA_MODE=local 也強制本地模式。
- 雲端 build 使用 NEXT_PUBLIC_DATA_MODE=cloud + URL + publishable/anon key；仍可從登入頁或設定切換到本機，從本機設定返回雲端。模式偏好存 renewflow.mode.v1。切換時清掉雲端畫面/離線快取，不自動複製資料。
- Auth 使用 Supabase JS SDK 的 browser-only implicit email callback（不是 SSR cookie flow）；session 由 SDK 儲存在瀏覽器，refresh 自動處理，監聽 INITIAL_SESSION、SIGNED_IN、TOKEN_REFRESHED、PASSWORD_RECOVERY、SIGNED_OUT。驗證回呼 /auth/verify，重設 /auth/recovery；不把 access/refresh token 寫入伺服器 log。
- 登入頁 /login，未登入或未驗證時 client redirect；頁面只有無私人資料的 React shell，**真正的授權在 API 與 RLS**，不是依賴前端 redirect。保護 API 用 Authorization Bearer；每次呼叫 auth.getUser(token) 驗證，拒絕未驗證信箱。
- 帳號及資料模式改變時清資料與 dialog、遞增請求序號；舊帳號/舊請求的非同步結果丟棄。
- 註冊提供同一密碼確認，12–128 字元，至少一個英文字母與數字；Supabase Auth 設定也須啟用最短長度 12 與 letters/digits。密碼不落入訂閱資料、localStorage 自建資料或 log。登入舊帳號不額外限制 12 字元，以免鎖住 v0.3 已註冊使用者。
- 未驗證：不進入雲端資料頁，提示查收驗證信、重寄。重設：輸入 Email → 發出 reset → 點 recovery 回呼連結 → PASSWORD_RECOVERY 事件取得短期 session → 設新密碼、登出再登入。過期提示重新申請；回呼 URL 必須在 allow list。使用通用成功提示降低帳號枚舉。
- UI 全部 9 語，新增鍵位於 messages/source.tsv 及各 JSON；Supabase Auth 系統郵件模板本身由 Dashboard 管理，非本版本自動九語寄信（站內續費通知模板維持九語）。
- 重要：目前採 SPA implicit flow，回呼 token 在 URL fragment，SDK 驗證並移除。正式版建議改成 PKCE + SSR HttpOnly session cookies 並實作 CSRF；不要加入未受信任第三方 script。

## 2. 雲端資料同步
- Client → /api/[resource] Bearer → Supabase publishable/anon client 帶 JWT → PostgreSQL RLS。只有 cron、裝置 push 管理、帳號刪除使用服務端 service_role。
- 所有訂閱/付款/交易/attempt/history/reminder、語言、時區、幣別存資料庫。登入及 token 更新拉 snapshot，完成寫入後拉 snapshot，回到前景、連線恢復與手動重新整理時拉取；頁面可見期間每 5 分鐘輪詢。非 Realtime，跨裝置修改通常在下一次同步出現。
- snapshot 公共與使用者資料列表依穩定欄位分頁，最多 10,000 筆/表；歷史/交易/attempt/通知頁刻意顯示最近 200 筆，較早記錄仍留資料庫，不是刪除。大量資料日後做游標分頁/增量同步。
- 訂閱更新用 revision 樂觀並行鎖（expected_revision）：落後版本拒絕 409，請重新整理；確認續費的 request_id 與每期唯一索引避免重扣/重複交易。付款與偏好採 server-acknowledged last-write-wins（最後成功寫入生效）。不可把本機時間當真實交易時間。
- **刻意不使用樂觀畫面增刪**：等伺服器確認後關閉表單與更新 snapshot，失敗保留表單，不需重建舊畫面；不自動重送非冪等寫入。斷線時已載入的畫面可看，雲端寫入拒絕並提示；沒載入則不能取得資料。原本 PWA opt-in 簡化離線快取僅項目名/日期/金額/幣別/狀態，不存卡號、帳號或付款方式；共享設備請勿開啟。重新連線或重新整理取得真實資料。
- localStorage local 模式與雲端獨立；不自動雙向同步、防止未授權上傳。

## 3. 一鍵遷移
1. 同一網站 origin、同一瀏覽器已有 v0.3 localStorage 資料 (renewflow.local.v1)。先完成雲端註冊/登入。
2. 設定 → 匯入本地資料。可勾選同時覆蓋語言、時區、貨幣及提醒時間偏好；預設不覆蓋雲端設定，不開啟 Email/Push，不改離線同意。備份預設保留。
3. prepareMigration 以 Zod allowlist 去除本機 user_id、共享 seed、圖示 binary 與未知欄位。上傳自訂 bank/services metadata、billing accounts、payment methods、subscriptions（包含軟刪除與狀態）、付款優先順序、交易、attempts、歷史、已送站內通知。歷史快照是原始本機歷史 ID 的稽核資料，不改寫內部快照 ID；正式雲端新歷史由 DB trigger 建立。
4. /api/migrate 再驗證、限制每列表 2,000、總計 5,000 筆與 2.8MB payload；003_cloud_sync.sql 的 import_local_data 由 auth.uid() 取得 verified user，advisory transaction lock 讓同帳號匯入串行。雲端 ID 由 owner+kind+source ID 生成固定的 v5 格式 UUID；seed 以 seed_key 查雲端公開 catalog；不可跨帳號引用。local_import_receipts 是每 source key 的匯入憑據。
5. 同一來源 ID 重試時整筆跳過，保護雲端當前版本。不同 ID 即使文字相同不自動合併（避免兩個相同方案被誤合併）。新本地資料可下一次匯入；已匯入的本地修改不會蓋掉雲端，付款順序衝突可能整批回復。獨立 Cloud transaction unique cycle 保護重複交易。
6. 一次 RPC 整批 transaction：所有資料、憑據及偏好一起 commit；任一錯誤全部 rollback。收到失敗狀態顯示失敗數；timeout/未知結果不假定未提交，保留本地並安全重試。顯示新增、跳過、失敗筆數（總數包含所有資料列，不只訂閱）。
7. 若勾清除，且伺服器確認全部成功、筆數相符、本地 raw 字串尚未變更、無自訂圖示，才清除 localStorage。自訂圖示檔案這版不自動遷移，留本地備份並提示手動重傳；自訂服務名稱/類別保留，以 monogram 表示。不同 origin 資料不會被跨網站讀取；先在相同部署 origin 使用本地模式，再切雲端。
8. 站內已送提醒匯入時不再發一次；未來提醒按雲端排程重建，舊 Email/Push delivery 不匯入。

## 4. RLS 與資安
- 001_schema.sql：各使用者資料表 RLS，owner_read using(user_id=(select auth.uid()))，profile/billing/payment owner insert/update with check；服務/機構 public seeds 可讀，自訂資料 owner only。訂閱、歷史、交易、提醒的 write 走 security definer RPC，函式固定 search_path 且 revoke PUBLIC execute，使用 auth.uid()。跨帳號 reference 用複合 FK，catalog scope trigger 檢查公共或本人自訂。push secrets、delivery 不授權一般使用者直接讀。
- 003_cloud_sync.sql：匯入 receipts RLS owner_read，只有 RPC 寫入；匿名不可呼叫，verified auth user 檢查；account purge 函式不得授予 anon/authenticated；auth.users BEFORE DELETE 清除本人資料，雲端 Auth hard delete 與 DB cleanup 在同一 DB 交易。
- 帳號刪除：設定頁輸入目前密碼及確認 → API 再驗證帳號與密碼（不能替別人指定 user_id）→ 刪除該 user 的 custom-icons → admin Auth hard delete → trigger 清除資料、登出、清本地雲端 cache。本地備份保留。Storage 與 Auth 不是跨服務原子交易，若後段失敗可能已刪圖示、帳號/DB 仍存在，請重試；正式上線前需驗證真實 Storage/Auth、JWT 撤銷與清理流程。
- SQL injection：API Zod 驗證，Supabase SDK 參數化查詢及 RPC JSON，不拼接不受信任 SQL。URL 輸入限 HTTPS，React escape，不用 dangerouslySetInnerHTML，禁止 SVG 自訂上傳，X-Content-Type-Options/nosniff、X-Frame-Options/DENY。Auth token 仍為 JS 可讀，XSS 是關鍵風險；部署前配置與測試 nonce-based CSP、依賴掃描，不載入任意第三方程式。v0.4 尚無完整 nonce CSP。
- CSRF：API 不用 cookie 認證，必須明確 Authorization Bearer、不開 CORS、無具副作用 GET（snapshot 可能初始化 profile）；攻擊網站不能自動附 token。Cron 另用 timing-safe CRON_SECRET；若切到 cookie SSR 須加 Origin/CSRF token。
- Rate limit：Supabase Auth 自帶服務端驗證、登入及寄信頻率限制；UI 按鈕 busy + 1.5 秒基本冷卻（不是防暴力破解），正式部署在 Auth Dashboard 調整 rate limits、啟用 CAPTCHA/防濫用、Vercel WAF 或 API gateway、監控 429。API 沒有自行分散式 rate limiter；import 限量、同帳號 serial。預設 Auth email 服務最多 2 封/小時、僅專案團隊收件地址，公開服務必設 custom SMTP。
- 敏感資料：僅付款暱稱、卡末四碼、銀行與卡類；絕不輸入完整卡號 PAN/CVV/OTP/網銀密碼。帳號欄位填識別暱稱。資料仍須 TLS 和檔案/DB備份與存取治理；localStorage 未加密。

## 5. 免費方案容量規劃（官方頁面核對 2026-12-24）
- Free: 500 MB DB、50,000 Auth MAU、5 GB 未快取 egress + 5 GB cached egress、1 GB Storage、2 個 active projects；閒置一週可能暫停。共享運算/記憶體下，容量並不等於能服務全部 50k MAU。
- Edge Functions 500,000 invocations/方案週期，免費每 worker wall-clock 上限 150s；本 App 不需要 Edge Functions，以 Vercel Route Handler + Supabase Cron pg_net 呼叫。Cron 官方建議最多 8 jobs concurrently，每個不超過 10 分鐘；使用單個 worker job、每分鐘最多 claim 10 筆，逾期不盲發，監控 backlog 與超時，不為每筆訂閱開一個 cron。Vercel 方案限制另查。
- 粗估一人 30 訂閱、120 筆/年交易、240 站內提醒、100 歷史，付款/帳號/索引等：約 0.3–1 MB/人·年（不是實測，會隨 JSON、索引、更新 bloat 改變）；以 250MB 可用預算估數百個這類使用者，留一半作共用 catalog、膨脹/維運。自訂圖示上限 1MB/張，建議壓縮至 20–100KB。
- 頻寬比 MAU 更可能先到上限：若每個 snapshot 150KB，每人每日 10 次約 45MB/月；5GB 未快取約 110 位同樣用量的使用者（不含其他流量）。實際以 Dashboard usage 測量；只在前景每 5 分鐘同步，暫不做 Realtime；後續用 delta/游標與 catalog cache。可降輪詢頻率/手動刷新。
- 閒置暫停會中止提醒、登入與同步，Dashboard 手動恢復。不要以無意義 ping 濫用免費方案或保證 keep-alive 有效；正常真實工作負載監控即可，重要提醒需付費常駐服務或另外在本機日曆備份；免費不保證可用性。定期合法備份及檢視配額，不使用假流量繞過規則。
- 參考官方（配額隨時可變）：https://supabase.com/pricing 、https://supabase.com/docs/guides/functions/pricing 、https://supabase.com/docs/guides/functions/limits 、https://supabase.com/docs/guides/cron 、https://supabase.com/docs/guides/auth/rate-limits 、https://supabase.com/docs/guides/auth/auth-smtp

## 6. 從零設定 Supabase、Vercel
1. Supabase Dashboard → New project，選地區、Free，保存 DB password（不可放前端）。測試/正式專案分開。
2. 安裝 Supabase CLI（依官方 https://supabase.com/docs/guides/local-development/cli/getting-started ），在專案根目錄執行 `supabase login`、`supabase link --project-ref YOUR_REF`、`supabase db push --include-seed`。會依序套用 001/002/003 與 supabase/seed.sql。若由舊 v0.3 升級只套用尚未套用的 migration；先備份，不可 reset production。也可全新專案 SQL Editor 依序執行三份 SQL + seed.sql（不要與 CLI 重複混用；手動套用時另外記錄 migration history）。RLS/Storage bucket 已包含在 001。
3. Authentication → Providers / Sign In → Email：Enable email signup、Confirm email 開啟；Password security 最短 12、英文字母＋數字。Authentication → URL Configuration：Site URL 用正式 HTTPS origin；精確 Redirect URLs 如 https://renewflow.example/auth/verify、https://renewflow.example/auth/recovery。開發另加入 http://127.0.0.1:3000/auth/verify、http://127.0.0.1:3000/auth/recovery（localhost 需另外列出）。不要用通用萬用 allowlist。
4. Authentication → Email/SMTP 設自訂 SMTP（驗證寄信域名、SPF/DKIM、停用會令驗證連結失效的 click tracking）、確認/重設模板保留 Supabase ConfirmationURL；不要把服務端 key 放信件。測試專案可先用團隊地址。官方：https://supabase.com/docs/guides/auth/passwords 、https://supabase.com/docs/guides/auth/redirect-urls 、https://supabase.com/docs/guides/auth/auth-smtp 。
5. Project Settings → API keys / Connect：Copy project URL + publishable key；service_role/secret 只 server。複製 .env.example 為 .env.local，填 NEXT_PUBLIC_DATA_MODE=cloud、NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY；若用 v0.3 legacy anon key 同樣可填 publishable 欄。填 SUPABASE_SERVICE_ROLE_KEY（需刪帳號、push、cron 時）。`npm ci && npm run dev`。
6. Vercel → New Project → Import Git repo → Next.js preset；Environment Variables 設上述以及 CRON_SECRET、VAPID、RESEND_API_KEY、EMAIL_FROM；public env build-time 注入，修改後 redeploy；server secret 勿加 NEXT_PUBLIC。設定 Auth Site URL 與 Redirect URLs 為部署的 https domain。不要 commit .env.local。
7. 站內／Email／Web Push 排程：沿用 supabase/cron/install.sql（見 docs/DEVELOPMENT.md）、Vault secret、HTTP handler；配置通知 channel、VAPID、Resend，Auth SMTP 與提醒 Resend 是不同用途。
8. 本機 Supabase CLI + Docker 可用 `supabase start`、`supabase db reset`（僅測試 DB）、Mailpit 收信；config.toml 已開 Email confirmation。正式上線前兩個真實帳號與兩裝置實測註冊、過期連結、refresh、登入/登出、RLS、重複匯入、失敗回復、刪帳號與私有 Storage、通知渠道。不要用真實付款資料做測試。

## 7. 驗證範圍
tests/auth-sync.test.ts：密碼、auth routing、錯誤 mapping、使用最新 access token、請求錯序/帳號隔離 guard、遷移 allowlist 與備份清除條件。tests/cloud-db.test.ts 用 PGlite 真正 PostgreSQL engine 執行三份 migration + seed，提供最小 auth/storage schema 與 JWT subject 模擬；驗證 RLS、遷移 idempotence/rollback、兩帳號及刪除 trigger。並非真實 Supabase/GoTrue/Storage。scripts/smoke-auth-browser.mjs 以 mock Auth/API 驗證 UI，實際結果見 TEST_RESULTS.txt。未實際寄信或部署至真實 Supabase/Vercel；實際 SMTP/refresh token rotation/Realtime/真實跨裝置/Storage 刪除/手機實機待測。
