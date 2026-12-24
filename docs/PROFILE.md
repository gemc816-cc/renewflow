# Renewflow v0.5 — 我的 Profile / 帳號

## 1. 入口、版面、使用體驗
- /profile：桌機側邊帳號卡（頭像、顯示名稱、@username，無名稱時為本地模式）、Profile 導覽、設定頁入口；手機版頂部小頭像及底部橫向可捲動導覽。沿用 v0.4 淺色綠系設計（尚無 dark theme，不聲稱有）。
- Profile header 大頭像、display name、@username、Email、已驗證徽章、加入時間與本地/雲端標識；個人資料、帳號資訊、Email/密碼、安全、危險區五區錨點。Responsive CSS、鍵盤 focus、label、aria-invalid/aria-describedby、live status/error。表單保存按鈕依有效性/忙碌/dirty disabled；直接顯示欄位錯誤及整體成功/錯誤。
- Profile 欄位未存、頭像預覽、密碼/Email/刪除確認等輸入會提示 unsaved。App 導覽、前往設定、模式切換及離開頁面 beforeunload 有確認；瀏覽器返回 popstate 嘗試恢復路由，因 Next/browser 的歷史路由限制，取消返回不保證保留所有表單；不要將未保存資料視為已保存。
- 更新成功後 immediate merge 到父層 snapshot（側邊/頂部/設定入口更新）再拉雲端 snapshot；跨裝置遵循 v0.4 前景/五分鐘 polling，非即時 Realtime。每種模式資料獨立。
- UI 沿用 9 語，355 keys × 9，新增 101 keys（請母語審校）。

## 2. Profile 欄位
| 欄位 | 規則 |
|---|---|
| display_name | trim，1–60 Unicode 字元，不得只有空白或控制字元 |
| username | trim、lowercase 正規化；3–30 ASCII 小寫英數、底線、點，首尾必須英數 |
| 保留字 | admin, administrator, support, renewflow, root, system, security, help, staff, api, login, account, profile, settings, moderator, official |
| bio | 選填、trim、200 Unicode 字元 |
| avatar_path | 雲端私有 bucket 路徑 user_id/UUID.jpg，空值顯示首字母 |
| local avatar_data | 壓縮 JPEG Data URL，只有本地模式 |
| username_changed_at | 7 天冷卻（第一次可變更），DB 時間優先；本地依裝置時間 |
| created_at | 雲端取 Auth created_at，本地取初始化/升級時間 |
| updated_at | DB trigger |
| password_changed_at | Renewflow Profile 密碼變更成功後紀錄；外部及忘記密碼流程未必更新，無紀錄顯示未知 |

username_available RPC 僅回傳布林值，不回傳 user_id/Email；前端 350ms debounce、請求序號忽略過期回應；DB lower(username) UNIQUE 為最終裁決。username cooldown/驗證在 save_profile RPC + trigger/constraint，防止直接寫欄位或競態。可用性不代表保留名稱；儲存衝突顯示已被使用。local mode username 僅裝置內，不向雲端保留。

## 3. 頭像
- 來源 JPEG/PNG/WebP，最大 8 MiB，寬高 32–4096 px；瀏覽器 createImageBitmap + Canvas 將中間最大正方形裁切為 256x256 JPEG（白底填透明；不保留 EXIF；最終 ≤180 KiB）。預覽後才上傳；可捨棄或移除。沒有手動移動裁切框。
- lib/profile.ts 可驗證 MIME/大小/JPEG SOF 尺寸；伺服器 sharp 再解碼及重編碼（拒絕不合規 JPG、限制 pixels）；本地存壓縮圖至 profile.avatar_data，localStorage quota error 保留原資料；無頭像時依 user_id stable 色彩與名稱首字母。
- 004_profile.sql 建立私有 avatars bucket、180 KiB limit、image/jpeg。RLS Storage select/insert/delete only authenticated owner 首節路徑；不允許任意目錄。新檔唯一名稱，先上傳新檔 → set_profile_avatar RPC CAS 以原 path 競態檢查 → 更新後移除舊檔。若 DB 結果未知先查 profile 再決定是否清理，無法確認則保留而非誤刪目前頭像；若舊檔刪除失敗顯示待清理，帳號刪除時遞迴清理所有個人頭像。直接 REST 上傳可能繞過應用圖像解碼，但 bucket MIME/size/RLS 仍適用；真實 Storage 待驗證。
- signed URL 有效 900 秒，僅自己的私有頭像可讀，不公開 profile 或圖片；重新拉 snapshot/頁面載入可更新。瀏覽器內存之外不額外保存雲端 avatar。
- 雲端 export 包含頭像 data（若讀取成功，否則 avatar_export_warning）；品牌自訂 icon 原檔不包含，僅 metadata。v0.4 本地匯入仍保留原策略，Profile 身分與頭像不自動遷移，若匯入選清除而有本地 icon/頭像，仍保留原備份。

