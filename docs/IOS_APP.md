# Renewflow v0.7 — 無 Mac 的 iPhone 新手指南
查證日期：2026-12-24（台灣）。所有價格以下為美元、未含稅，實際帳單/區域/額度可能不同。先查帳號後台，不承諾免費方案永久不變。沒有替你建 repo、部署、付款或上架。
## 結論：先 PWA，確定需要真正 App 再側載，公開發布走 paid TestFlight
- 自用 PWA：個人非商業 Vercel Hobby + Vercel HTTPS 子網域可 $0；本地模式不用 Supabase，雲端可用 Supabase Free（500 MB DB、50k MAU、1GB Storage，閒置一週可能暫停）。不含自訂網域/商業/SMTP/額度超過/更頻繁的 cron。既有 PWA 網路正常可操作，斷網只讀 opt-in 快照，不應當作完整離線 CRUD。完全離線 CRUD 選 native IPA。
- 需要真正的 IPA：Codemagic 私人 repo + Mac M2 免費額度或 GitHub 標準 macOS runner，產生未簽署裝置 IPA → Windows 安裝 AltStore Classic 或 SideStore 自己簽署；免費 Apple Account 不需 $99，但 7 天更新、3 個同時安裝（包含側載工具），每週 10 App IDs。不能直接點未簽署 IPA 安裝，不能傳給所有人共用個人簽章。首次安裝需要 iPhone 及電腦。
- 公開 App Store：Apple Developer Program $99/年（實際結帳依地區），Mac CI 代替購買 Mac，Apple Developer Portal / App Store Connect 網頁 + CI 上傳、TestFlight、審核。簽署不是繞過 Apple，付費會員、有效憑證/profiles、審核不可省。
## 官方費用和路線
| 方案 | 目前成本 | Mac | 離線與通知 | 安裝更新/續期 | 用途/風險 |
|---|---|---|---|---|---|
| PWA | 符合免費方案 $0 | 不需 | 離線只讀快照；iOS >=16.4 主畫面 web app + Web Push | Safari 加主畫面/網站更新，沒有 7 天簽署 | 自用/公開網站，網站存儲可能清除，無 App Store listing |
| GitHub Actions + AltStore | 公開 repo 標準 runner $0；私人 Free 每月 $12 compute credit，Mac $0.062/min，純 Mac 約193 完整分鐘 | 不需自己的 Mac；Windows 首次/續簽 | native 本地全離線；無 FCM/APNs | 未簽 IPA 自簽 7 天、USB 或同 Wi-Fi AltServer | 自用；repo/資源暴露、簽署到期 |
| Codemagic + SideStore | 個人 Mac M2 每月 250 免費分鐘（2026-12-16 起），之後 $0.095/min；方案/團隊不同 | 不需自己的 Mac；電腦初次安裝 | native 本地全離線；無 APNs | Windows iloader + iPhone Wi-Fi & LocalDevVPN refresh 7 日 | 自用，beta 更新/配對/Apple 帳號限制 |
| TestFlight / App Store | Apple $99/年 + CI/後端用量；CI 免費額度內 $0 | 不需自己的 Mac，CI 需要真 macOS | native 離線；原生推播需 APNs，未做 | TestFlight 每 build 90 天 / App Store 正式 App 無 7 天重簽 | 公開；Apple 審核、隱私、年續費 |
| MacinCloud | 官方 checkout 標示按時 $1/hr 或 $4/day（有方案條件）、managed $25/mo 起 | 租真 Mac | 同 native | 同上 signing 條件 | 除錯 Xcode UI 有用，不是首選 |
| Expo EAS | 官方 Free 15 iOS + 15 Android builds/月，Starter $19/月起 | 不需自己的 Mac | RN 原生離線，通知需額外設定 | Apple 簽署仍需 | 本專案是 DOM React/Next，不是 React Native；重寫 UI/Storage/Auth 代價高，不建議 |
| PWA 包裝服務 | 供應商不同，沒有統一價格；免費輸出不等於免費 Apple 簽署 | CI Mac 仍須 | 若 server.url 載入遠端，不保證離線 | 仍須簽署和審核 | 不建議重複購買包裝；Capacitor 已做 |
GitHub 最新無 referer 的官方計費頁以金額 credit 而非固定分鐘計價；舊頁顯示 2,000 Linux 等值分鐘不要當 macOS 2,000 免費。假設單次 15 分鐘 Mac = $0.93（超過額度時）；Codemagic $1.425（超過免費額度時）。實際排隊/時間與 artifact storage 等另算，GitHub Free 500 MB artifacts，共享 Packages；larger runner 公開也收費。設定 budget $0/限制付費，勿公開私人 repo 只為節費。Codemagic 個人 250 分鐘不是原本 500 全可用於 Mac；Dec 15 官方公告 Dec16 生效，另有 Linux allocator，請核對帳號；M2 排隊可能很久。保留 artifact 7 天。
## A．PWA：今天可部署、不要 Mac 和 Apple 開發者帳號
1. 下載解壓 ZIP；在私人 GitHub repo push 檔案（勿漏 .github 和 .gitignore；不要加入 .env.local、金鑰、個人資料）。
2. Vercel.com 註冊，Add New Project → Import GitHub repo → Framework Next.js；預設 npm ci / npm run build。使用免費 HTTPS 網域 *.vercel.app（個人非商業且額度內）。本地模式設定 NEXT_PUBLIC_DATA_MODE=local，無需 Supabase。部署後用實際 HTTPS 網址打開（ZIP 不等於已部署網站）。
3. iPhone Safari → Share/分享（iOS 26 可能先 More/更多）→ 加入主畫面 → 開啟「以網頁 App 開啟」（如顯示）→ 加入。從 icon 開啟，設定頁提供 9 語說明。更新網站後重新開啟；sw v7 逐版清理舊 Renewflow cache，不移除其他站台；短期分版混用時重新開啟。
4. 進 Settings 勾離線資料同意，先成功載入訂閱，再斷網測試。無網路時 service worker fallback offline.html，只含名稱/續費日期/金額/幣別/狀態，快照可清除；不快取 API/auth/RSC/token/私人頭像。僅公開 versioned Next static assets/cache 首頁導航 network-first，不承諾離線新增/編輯。LocalStorage 存資料，Safari/storage eviction 或主畫面移除時可能清除；匯出備份。瀏覽器和主畫面 web app / native app 可能使用不同儲存容器，不能假設同步。
5. 雲端模式依 README、AUTH_CLOUD_SYNC.md 建 Supabase、RLS migration/seed、Email auth、VAPID public/private、Cron；Vercel Hobby legacy cron 最多一天一次且時間不保證，不能承諾分鐘準時提醒。使用合規排程（例如配置 Supabase Cron 呼叫 HTTPS API、secret 僅 server）或較適合方案；本版未配置真實排程。安裝主畫面 iOS/iPadOS 16.4+ 才有標準 Web Push；必須點按鈕請求 permission（不可自動提示），伺服器有效訂閱 + VAPID + 排程才能真正通知。Apple 不要求付費開發者會員。native WKWebView 不使用 Web Push；未實作 APNs 或背景本地通知。
6. Web Auth 使用原 HTTPS /auth/verify、/auth/recovery、/auth/email-change；原站 Email link 可能落在 Safari 而非獨立 web app，完成確認後用主畫面重新登入，密碼重設在開信的瀏覽器完成。不要將 session/token 手動複製，Safari 與 standalone session 不必然共享。
Safari 17+ WebKit origin quota upper bound 60% 磁碟（瀏覽器/主畫面同類），非 localStorage 配額保證，可能獨立更低或被清理；受空間、使用情況及政策影響，不要把唯一份資料放瀏覽器。沒有離線第一次載入或自動原生 APNs。
## B．原生 IPA（自用免費，不買 Mac）
### GitHub Actions
1. Private repo 上傳完整 source。Workflow 手動觸發，避免每次 push 都消耗 Mac credit。
2. 本地模式不設 vars。雲端在 Settings > Secrets and variables > Actions > Variables 放 NEXT_PUBLIC_DATA_MODE=cloud、NEXT_PUBLIC_SUPABASE_URL、NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY、NEXT_PUBLIC_API_BASE_URL (遠端 HTTPS)，先部署後端並啟用 ENABLE_IOS_API=true；不把服務密鑰交給 native。
3. Actions > Renewflow iOS Unsigned IPA > Run workflow > main。
4. macos-26 + Node 22 + Xcode 26 + CocoaPods, npm ci、tsc、test、build:ios、cap sync、xcodebuild generic iOS device Release archive CODE_SIGNING_ALLOWED=NO，手動打包 Payload/Renewflow.app。不是 simulator，xcodebuild -exportArchive 會要求簽名，因此不拿它做 unsigned。CI output 預設 ios/App/output/Renewflow-unsigned.ipa，另本地 CI 有 .xcarchive（未作下載 artifact），下載 renewflow-ios-unsigned-ipa ZIP 解壓。查看失敗 log，僅成功才有 IPA。
### Codemagic（替代）
1. 註冊 Codemagic，Add application 連 GitHub repo，YAML configuration，選 renewflow-ios-unsigned（不是 paid signing）。
2. mac_mini_m2 + xcode 26.2 + node 22.14，免費額度用完可能停止或計費，先確認 billing。cloud 模式改 YAML vars 或加公開 env group，server secrets 不可放。
3. Start build，下載 Artifacts 的 Renewflow-unsigned.ipa。
### Windows AltStore Classic
1. 從 https://altstore.io/ 和官方 Windows guide 下載 AltServer；依 guide 安裝適當 iTunes/iCloud 版本（官方建議 Apple 直接安裝版本，Store 版有替代步驟）。
2. USB 連 iPhone 解鎖並信任電腦、啟用 iTunes Wi-Fi sync，AltServer 安裝 AltStore、Apple Account 登入（只在官方工具本機輸入，不要給 CI/陌生簽名網站）。
3. 設定 → 一般 → VPN 與裝置管理 → 信任開發者；iOS 16+ Privacy & Security → Developer Mode，按提示重啟。確認相容版本，不降低裝置安全設定給不明 App。
4. 自己建置的 unsigned IPA 先複製到 Files，AltStore My Apps + 匯入 IPA。AltStore 以 personal development 簽署；同 Wi-Fi AltServer 或 USB。每 7 天到期前 Refresh All，保持 AltServer 執行。免費 3 slots 含 AltStore + 10 App IDs / 週，這版沒有 app extensions。更換 Apple Account/bundle id 可能造成資料隔離，更新前匯出。無法直接點 unsigned IPA 安裝。
5. 自用，並非 App Store 發布。若 Apple 改變服務、憑證撤銷、週期失效等，先以官方修復步驟重簽；不要購買不明企業憑證/破解 IPA，不要倚賴 7 日後還可開。
### SideStore（Win/macOS/Linux 初始安裝後免電腦週期 refresh）
1. 官方 prerequisites/install guide：USB 連接電腦，iloader 選 Install SideStore (Stable)，使用自己的 Apple Account，按工具流程完成裝置配對（舊工具 JitterbugPair 可輸出 .mobiledevicepairing，配對檔視為秘密，不上傳 public/cloud 或交給別人）。不同 iOS 版本步驟依 guide。
2. 信任開發者、Developer Mode、LocalDevVPN，Wi-Fi（不是單純行動網路）開啟本機 VPN；使用與 iloader 相同 Apple Account。首次手動 Refresh SideStore。
3. My Apps + 選自己 CI 產的 IPA，保持 Wi-Fi/VPN，安裝後每 7 天前手動 Refresh。免費帳號 3 apps 含 SideStore、10 App IDs/週。背景 refresh 不保證。
4. SideStore beta、VPN/裝置配對、Apple 認證可能改變；不要把 VPN 當作一般隱私 VPN。不要分享 pairing file、Apple 密碼。遇到期限、簽名不一致先備份再依官方指南修復。
## C．付費 TestFlight / App Store（不必擁有實體 Mac）
1. Apple Developer Program 網頁或 iPhone Apple Developer App 註冊/身分驗證，$99 USD/year/local price；App Store Connect 建 App（Bundle ID com.renewflow.app，必須能向你的 Team 註冊，若被別人佔用，首次發布前改成你自己的反向網域並同步 iOS/Android/Scheme/redirect；上架後固定），確認 Agreements。App Store Connect 網頁可在 Windows 使用；編譯與簽署在 macOS CI。
2. 在自己 Windows/Linux 的 OpenSSL 或受信任雲端 Mac 產生 RSA 私鑰與 CSR（不可分享 privkey）：
   openssl genrsa -out ios-distribution.key 2048
   openssl req -new -key ios-distribution.key -out ios-distribution.csr -subj "/CN=Renewflow Distribution"
   在 developer.apple.com Certificates, Identifiers & Profiles 建 Apple Distribution certificate，上傳 CSR，下載 .cer；openssl x509 -inform DER -in distribution.cer -out distribution.pem；openssl pkcs12 -export -inkey ios-distribution.key -in distribution.pem -out distribution.p12（設定密碼；保留加密備份）。在 Profiles 建 App Store Connect distribution profile，選明確 App ID + 同一 cert，下載 .mobileprovision。替代使用 Codemagic Apple Developer Portal integration/程式化產生 signing files（須正確 Team 角色與 paid account）；Mac Keychain GUI 不是必要，云端 Mac 也可建立。
