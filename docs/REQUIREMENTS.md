# v0.6 Android
- Native source, bundled local SPA, remote HTTPS API with CORS, PKCE redirect, branded launcher/splash, GitHub Actions + Codemagic, optional signing and documentation implemented. Actual APK/physical-device/hosted CI pending environment. See ANDROID_APK.md.

# 規格對照（以最新補充為準）

標記：**原始碼已建立** 不等於部署/整合已驗證；**部分** 有明確未完成內容。

| # | 補充需求 | 實作位置及狀態 |
|---|---|---|
| 1 | 中英文名稱候選與推薦 | README 5 個候選；續期簿 Renewflow 暫定，未查商標/網域 |
| 2 | iOS 安裝、通知，Android APK | manifest + SW + PwaControls；docs/MOBILE.md、scripts/build-android.sh、assetlinks example；尚未簽署 APK/IPA 或實機驗證 |
| 3 | 前一天/當天提醒 + 確認 | SQL sync/claim、worker、reminders、ConfirmForm；當期交易成功才推進下一期；保留逾期未確認 |
| 4 | 更換付款方式/改期/取消/編輯價格 | 訂閱卡按鈕、SubscriptionForm、save_subscription、set_subscription_status；歷史與提醒同交易 |
| 5 | 1/3/6/12 月、自訂天 | 預設月，UI select，DB checks，TypeScript/SQL 算法；日期單元測試已跑 |
| 6 | Apple/Google/直接/其他 | billing_provider、billing_accounts、官方跳轉 |
| 7 | App、App 內帳號/分類選填 | services、app_account/category；Apple/Google 的 App 內帳號選填，直接訂閱要求服務帳號識別（可填暱稱） |
| 8 | 主流 App 圖示 | 48 品牌目錄、每筆本地 SVG monogram；指定七類都有，搜尋別名和自動分類；自訂 PNG/JPEG/WebP；**官方精確品牌圖示未核准/匯入**，附合法匯入工具 |
| 9 | 備用付款選填 | subscription_payments 多張，順序 ↑/↓，移除；付費才需主要方式 |
| 10 | 平台及直接付款欄 | 平台帳號、方案必填；卡片末四碼/銀行/card type 為卡片必填；非卡支付不用；表單條件渲染 |
| 11 | Visa/Mastercard/JCB/UnionPay/Amex/Verve 等、地區支付 | 24 種含區域錢包、餘額、電信等；regional-methods 有 Apple/Google 多地官方已核對，Spotify/Netflix 一般候選 + 官方入口；**未完成所有地區逐項即時相容性** |
| 12 | 銀行及卡牌圖示 | 每筆都有本地文字圖示、銀行和類型並排展示；**非官方 logo**，同匯入工具 |
| 13 | 指定銀行和支付機構 | 99 筆；全部指定名稱/別名可查，tests/catalog.test.ts 已逐一核對。部分使用者提供品牌（Timon/YangaPlug 等）實際機構類別及服務狀態未驗證，保留為自訂追蹤選項；非推薦開戶/扣款 |
| 14 | 世界幣別、搜尋、釘選順序 | 183 ISO 候選（含歷史/特殊），10 pins 單元測試；名稱/代碼/國家查詢；**仍需 SIX 最新 List One XML 匯入核對後才能宣稱世界完整現行集合** |

## 新增需求：語言切換

| 要求 | 實作位置及狀態 |
|---|---|
| 9 種語言、繁中預設 | messages/ 九份 JSON，254 個 key、各語 key 齊全，33 項總測試通過；尚未母語審校與手機實機測試 |
| 設定及未登入選擇器 | I18nProvider / LanguageSwitcher；切換即時更新整個 React UI，離線頁也可選 |
| 偏好 DB + localStorage | 002_locale.sql、/api/locale、renewflow.locale.v1、pending key、登入同帳號同步；已建立，未在真實 Supabase 驗證 |
| 自動偵測、fallback | lib/i18n.ts detectLocale：依 browser preferred languages 找支援語言/區域別名，無支援回 zh-TW；單元測試通過 |
| 站內、Email、Web Push | translator / reminderTemplate；worker 發送時讀 profiles.locale；雙日模板測試 9 語；尚未寄出真實通知 |
| Intl 日期、金額、幣別與專名 | formatDateOnly / formatTimestamp / formatMoney / currencyName / regionName、localized decimal normalize；ISO 原值保留；銀行名品牌名不機器翻譯 |
| 全部 UI | 已把原 React 主介面中硬編的繁中 UI 字面值轉成 key；原始 audit payload、輸入資料、官方原文與 OS/browser 原生介面不強制翻譯；預設 manifest 品牌名不隨安裝後變更 |

## 原始 A–I 需求
- A：FILE_TREE.md，實際原始碼。
- B：完整 PostgreSQL migration、RLS、索引、FK、unique、trigger、RPC；尚待 DB 實跑。
- C：五份 JSON、生成 SQL、SIX importer、approved icon importer。
- D：核心 TS + SQL、worker、前端操作、單元測試。
- E：route handler 及完整合約表。
- F：7 個路由、auth gate、可操作元件與 UI。
- G：manifest、SW、離線讀取與 opt-in、VAPID Push/Email/站內，尚待連線憑證與實機。
- H：README + DEVELOPMENT、MOBILE、QA，Vercel/Supabase 部署清單與環境變數。
- I：後續 P0/P1/P2 逐檔補齊、測試報告。

工作邊界：無第三方扣款、無真實付款方法變更、無第三方訂閱取消 API；全部為追蹤與提醒。使用者必須前往服務商執行。

## v0.3 本地模式
無 Supabase URL/key 或 NEXT_PUBLIC_DATA_MODE=local 時使用 lib/local-store.ts；與雲端模式共用表單及翻譯，語言偏好同步至本地 profile 與 localStorage。站內提醒開啟 App 時檢查；無背景 Email/Push。兩種模式資料互相獨立，不做自動雙向同步；v0.4 可手動匯入。詳 README.md 與 docs/TEST_RESULTS.txt。

## v0.4 更新
Auth/Cloud Sync 及一鍵遷移見 [AUTH_CLOUD_SYNC.md](AUTH_CLOUD_SYNC.md)，最新測試紀錄見 TEST_RESULTS.txt；本文件其他內容為原始架構與歷史狀態。

## v0.5 Profile 需求
一至十四項對照請見 PROFILE.md（UX、頭像、username、email、password、info/export、security、logout、delete、local、SQL、i18n、文件、驗證）。完整 MFA/TOTP 未實作，真實 Auth/Storage/SMTP 環境待驗證。

## v0.7 iOS/PWA
已新增 Capacitor iOS、CI unsigned/paid template、PWA 安裝說明；真實 IPA/TestFlight 與 native/push 真機待驗證。詳 IOS_APP.md。
