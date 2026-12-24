# 續期簿 Renewflow｜完整開發規格 A–I

## 技術定案
Next.js 16 App Router（前後端同一 repo，Node route handlers）+ React 19 + TypeScript + Tailwind 4 + 原創 CSS + Lucide；Supabase PostgreSQL/Auth/Storage/Cron + Vercel。Email 用 Resend，Push 用 Web Push VAPID。採 Supabase Cron 而非 Vercel 免費方案 cron 來做每分鐘排程；Vercel 僅承接受密鑰保護的 worker request。shadcn/ui 可在完成可用骨架後導入，不是必要依賴。版本為 package.json 指定範圍，安裝後提交 lockfile 並鎖定安全修補版本。

## A. File tree
詳見 FILE_TREE.md。Next 動態頁面 app/[[...view]]/page.tsx 共用 client shell：/、/subscriptions、/calendar、/payments、/history、/notifications、/settings。
app/api/[resource]/route.ts 以 REST 路徑分派，app/api/cron/reminders/route.ts 為私有 worker。
components/Renewflow.tsx 目前集中放置功能元件，後續拆小型元件以便維護。
seeds/ 中 JSON 為 source of truth，npm run seed 生成 supabase/seed.sql，透過 CLI 套用。
所有檔名/欄位均英文；UI 預設繁中，另外八語透過等效 i18n Provider 動態切換，詳 docs/I18N.md。

## B. Database schema

完整可執行 SQL 草稿：supabase/migrations/001_schema.sql，請先在測試 DB 確認，不直接對既有 production 執行。
關鍵表：

| 表 | PK | 主要欄位、關聯 |
|---|---|---|
| auth.users | id UUID | Supabase 管理，勿建立自製密碼表 |
| profiles | user_id | 時區 IANA、D−1/D0 local time、channels、display_currency、offline_enabled、locale（002_locale migration） |
| currencies | code CHAR-like text | ISO code, numeric_code, 中英文、countries/country_names, pin_order UNIQUE, minor_units, active |
| institutions | id UUID | global seed / owner custom，country_code、kind、name、name_en、aliases、icon_path |
| services | id UUID | global seed / owner custom，name、category nullable、website、icon metadata |
| payment_types | code | card/wallet/carrier/transfer 等、名稱、圖示 |
| regional_methods | provider + region | types array、候選/已查證、來源 URL、核對日期、限制文字 |
| billing_accounts | id UUID | user_id、provider、帳號識別、store_region、management_url |
| payment_methods | id UUID | user_id、institution_id、type_code、last4、country_code、expiry_month/year、active |
| subscriptions | id UUID | user_id, service_id, plan/app_account/category、billing_provider、billing_account_id、store_region、管理網址、amount numeric(20,4)、currency、cycle_unit/interval、next_renewal_date DATE、anchor_day/EOM、billing_timezone、status、auto_renew、revision |
| subscription_payments | subscription_id+payment_method_id | user_id、priority UNIQUE per subscription，主要=1，備用>=2 |
| transactions | id UUID | user_id、subscription_id、cycle_date、request_id、amount/currency、付款方式、paid_at、status/source；confirmed 每期唯一 |
| payment_attempts | id UUID | subscription_id、cycle_date、payment_method_id、outcome、failure_reason、observed_at |
| subscription_history | bigint identity | before_data/after_data JSONB、event、created_at |
| reminders | id UUID | subscription_id、cycle_date、offset_days、channel、scheduled_at UTC、state、lease、claim_token，UNIQUE(subscription_id,cycle_date,offset_days,channel) |
| push_subscriptions | id UUID | user_id、endpoint UNIQUE、p256dh、auth_secret、active（只供受限 server 操作） |
| notification_deliveries | id UUID | reminder_id+target_key UNIQUE，per-device 或 Email delivery state |

RLS：所有資料表啟用；只開 authenticated owner read；公共種子只讀；私有目錄只能 owner 增刪改；付款與帳號資料 owner insert/update；訂閱、交易、歷史、提醒由經過授權檢查的 SECURITY DEFINER RPC/trigger 更新；固定 search_path，撤回 PUBLIC EXECUTE，cron claim 僅 service_role。跨帳戶關聯用 (id,user_id) composite FK。catalog owner/custom scope trigger 驗證。Storage bucket 私有，路徑首節必須為 auth.uid()，使用短期簽署 URL。保留刪除訂閱以便歷史追蹤，正式版需額外實作帳號資料完全刪除與保留期限政策。