3. App Store Connect Users and Access > Integrations > API Key，依團隊角色建立必要權限（App Manager / Developer 等依 Apple upload role），下載 AuthKey_*.p8（通常只能下載一次）。API key 不等於 signing cert。
4. GitHub Private repo 建 Environment ios-release，Secrets: IOS_CERT_P12_BASE64、IOS_CERT_PASSWORD、IOS_PROFILE_BASE64、APPLE_TEAM_ID、ASC_KEY_ID、ASC_ISSUER_ID、ASC_KEY_P8_BASE64。CI 僅使用臨時 keychain/profile/私鑰；不要記錄 secret 或持久化，base64 不是加密。Linux base64 -w0 file，Windows PowerShell [Convert]::ToBase64String([IO.File]::ReadAllBytes('...'))。不要提交 cert、private key、password；backup、rotate/revoke；Apple Account 密碼不放 CI。保護 environment、限制可觸發者、只在自有可信 repo 分支跑。
5. GitHub Actions > Renewflow iOS TestFlight (paid signing) 手動執行，唯一遞增 build_number。模板 scripts/build-ios-signed.sh 驗證 profile team/AppID/expiry，匯入臨時 Keychain，手動只設定 App target、archive/export App Store IPA、altool API key JWT 上傳（Apple 仍 processing；不是上傳即通過）。Codemagic 選 renewflow-ios-testflight，設定環境群組 renewflow_ios_signing（相同 7 secrets、可選公開變數）或依官方 code-signing integration。不要觸發付費 workflow 前未準備憑證。此流程模板尚未真實簽署或上傳驗證。
6. App Store Connect TestFlight，等 processing，處理 export compliance。每 build 90 days，最多 100 internal testers（有 ASC 帳號角色）、10,000 external testers，首次 external beta 通常需審核。安裝 TestFlight App，邀請更新；每 build 到期前上傳下一版。正式 App Store 審核通過後下載，通常無 7 日/90 日期限；會員仍逐年續期以維持分發。
7. 2026-04-28 起 App Store Connect 要 Xcode 26+、iOS 26 SDK+；CI runner macos-26/Codemagic Xcode 26.2 已設定。最低 deployment target 16.4 非 SDK version。提交前核實最新政策、App Store 隱私標籤、正確 support/privacy URL（未代寫實際上線隱私政策）、Age rating、screenshots、review notes、可登入測試帳號或本地 demo、帳號刪除、實際後端、Data retention、測試安全敏感操作。PrivacyInfo.xcprivacy 初版含 Filesystem file timestamp reason C617.1、cloud data categories；須依實際部署資料處理逐項核對，無 tracking 不等於無收集。Apple minimum functionality 審核可能拒絕薄 WebView；Renewflow 原生包含本地離線/匯出，但不保證通過。
## iOS 實作決策
Capacitor 7.6.11 同 Android，CocoaPods，WKWebView 內建 native-dist、Bundle ID com.renewflow.app/native URL scheme 同 Android、marketing 0.7.0/build 7、iOS min 16.4；App icon 1024 opaque、品牌 splash、safe area CSS、iOS 沒硬體返回鍵用底部/頁內導覽，appStateChange 更新，Android backButton 只在 Android 註冊；Apple Filesystem Cache + Share 匯出，不要求全相簿讀取，WebView input file photo picker，可選相機用途文字。ATS 沒有 HTTP 特例、不設 server.url；CSP 同 Android。WKWebView storage 及 iCloud backup 實際需驗證；資料匯出先備份，無背景 APNs。
Native cloud API 使用 capacitor://localhost 虛擬 origin（不是遠端 URL），Vercel ENABLE_IOS_API=true；只 CORS 允許該 origin，不允許 null / *，Bearer auth + RLS 保持；Android HTTPS localhost flag 獨立。NEXT_PUBLIC_* env build-time 同 Android。Cloud origin 仍須 HTTPS；不交付 service secrets。
Supabase redirect URLs: com.renewflow.app://auth/verify、com.renewflow.app://auth/recovery、https://你的後端/auth/android-email-change（共用 Android 名稱中轉頁，不是 Android 專屬）；保留 Web HTTPS paths。Info.plist URLTypes + AppDelegate delegate proxy；冷啟動 getLaunchUrl，熱 appUrlOpen；路徑 allowlist、PKCE code/可選 sb_flow_id、拒絕 bearer/refresh token。S256 WebCrypto 不可用時禁止弱 plain fallback 並引導 HTTPS 註冊/重設後 App 登入；真正 WKWebView crypto/CORS/scheme/cold/warm 待實測。SDK 如需附加 sb_flow_id query，確認 Supabase allowlist 支援 query 或在這兩個精確 callback path 追加限制性 wildcard（不要全域 wildcard）。自訂 scheme 可能被其他 app 宣告；公開上架推薦 verified Universal Links。Email change secure double confirm 沿用中轉 HTTPS，抹 token、回 app refresh；不將 JWT 放 custom scheme。
本機 Mac 開發：npm ci; npm run build:ios; npm run cap:sync:ios; npm run ios:open；Pods workspace 由 sync 建，沒 Xcode/Pod 不可真機編譯。CocoaPods 依 npm 鎖定的 packages；首次 Mac 建置產生 Podfile.lock，建議保留。沒有捏造 Xcode build / IPA / TestFlight。CI 範本需要真 Mac Runner 驗證。
## 常見錯誤
| 問題 | 操作 |
|---|---|
| unsigned IPA 不能安裝 | 正常；只能自己使用免費 Apple ID 合法個人簽署，不能當正式上架 IPA |
| AltStore 到期 / 無法連 AltServer | 同 Wi-Fi、USB、iTunes sync、檢查官方版本，期限前 refresh、不要直接卸載造成資料丟失 |
| SideStore 配對/VPN | 檢查 iloader 輸出、Wi-Fi/LocalDevVPN、先 refresh SideStore，配對檔保密 |
| 自簽超過 slots | 暫停不需要的 app/等 App IDs 到期；先備份 |
| 下載無 Artifact | Actions build log 看哪一步失敗，確認 runner/Xcode 26、CocoaPods、SDK；只有成功才產 ipa |
| Xcode signing failure / profile | 憑證、Team、App ID、expiry、build number，確認 App Store profile，不是 development |
| Failed to fetch | API HTTPS、ENABLE_IOS_API=true 重部署、檢查 Origin，禁止放寬成 null/* |
| PWA 無推播 | iOS 16.4+ 主畫面 icon 開啟，許可、帳號、VAPID、cron；原生沒有 APNs |
| Email 連結失效 | 同裝置/同 app、重新發信、PKCE/Redirect URLs；若 WKWebView 安全驗證不支援改 HTTPS Web |
| PWA 離線空白 | 首次連網、offline consent，快照須存在；僅只讀，Safari quota 清除不能復原 |
## 官方來源（2026-12-24）
Apple PWA: https://support.apple.com/guide/iphone/iphea86e5236/ios
Web Push: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
Storage: https://webkit.org/blog/14403/updates-to-storage-policy/
GitHub credit: https://docs.github.com/en/billing/concepts/product-billing/github-actions
GitHub price: https://docs.github.com/en/billing/reference/actions-runner-pricing
Runner: https://blog.github.com/changelog/2026-02-26-macos-26-is-now-generally-available-for-github-hosted-runners/
Codemagic: https://codemagic.io/pricing/
Codemagic change: https://blog.codemagic.io/m2-queue-and-free-plan-changes/
Xcode: https://docs.codemagic.io/specs-macos/xcode-26-2/
AltStore: https://faq.altstore.io/altstore-classic/your-altstore
Windows: https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows
App IDs: https://faq.altstore.io/altstore-classic/app-ids
SideStore: https://docs.sidestore.io/docs/installation/prerequisites.html
https://docs.sidestore.io/docs/installation/install.html
https://docs.sidestore.io/docs/faq.html
Apple program: https://developer.apple.com/programs/
https://developer.apple.com/help/account/membership/program-enrollment/
TestFlight: https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/
Upload: https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/
SDK: https://developer.apple.com/support/upcoming-requirements/
Review: https://developer.apple.com/app-store/review/guidelines/
Vercel: https://vercel.com/docs/plans
https://vercel.com/legal/terms
Vercel cron: https://vercel.com/changelog/cron-jobs-now-support-100-per-project-on-every-plan
Supabase: https://supabase.com/pricing
Expo: https://expo.dev/pricing
https://docs.expo.dev/build/setup/
Rental: https://checkout.macincloud.com/select
Capacitor Filesystem: https://capacitorjs.com/docs/apis/filesystem