## 4. Email 變更流程
1. /profile > Email 與密碼；目前 Email/verified 狀態來自 Auth getUser（不是可自行編輯的 profiles 值）。
2. 新 Email 必須合法且與舊信箱不同；輸入目前密碼。API 驗證本人 JWT，rate gate 每 action 5 次/15 分鐘，使用不同 ephemeral Supabase Auth client signInWithPassword 再驗證同 user ID，非資料庫明文密碼。
3. updateUser({email}, {emailRedirectTo: /auth/email-change}) 只向 GoTrue 發出要求；使用者看到 pending email（Auth user.new_email）；secure email change 開啟時新舊信箱都需確認。點連結後 Auth 處理 session，callback 導回 /profile，重新 getUser 顯示結果；舊/新驗證信過期或錯誤提示重新申請。
4. 重寄：輸入目前密碼，使用 auth.resend(type=email_change,email=pending)。實際雙信箱重寄行為需測試 hosted GoTrue；預設 Auth SMTP 限制及自訂 SMTP 仍適用。
5. 取消：GoTrue SDK 暫無文件化取消 API，因此使用 service_role-only cancel_pending_email RPC（須再次輸入目前密碼）。只在 auth.users 的 email_change 等 5 欄相容時，原子比對本人待確認 Email 並清空 pending/token_new/token_current/confirm_status/sent_at，**不更動目前 Email**；SQL 測試已驗證字串與 token 欄位。因 auth schema 是 GoTrue 內部實作，升級前需用真實 staging 測試連結已失效及雙信箱狀態；不相容 fail closed，顯示無法安全取消，不假裝成功。確認與取消競態時若已確認，取消會拒絕並需重新取得狀態。
6. Auth email 真正變更時，auth.users trigger 記錄 email_changed，不記錄地址內容到 log；GoTrue 自訂安全 Email 通知模板（若方案支持）由 Dashboard 開啟，未由本版另寄安全 Email。不要把驗證連結或 token 放 log。
7. API 回應已存在地址使用通用 unavailable 提示，避免提供其他帳號資訊。

## 5. 密碼、安全、工作階段與 MFA
- 目前密碼、兩次新密碼；12–128、至少一個英文字母與數字，顯示/隱藏及 checklist。同舊密碼拒絕，服務端同樣驗證。先 reauth，updateUser(password,current_password) 後記安全紀錄；預設勾選撤銷其他工作階段，admin signOut(original JWT,others)。若撤銷失敗，明確顯示密碼已改、撤銷待重試。
- 安全頁顯示本人目前瀏覽器類型、Auth last_sign_in_at（不是精確 session 建立時間）、驗證狀態、最後記錄的密碼變更、最近 20 筆 security events；重新驗證密碼後可撤銷其他裝置 refresh tokens。沒有臆造所有裝置清單或位置；已發出的 JWT 至到期可能仍有效。Supabase 本身密碼變更可能撤銷其他 session，需 hosted 驗證。
- TOTP/MFA **保留可讀狀態，完整流程未實作**：檢查 Auth verified factors；若外部已開 MFA，Profile 敏感操作拒絕，尚無登入 AAL2 challenge/verify、啟用、停用或 recovery codes。不要開 production MFA。本版不將 factor secret 或 recovery code 存 public tables；未來需實作 Auth MFA enroll/challenge/verify/unenroll + AAL2 RLS、敏感操作近期 AAL2，才可開啟。OAuth 尚未開啟；非 email provider 顯示說明而不顯示壞掉表單。
- profile_security_events: owner-only RLS、immutable to authenticated; event enum without email/password/token; profile_action_limits owner FK, RLS no authenticated read/write, service role rate_check. Sensitive endpoints are rate-limited at DB; username check 60/min, profile save 20/min. Supabase Auth 自身的服務端 rate limits 仍有效；不包含 IP-based 分散式 API rate limit 或 CAPTCHA。App server 的 reauth client 不持久儲存 token，finally 局部登出。
- service role 只在 lib/server.ts / profile-server.ts 及既有 cron/server；client 只 publishable key。React escaping，無 innerHTML，HTTPS 驗證，Bearer-based handler（無 cookie CSRF），Zod allowlist；正式站仍需 CSP、WAF、dependency audit、HTTPS 與監控。

