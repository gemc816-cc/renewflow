# Renewflow v0.5.0
- 新增 /profile 五區與桌機/手機/設定入口、頭像壓縮預覽、名稱/username/bio、資訊與 export。
- SQL 004_profile.sql：欄位/backfill、case-insensitive unique、7 天冷卻、RPC/RLS、private avatars、security events、rate limit、Auth email cancel/confirm audit。
- Cloud sensitive API reauth、Email change/resend/cancel、password change/revoke-other-sessions、強化 delete-account；本地 Profile/JSON export/delete-local。
- 9 語各 355 鍵，新增 101；保留 v0.4 既有功能；新增 profile tests 與 2 組 browser smoke。
- TOTP/MFA 僅顯示狀態、未完整實作；hosted GoTrue/Storage/SMTP 等仍待真實 staging。詳 PROFILE.md。

# Renewflow v0.4.0
- Auth：登入/註冊/驗證/重寄/忘記密碼/重設/登出；12–128 字元密碼規則；保護頁面/API、持久 session、模式切換、帳號刪除。
- 雲端：Bearer SDK/RLS，按 owner 隔離、前景每 5 分鐘與焦點/重連更新，revision 衝突、server ack、無離線寫入佇列。
- 遷移：Zod allowlist + PostgreSQL atomic RPC、seed mapping、固定 owner UUID、receipt 去重、報告與可選清除備份；自訂圖示需手動重傳。
- SQL 003_cloud_sync.sql，RLS import receipts、刪除 trigger；PGlite 實際 PostgreSQL 測試。
- messages 9 × 254 keys，保留原 v0.3 所有 26 核心測試，新增 Auth/同步/遷移測試及瀏覽器 script。
- 真實 Supabase Auth/SMTP/Storage 尚未部署驗證；詳 AUTH_CLOUD_SYNC.md、TEST_RESULTS.txt。

# Renewflow v0.3.0
- v0.1 → v0.3：保留原 13 項核心測試和訂閱功能，加入九語字典、語言偏好、Intl 格式與 7 項 i18n 測試。
- v0.2 → v0.3：修正 9 處 TS18047（含最初回報 6 處），保留 strict；明確檢查可空查詢資料、通知收件人、delivery id，穩定收窄 UI snapshot。
- 新增免 Supabase 本地模式、前景站內提醒、6 項本地資料測試、真實 Chromium smoke runner；未配置雲端也可啟動。
- 九份 JSON 每份 219 個翻譯鍵；更新 offline 字典與 SW 快取版本。
- package.json / lockfile 版本 0.3.0；新增已鎖定依賴套件和 README 雙模式步驟。
- 雲端模式維持原架構，但尚未實際部署、驗證 migration/RLS、Web Push 或 Email。
- 本地資料獨立於雲端，無背景通知；無實際金融扣款。

## v0.6.0
- Capacitor 7 Android 原生專案，固定 com.renewflow.app，Vite 本地離線靜態共用 UI；遠端 HTTPS API 與 PKCE 深連結。
- GitHub Actions/Codemagic debug APK、Android 簽署設定、原生 icon/splash、Share 匯出、Web Push 不支援提示。
- 新增 Android 文件與 callback/origin 測試；保留 v0.5 Web/SQL、9 語言、Profile。

## v0.7.0
- iOS 原生 Capacitor 7.6.11 CocoaPods 專案、品牌 asset、URL scheme、iOS CORS、PrivacyInfo、原生安全區/生命週期/匯出共用。
- GitHub macOS unsigned IPA 和手動 paid TestFlight workflow，Codemagic 同等選項；iOS 16.4 最低版、SDK 26+ CI。
- PWA iOS 主畫面與 Web Push 九語說明、Apple icon、safe area、公共靜態資產快取、離線只讀快照。
- iOS custom origin 強制 PKCE S256（不支援時引導 HTTPS）、UUID secure random fallback、保留 flow id；原有 Android/Web 不改架構。