## C. Seed

```json
{"code":"NGN","numeric_code":"566","name_en":"Naira","name_zh":"奈及利亞奈拉","countries":["NG"],"country_names":["Nigeria","奈及利亞"],"pin_order":1,"minor_units":2,"active":true}
```
```json
{"seed_key":"ng-bank-2","country_code":"NG","kind":"bank","name":"GTBank","name_en":"Guaranty Trust Bank","aliases":"","icon_path":"/payment-icons/ng-bank-2.svg"}
```
```json
{"seed_key":"svc-example","name":"ChatGPT","category":"ai","aliases":"OpenAI","website":"https://chatgpt.com","icon_path":"/brand-icons/svc-example.svg","icon_status":"monogram","icon_source":"original text monogram","icon_candidate":"https://chatgpt.com/favicon.ico","license_note":"示意；正式資產須核准"}
```
實際穩定 seed_key 與所有資料在 seeds/*.json。服務名稱/別名自動分類。自訂機構及服務分 owner；未有圖示則首字母。

幣別：初始資料從環境 ISO 4217 資料檔匯入、用 Intl.DisplayNames 補繁中、人工補 XCG/ZWG 並將部分歷史碼標 inactive；這只是一份可運作的 bootstrap，不聲稱經官方最新 List One 全部逐筆驗證。正式版下載 SIX 維護機構 Current Currency & Funds List One XML 和選用 Historical List Three XML（https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html），執行：
```bash
python scripts/import-iso.py list-one.xml list-three.xml
node scripts/localize-catalog.mjs
npm run seed
```
List One 決定 active，歷史碼保留以支援舊交易；國家名稱採 XML 的 entity，再補 country code/繁中區域名稱。上線前比對國家映射和 minor units。ISO 基金、貴金屬、測試碼等是特殊代碼，不是一般法定支付貨幣；產品可加標籤，不保證能付款。10 個 pins 依需求：NGN TRY PHP IDR INR TWD CNY HKD MYR SGD；其他按 code；可依代碼、英中名稱、國家搜尋。

圖示：初版每項自帶本地 SVG 字母識別（不複製品牌標誌）。正式品牌圖示採官方 brand resources/favicon 或 Simple Icons，逐一核對品牌/商標授權、來源、可使用範圍，取得允許的 raster 原始檔，再以 `node scripts/approve-brand-icon.mjs services <seed_key> local.png https://official-source.example/ "permission note"` 導入；記錄 approved-icons.json、更新 seed、上傳。Simple Icons 專案 CC0 不等於每個標誌自由使用。自訂 PNG/JPEG/WebP 最大 1 MB、私人 Storage、先驗證 MIME 和大小；正式版應再檢查 magic bytes / decode/re-encode anti-malware。禁止上傳 SVG/HTML 以降低 XSS。圖示不表示官方合作。銀行與支付品牌同樣有本地可替換資產。

區域支付：regional-methods.json 提供 Apple、Google、Spotify、Netflix 的已核對或候選規則，含來源、地區、付款類型、限制。不是跨國扣款可用性保證；Spotify 依當地帳號結帳頁；Netflix 需選國家/地區；Apple/Google 以官方現行說明與訂閱資格。詳：
https://support.apple.com/en-us/111741
https://support.google.com/googleplay/answer/2651410
https://support.spotify.com/article/payment-methods/
https://help.netflix.com/en/node/116380

## D. 核心邏輯

| 程式 | 功能 |
|---|---|
| lib/renewal.ts | parseDate、anchorFor、nextRenewal、reminderDates；全程 UTC calendar arithmetic，不把月份當 30 天 |
| lib/catalog.ts | searchCurrencies、orderPayments；釘選順序、搜尋、唯一順序 |
| lib/platform.ts | 官方管理入口、安全 HTTPS、Push endpoint provider allowlist |
| lib/offline.ts | 明確同意才保存簡化快照、登出清除 |
| SQL next_renewal | DB 與 TypeScript 同樣 anchor 原則 |
| SQL save_subscription | 鎖住現有列、比對 revision、付款 ID 同帳號且唯一、更新日期等、原子寫入所有優先順序、history、reminders |
| SQL confirm_renewal | row lock + request_id + 每期唯一 confirmed；實付金額/幣別/方式記錄；更新下一期 |
| SQL record_attempt | 記錄觀察到的失敗/pending/unknown/成功；失敗改 payment_failed，並不扣下一張 |
| SQL set_subscription_status | 暫停、恢復、取消/expired/軟刪除；revision；排程隨狀態調整 |
| SQL sync_reminders | 由 profile/subscription trigger 驅動排程，使用本地日期與時刻 AT TIME ZONE |
| SQL claim_reminders | FOR UPDATE SKIP LOCKED、lease、claim_token、同一 job 不重複 claim |
| API cron route | 每個提醒 channel/target unique delivery、站內/Email/Push、過期裝置設 inactive、未知結果隔離 |

週期：1/3/6/12 個月、custom day 1–3650。日期以 DATE 而非 UTC instant；每月錨點 day=原訂閱日。1/31 → 2/28 → 3/31；2/29 年週期 → 2/28 → 閏年恢復。明確月底 toggle 則始終取該月最後日。若實際平台改週期，選新日期將重設 anchor_day；若不改日期只換付款方式與順序。取消/暫停不變更實際平台，停止未送提醒。恢復時請先校對平台當前日期；若過期，畫面呈現待確認而非虛構已扣款。編輯價格不算交易，不推進週期。

當天確認流程：D0通知 → 開啟訂閱 → 確認續費成功 → 實際金額、幣別、付款方式、付款日期、選填平台下一期日期 → SQL atomic transaction → 新週期與提醒。沒確認不自動推進；待確認保留在總覽，即使過期也可處理。確認以原 cycle_date 去重，不依 UI 當前日期。付款日期欄位目前採手動日期 + 裝置時區中午換算 timestamp，代表使用者記錄的日期而非精確銀行扣款時刻；後續可新增 paid_on DATE 與可選的精確 paid_at。
主付款失敗 → 使用者在平台確認或修改 → 記錄付款嘗試（失敗/未知/成功）→ 第二、第三順位由使用者觀察填寫 → 如實收到成功再確認週期。不存在 PAN/CVV、交易 SDK、代扣權限。

提醒：每個 user 依 profile timezone（預設 Asia/Taipei）採兩個 local clock（可獨立設定，預設 09:00）；將 renewal date − offset + local time 換成 timestamptz。帳單時區單獨保留，日期以服務商標示日為準。新加入但當天時間已過會允許同日補送；跨日失效的提醒不再追送，待確認仍留在 dashboard。DST 解析採 PostgreSQL timezone 規則；測試後可加明確政策。

防重複：unique reminder key + claim_token + SKIP LOCKED；Email 用 Idempotency-Key；Push topic/tag；notification_deliveries per target unique。成功即停止，逾 lease 變 unknown 並人工對帳。外部網路發送非 DB transaction，因此不能保證 provider exactly-once。此版採 conservative at-most-one delivery attempt：provider timeout/不明不盲目重試；正式版新增可判斷確定未送出時重試（例如明確 429 + Retry-After）與 dead letter 管理。重排與發送極短競態仍需 E2E 驗證；已送出的通知不能撤回。更改設定不會重發已送同一 key。所有 Email/Push 內容預設泛化，不顯示帳號及卡號。

## E. API 合約

共通：Authorization Bearer Supabase access token；server 驗證 JWT 的實際 user；Zod 驗證輸入；RLS + RPC。回傳 JSON，400 input/database validation、401 unauth、409 revision/cycle conflict、404 路徑不存在；正式版建議使用 error codes 而不是 DB 原始錯誤字串。Cron 使用獨立 CRON_SECRET。下面的 UUID 由本人的 catalog/subscription 資料取得。

| Endpoint | Method | 輸入 | 輸出 / 權限 |
|---|---|---|---|
| /api/snapshot | GET | 無 | 本人 profile、目錄、訂閱、付款、提醒、最近歷史；需登入 |
| /api/subscriptions | POST | {subscription, payment_ids[], expected_revision}；完整 subscription body 見 route Zod schema | subscription row；本人 |
| /api/status | POST | {id,status,revision} | subscription；本人 |
| /api/confirm | POST | {id,cycle_date,request_id,amount,currency,payment_id,paid_at,next_date} | 最新 subscription；本人；冪等 |
| /api/attempts | POST | {id,cycle_date,payment_id,outcome,reason} | attempt row；本人 |
| /api/payment-methods | POST | {id?,label,institution_id,type_code,last4,country_code,active} | 新增/更新 payment；本人 |
| /api/billing-accounts | POST | {provider,account_label,store_region,management_url} | 帳號 row；本人 |
| /api/institutions | POST | {name,name_en,country_code,kind} | 私有機構；本人 |
| /api/services | POST | {name,category,website,icon_path} | 私有服務；本人 |
| /api/icons | POST multipart | file PNG/JPEG/WebP ≤1MB | 私有 storage path；本人 |
| /api/icon-url | POST | {path} | signedUrl 15 分鐘；本人 |
| /api/locale | POST | {locale} | 儲存本人語言偏好；允許 9 種 enum；不重排提醒 |
| /api/settings | POST | {timezone,reminder_time,day_before_time,renewal_day_time,channels,display_currency,offline_enabled} | profile；本人 |
| /api/push | POST | {endpoint,keys:{p256dh,auth}} | {id}；本人，server-owned endpoint 防跨帳號接管 |
| /api/push-disable | POST | {endpoint} | {ok:true}；本人 |
| /api/read-reminder | POST | {id} | {ok:true}；本人 |
| /api/cron/reminders | POST | {} + Bearer CRON_SECRET | {claimed}；只有 worker |
| Supabase Auth | SDK | Email, password / verification | session；不使用自行實作密碼 |

實作 Zod 定義、SQL RPC 實際參數在程式。不透過 client service_role。

## F. UI 頁面及表單

| Route | 頁面 / 元件 |
|---|---|
| / | Dashboard：有效訂閱、7 天內及逾期待確認、失敗、原幣已確認支出 |
| /subscriptions | 搜尋訂閱卡片；新增、編輯、確認續費、付款/改期、備用失敗、取消、暫停、恢復、刪除、官方管理連結 |
| /calendar | 月曆、切換月份、日期事件、進確認流程 |
| /payments | 卡片/錢包管理、支付類型圖示、銀行搜尋、自訂機構 |
| /history | 交易、付款嘗試、before/after 變更歷史 |
| /notifications | 站內通知、標記已讀、跳確認 |
| /settings | 九語選擇器（即時）、時區、D−1/D0 時間、管道、顯示幣別、PWA、Web Push、離線、服務目錄、登出 |
| /offline.html | read-only 離線快照，不可修改訂閱 |
| Auth gate | 未登入顯示 Email/password 登入與註冊、語言選擇 |

重要元件實際置於 components/Renewflow.tsx：CurrencyPicker、ServicePicker、IconTile、PayLabel、SubscriptionForm、ConfirmForm、PaymentForm、AttemptForm、CustomCatalog、SettingsForm、Calendar、Renewflow shell；PwaControls 獨立。正式版可拆檔、加入 accessible dialog focus trap、進階搜尋、伺服器分頁（目前 snapshot 歷史以最新 200 筆為上限、其他表受 Supabase max_rows 限制）、大量資料效能。

### 條件式欄位

| 欄位 | Apple / Google | 直接訂閱 | 其他 |
|---|---|---|---|
| 服務 | 必填 | 必填 | 必填 |
| Apple ID / Google 帳號 | 必填（識別名稱，不是密碼） | 不顯示 | 可後續擴充為平台帳號 |
| App 內帳號 | 選填 | 帳號識別必填（可使用暱稱） | 選填 |
| Plan | 必填 | 選填 | 選填 |
| Category | 自動帶入/選填 | 同 | 同 |
| 金額、幣別、週期、續費日、時區 | 必填 | 必填 | 必填 |
| 商店/付款地區 | 選填 | 選填 | 選填 |
| 主要付款方式 | 付費時必填 | 同 | 同 |
| 發卡銀行和卡片末四碼 | 付款類型為 card 時必填 | 同 | 同 |
| 付款類型 | 必填（card、wallet 等） | 同 | 同 |
| 備用付款方式 | 選填 0..N | 同 | 同 |
| 官方管理 URL | 預設對應平台 | 選填，自訂官方網址 | 選填 |

非卡支付不用末四碼；例如 Apple Account Balance、電信代扣、禮品卡、PayPal、區域錢包，仍能記錄主要/備用方式。不會強迫把電子錢包填成銀行或信用卡；地區相容性是提示並連官方來源，不硬封鎖。

## G. PWA

app/manifest.ts 產生 manifest.webmanifest，display standalone/id/scope/start_url/theme/icons，192/512 與 maskable PNG。
public/sw.js 只快取離線 shell 和公共離線資產，不快取 API/Auth 或私有 HTML；Network-first navigate，失敗顯示 offline.html。精簡 offline snapshot 由使用者 opt-in，存 localStorage，僅名稱、續費日期、原幣金額、狀態；不保存卡號、帳號、Email 或 token 到 snapshot。Shared device 不建議。登出/停用清除，離線頁也有清除按鈕。Auth SDK 本身會儲存 session，正式版應評估 HttpOnly cookie SSR 實作和離線資料加密策略，不能宣稱本地加密。

PwaControls 由使用者點擊 requestPermission → navigator.serviceWorker.ready → pushManager.subscribe(VAPID public key) → API /push → private DB endpoint/keys；settings 勾選 push。worker 使用 web-push；到期裝置 404/410 停用。Push payload generic、tag、click 跳回訂閱列表。iOS/Android 步驟見 MOBILE.md。HTTPS production、localhost dev；首次須在線載入以註冊 SW/離線檔案。

## H. 開發及部署 checklist

### 1. 本地準備
- 安裝 Node >=22.13、npm、git、Docker（若 local Supabase）、Supabase CLI。
- npm install，產生 lockfile，npm run messages（若修改翻譯來源），npm test、npm run typecheck、npm run build。
- supabase start / supabase db reset（僅本地測試 DB，切勿對 production reset）。
- 填 .env.local，啟動 npm run dev；建立 A/B 帳戶驗證 owner isolation。
- 用 SIX 官方最新 XML 更新幣別 seed；先核對 /seed.sql SQL diff。

### 2. Supabase 雲端
- 建立新 Supabase 專案。設定 Email Auth、自訂 SMTP、Site URL 和 redirect allowlist；避免匿名註冊濫用。
- `supabase login`、`supabase link --project-ref YOUR_REF`、`supabase db push --include-seed`；或 SQL Editor 先 001_schema.sql、002_locale.sql，再 seed，僅新專案。
- 驗證 RLS、RPC、私有 bucket、種子、登入和交易。資料庫 backup 及監控。
- Dashboard Vault 建立 renewflow_url (Vercel HTTPS 站台根網址)，renewflow_cron_secret（勿貼在 SQL repo）。
- 啟用 pg_cron 與 pg_net，執行 supabase/cron/install.sql。確認只有一份 job；檢查 cron.job_run_details、pg_net result。負載上升改 durable queue/多 worker。
- 為 VAPID 建立金鑰：`npx web-push generate-vapid-keys`，保存 private key，public key 提供 browser。
- Resend 驗證寄件網域（DNS）、建立 server-only API key。

### 3. Vercel
- 在自己 Git repository 匯入專案；設定 Framework Next.js、Production root。
- Environment Variables 設以下變數，client public key 以 NEXT_PUBLIC 開頭，其餘 server only。
- Deploy，取得 HTTPS URL；更新 Supabase Auth Site URL、Vault URL，確認 cron header。
- 驗證 PWA manifest、SW、推播及 Email、確認付款、重排、跨帳號 RLS。
- Production 前解決 docs/QA.md 尚未驗證項目、建立 staging、CI、DB migration rollback 與版本化。

| Environment variable | 秘密 | 用途 |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | 否 | Supabase 專案 URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | 否 | browser / RLS public key |
| SUPABASE_SERVICE_ROLE_KEY | 是 | worker 及 push endpoint ownership only |
| CRON_SECRET | 是 | cron Bearer 授權，和 Vault exact match |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY | 否 | browser PushManager |
| VAPID_PRIVATE_KEY | 是 | Web Push 簽署 |
| VAPID_SUBJECT | 否 | mailto: contact |
| RESEND_API_KEY | 是 | Email provider |
| EMAIL_FROM | 否 | 驗證過的寄件人 |

### 4. 手機打包
iOS 主畫面安裝與通知先驗證；Android TWA Bubblewrap → signed APK/AAB → assetlinks；需原生 API 的話另開 Capacitor 客戶端。見 MOBILE.md。

## 九語 i18n 補充

messages/ 下有 9 份 JSON（zh-TW/en/ja/ko/th/id/es/pt/vi），254 個共用 key。登入前依裝置語言，登入後讀 profiles.locale；語言的明確選取即刻更新 Provider/localStorage，登入時以 /api/locale 同步；離線待同步語言保留。站內、Email 和 Web Push 由使用者偏好挑選同一翻譯模板；local date / amount 顯示透過 Intl，保留 ISO 原始資料和專有名詞。詳 docs/I18N.md。

## I. 後續逐檔補齊順序

| 優先級 | 檔名／範圍 | 工作 |
|---|---|---|
| P0 | package-lock.json / CI | 已安裝依賴、build/typecheck；持續整合 CI 與擴充瀏覽器測試 |
| P0 | supabase/migrations + docs/SQL_SMOKE_TEST.sql | 實際 DB reset/RLS/RPC/並行測試，修正 migration 相容性 |
| P0 | seeds/currencies.json + import-iso.py | 下載 SIX List One 正式匯入；國家 mapping/小數核對、特殊代碼標記 |
| P0 | public/brand-icons、payment-icons、approved-icons.json | 將文字 placeholder 逐一替換獲合法核准的官方資產 |
| P0 | seeds/regional-methods.json | 按官方地區 / 帳號結帳頁完整查證、版本更新；目前是部分 verified + candidate |
| P0 | app/api/cron/reminders/route.ts | 實機通知、批量/確定失敗重試、監控、dead letter；避免在狀態重排時發送舊提醒 |
| P0 | messages/*.json + components/I18nProvider.tsx | 各語母語審校、實機語言切換與通知驗證、第三方 auth/原生瀏覽器提示語言政策 |
| P1 | components/*.tsx | 拆分元件、accessibility focus、form errors、Zod client schema、付款帳號管理頁、分頁 |
| P1 | lib/money.ts + FX table | decimal-safe 金額統計、實際結算匯率/手續費、預估 TWD 月/年支出；目前只列原幣實付 |
| P1 | mobile / pwa | APK 簽署與驗證、iOS 實機、optional native Capacitor wrapper |
| P2 | app/api/import+export | CSV/Excel 帳單匯入匯出、交易退款、歷史訂閱搜尋、交易編輯與 undo policies |
| P2 | admin/ | 對帳 unknown、排程 backlog、失敗 retry、品牌/匯率資料來源維護 |

正式工作仍需網域、Supabase/Vercel、VAPID、Resend 等帳號/設定，並不包含第三方帳單自動讀取或付款。

## v0.3 本地模式
無 Supabase URL/key 或 NEXT_PUBLIC_DATA_MODE=local 時使用 lib/local-store.ts；與雲端模式共用表單及翻譯，語言偏好同步至本地 profile 與 localStorage。站內提醒開啟 App 時檢查；無背景 Email/Push。兩種模式資料互相獨立，不做自動雙向同步；v0.4 可手動匯入。詳 README.md 與 docs/TEST_RESULTS.txt。

## v0.4 更新
Auth/Cloud Sync 及一鍵遷移見 [AUTH_CLOUD_SYNC.md](AUTH_CLOUD_SYNC.md)，最新測試紀錄見 TEST_RESULTS.txt；本文件其他內容為原始架構與歷史狀態。