## 6. 匯出、登出與刪除
- 個人資料帳號資訊與危險區都有 JSON export。雲端以 RLS owner 篩選各私人表，分頁，包含軟刪除與完整交易/提醒/歷史/安全事件、Profile/帳號 metadata、如可讀則 avatar；不含 Auth tokens、密碼、push secrets。單表上限 50,000，超過拒絕而非靜默截斷；原始自訂服務圖示檔不含，匯出 profile avatar 可能有 warning。Local export 為完整 localStorage DB（包含本地圖片），請妥善保存，JSON 未加密。畫面交易統計依 snapshot 最近 200 筆，export 非此限制。
- 登出：明確確認，清除當前 session/離線快取、原 v0.4 裝置 Push subscription 清理；雲端紀錄與本地備份保留，導回 /login。未登入直接到 /profile 仍導回登入。
- 雲端刪除：立即永久刪除，無冷靜期。輸入目前密碼、DELETE 或精確 username + checkbox + 最後確認。服務端重新驗證 token、密碼、確認字、限制頻率，先以 user_id 遞迴清 avatars/custom-icons，再用 Admin Auth hard delete；既有 003 trigger 與 004 owner FK cascade 清除訂閱、交易、歷史、安全事件、rate counters 等。Storage 與 Auth 非單一事務，若後段失敗可能已刪圖示；需重試並 staging 驗證。不得刪別人帳號。
- 本地刪除：同樣輸入確認字及 checkbox，但無密碼/雲端操作，重設本地資料為空的新 DB，清 offline cache，保留語言使用偏好；匯出在前。帳號、資料庫或跨瀏覽器資料不受影響。

## 7. Migration 與部署設定
- 從 v0.4 升級：備份資料庫，套用 **004_profile.sql**；既有 profiles backfill username/display name/created_at（name 預設 Renewflow，username user_ + UUID 片段，碰撞重試），有 TWD seed 時也 backfill 無 profile 使用者；沒有 seed 的新專案等首次登入建立。舊資料/匯入流程維持相容；profiles 的 direct INSERT/UPDATE 僅授權原本偏好欄位，個人資料透過 RPC。
- 全新專案按 001–004 + seed；supabase db push --include-seed。不要對 production reset。Supabase Storage bucket avatars 由 SQL 建立，確認 Private、JPEG、180 KiB、owner policies，不能改為公開。
- Dashboard Auth > Email: Enable signup/Confirm email、Secure email change（double_confirm_changes）啟用，密碼 12 字元及 letters/digits；自訂 SMTP（舊/新信箱信件、安全通知模板）。Redirect URLs 新增 http://127.0.0.1:3000/auth/email-change 與對應正式 HTTPS 路徑；保留 verify/recovery。Site URL 必須正確。MFA 暫勿開啟。
- Supabase Functions: profile rate / audit / cancel 僅 service_role，普通使用者不能呼叫。SUPABASE_SERVICE_ROLE_KEY 伺服器必設，絕不 NEXT_PUBLIC。Vercel 需 Node runtime（sharp）及 build-time public env，重新部署；見 AUTH_CLOUD_SYNC.md。Auth SDK/Storage 真實驗證連結、pending cancellation、JWT expiry、Email 通知、跨裝置及手機待 staging。
- 官方文件參考：https://supabase.com/docs/reference/javascript/auth-updateuser 、https://supabase.com/docs/reference/javascript/auth-resend 、https://supabase.com/docs/reference/javascript/auth-signout 、https://supabase.com/docs/reference/javascript/auth-mfa-enroll 。實際執行紀錄 TEST_RESULTS.txt。
