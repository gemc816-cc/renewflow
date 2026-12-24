# Renewflow v0.6 Android APK（繁體中文）
## 架構和安全
v0.5 的 Next.js App Router、API routes、cron、Supabase Auth/RLS 所有伺服器功能保留。
Android 使用 Capacitor 7.6.11 + Vite 靜態入口（native/index.html、native/main.tsx、native/router.ts），共用原有 React 元件、i18n、local-store、驗證邏輯；Vite 將 next/navigation 替換為 History adapter。不是把 Next.js API 打包到手機：server.url 未設定，webDir=native-dist；APK 內置資產由 Capacitor 的 https://localhost 虛擬 origin 提供（不是遠端 API、不是手機要連開發機）。離線可新增、編輯、確認續費、管理付款/Profile/語言，本地資料在 Android WebView localStorage；不和 Chrome 瀏覽器或其他 APK 共享。卸載/清除 App 資料將失去本地記錄，先匯出備份。
雲端使用遠端 HTTPS API + Supabase，必須先部署原 Next.js 後端（例如 Vercel），套用全部 migration/seed 和 email auth 設定；cron 仍由伺服器排程。本機/雲端沿用 v0.5 同步策略，不支援離線雲端寫入佇列；斷網時可查既有快照（依同意設定）。遠端 WebView server.url 不採用，因首次啟動/更新皆依賴網路且增加遠端內容使用 Native Bridge 的風險。
固定 appId **com.renewflow.app**，App 名稱 Renewflow，versionName 0.6.0/versionCode 6；發佈後更改 appId 等同不同 App。Android API 23 起（需更新 System WebView），compile/target SDK 35，AGP 8.7.2、Gradle wrapper 8.11.1、JDK 21、Node 22.14+。正式上架時重新查 Play target SDK 要求。
只申請 INTERNET；照片使用 WebView 系統檔案選擇器，不要全相簿或 storage/camera 權限；Share + Filesystem 僅寫入私人 cache，分享至 Files/Drive 等使用者選擇的目的地。匯出包含敏感 JSON、未加密，請小心保存；下次冷啟動清理舊匯出 cache。頭像沿用 canvas 壓縮及驗證。Manifest 禁 cleartext、備份；未設定 allowNavigation，禁止任意 WebView 遠端連線。CSP 僅允許 self、指定 HTTPS API/Supabase 與必要 data/blob 圖片。外部 HTTPS 連結用 Browser 開系統 Custom Tab（非全網頁導覽），返回鍵先走 History，根頁最小化；狀態列/瀏可讀 inset、原生 splash theme，沒有 FCM 和背景本地通知。Web Push 在 WebView 不提供，Android UI 隱藏註冊按鈕；Email/站內提醒保持原樣；未來 FCM 需裝 push plugin、Firebase、device token RLS、伺服器發送及 Android 13+ 通知權限。未聲稱已運作。
## 環境
| 變數 | 設定位置 |
|---|---|
| NEXT_PUBLIC_DATA_MODE | 無變數或 local = 本地；cloud = 雲端 |
| NEXT_PUBLIC_API_BASE_URL | APK build，遠端 HTTPS origin，例如 https://renewflow.example.com |
| NEXT_PUBLIC_SUPABASE_URL | APK + Vercel，HTTPS Supabase project origin |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | APK + Vercel，publishable 或 legacy anon key |
| ENABLE_ANDROID_API=true | **只在 Vercel server**，允許 https://localhost WebView origin GET/POST/OPTIONS Bearer Authorization + Content-Type CORS |
| SUPABASE_SERVICE_ROLE_KEY、CRON_SECRET、RESEND_API_KEY、VAPID_PRIVATE_KEY | **僅 Vercel server**，絕不可給 APK / NEXT_PUBLIC_* / Git |
本地不用填。雲端需全填，不接受 localhost 或 HTTP；Vite 顯式 allowlist 四個公開設定加 VAPID public key，拒絕 sb_secret_ 或非 anon JWT。公開 key 可被反編譯，RLS 才是真正的安全界線。Vercel CORS 不允許 cookies、不放寬授權，仍驗證 JWT、RLS、驗證 Email。設定 ENABLE_ANDROID_API 後重新部署。APK 變數為 build-time，修改後重包。不要把 .env.local 或 server secrets 上傳 repo。
## Supabase Auth deep links
1. Dashboard Authentication URL Configuration Site URL 設正式 web origin，保留既有 /auth/verify、/auth/recovery、/auth/email-change，新增精確值：
   - com.renewflow.app://auth/verify
   - com.renewflow.app://auth/recovery
   - https://你的後端/auth/android-email-change
2. Android 註冊及忘記密碼在 WebView 用 PKCE（原 Web 仍 implicit）；系統 Email 瀏覽器回 com.renewflow.app://auth/verify 或 recovery?code=...。Manifest host auth；App.getLaunchUrl 與 appUrlOpen 轉為自身 route，SDK 交換 code，驗證 verifier 及 recovery event。只接受已知路徑、短 code，不接受 JWT/refresh tokens。保持在同一裝置且同一 app 資料；改用其他裝置或刪除資料後 PKCE 可能失敗，重新發信。自訂 scheme 可被其他 app 宣告，上架時建議升級可驗證 HTTPS App Links + assetlinks.json；PKCE 防止截取 code 直接換 token。
3. Email 變更由原 server reauth/secure double-confirm，因後端不是手機的 PKCE client，改走 HTTPS /auth/android-email-change 中轉（Android API header origin + ENABLE_ANDROID_API），頁面不宣稱確認成功，去除 token fragment，提供 Return to Profile 的 token-free scheme com.renewflow.app://auth/email-change；App 既有 session refresh 與 snapshot 重新取狀態。如 session 失效請新 Email 登入。重寄走相同路徑。不要在確認頁加 analytics；設定 redirect 網域，SMTP 使用既有 ConfirmationURL，不要硬編碼 SiteURL。真實 GoTrue、Email Apps、冷/熱啟動深連結尚未真機驗證。
## 路線 A GitHub Actions（最簡單）
1. GitHub New repository（建議 Private），不要勾選初始化 README。解壓內容（package.json、android/、.github/ 都位於 repo 根目錄）。使用 GitHub Desktop 或命令：
   git init; git add .; git commit -m "Renewflow v0.6"; git branch -M main; git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git; git push -u origin main
   網頁上傳時隱藏 .github 目錄不能漏，Gradle wrapper jar 是必要檔。
2. 本地模式不設任何變數。雲端在 Settings > Secrets and variables > Actions > Variables 設 NEXT_PUBLIC_DATA_MODE=cloud 及三個公開網址/key。先部署後端。不要填 service role。
3. Actions > Renewflow Android Debug APK > Run workflow > main > Run workflow（push 也會執行）。
4. Ubuntu runner Node 22、JDK 21、SDK 35，npm ci、strict typecheck、tests、build:android、cap sync、Gradle assembleDebug，npm/Gradle cache；完成後在該次 run 最下方 Artifacts 下載 renewflow-debug-apk，解壓取得 app-debug.apk。
5. 傳送手機，點檔案，Settings > Security/Install unknown apps 允許檔案管理員或下載來源的「安裝未知應用程式」；完成後可關閉權限。若 Play Protect 或簽章不一致攔截，檢查來源和 SHA-256，不要跳過安全檢查。不同 CI run debug keystore 不同時需要先匯出資料、卸載舊版，再安裝新 APK。
## 路線 B Codemagic
註冊 codemagic.io，連 GitHub repo，Add application > 選 repo > YAML configuration；選 renewflow-android-debug workflow，Start new build。預設 mac_mini_m2，也可依方案切換 linux_x2（可能須啟用計費）。雲端模式在 Environment variables 建立 renewflow_cloud group，填公開三變數；yaml 改 NEXT_PUBLIC_DATA_MODE=cloud 並取消 groups 註解。Artifacts 下載 app-debug.apk。無需 Android Studio。平台實際 workflow 尚未提交執行。
## 路線 C Android Studio
裝 Node >=22.13、Android Studio Ladybug 或更新版、JDK 21、SDK Platform 35 + Build Tools 35.0.0，SDK Manager 同意授權；設定 ANDROID_HOME，或由 Studio 產生 android/local.properties。
    npm ci
    npm run build:android
    npm run cap:sync
    npm run android:open
開啟 android/，選 Emulator/USB 手機，Run 或 Build > Generate APK(s)，或 cd android && ./gradlew assembleDebug。輸出 android/app/build/outputs/apk/debug/app-debug.apk。每次前端更新重新 build:android + cap:sync。圖示修改 public/icon-512.png，再 node scripts/android-assets.mjs 產 density、adaptive foreground、splash；Android 12+ splash 由 theme 指定 icon/background。
## Signing
Debug Gradle 自動產生 ~/.android/debug.keystore，測試用，不可上架。不同機器簽章可能不同，更新前確保同簽章；不要分發 debug key。
Release（僅需要時）：
    keytool -genkeypair -v -keystore renewflow-upload.jks -alias renewflow -keyalg RSA -keysize 2048 -validity 10000
安全備份 keystore 和密碼，不可提交 Git/ZIP；遺失可能影響更新、Play App Signing upload key reset 規則另查。android/app/build.gradle 從 ANDROID_KEYSTORE_PATH、ANDROID_KEYSTORE_PASSWORD、ANDROID_KEY_ALIAS、ANDROID_KEY_PASSWORD 讀取 release signingConfig；若未提供會產 unsigned release，不能直接安裝。設定後 cd android && ./gradlew assembleRelease bundleRelease。AAB 在 app/build/outputs/bundle/release/app-release.aab（Play 上架）；APK 在 app/build/outputs/apk/release/。
GitHub Secrets 配 ANDROID_KEYSTORE_BASE64、ANDROID_KEYSTORE_PASSWORD、ANDROID_KEY_ALIAS、ANDROID_KEY_PASSWORD；手動 release workflow 解碼至 runner temp（printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$RUNNER_TEMP/renewflow.jks"），export ANDROID_KEYSTORE_PATH="$RUNNER_TEMP/renewflow.jks"，不印出秘密，執行上述命令，finally 刪除 temp keystore；不要將 secrets 放 debug workflow。Codemagic Code Signing > Android keystores 上傳 keystore，workflow environment.android_signing 指定 reference，使用 CM_KEYSTORE_PATH、CM_KEYSTORE_PASSWORD、CM_KEY_ALIAS、CM_KEY_PASSWORD 映射到上述 ANDROID_* 環境，再 build bundleRelease。環境的正式簽署未實測。
## 常見錯誤
| 錯誤 | 排查 |
|---|---|
| Gradle download / Network unreachable | 環境可連 services.gradle.org、Google Maven；改用 GitHub |
| SDK location not found | 裝 SDK 35、ANDROID_HOME/local.properties |
| JAVA_HOME / Unsupported class file | 使用 JDK 21 |
| webDir missing | npm run build:android 再 npx cap sync android |
| 裝後白畫面 | 檢查 System WebView 更新、adb logcat、assets/public/index.html、CSP |
| API Failed to fetch | HTTPS URL、ENABLE_ANDROID_API=true、Vercel Redeploy、檢查 OPTIONS preflight |
| Redirect link 失效 | Supabase 三個 redirect URL、PKCE 同 app、過期重寄 |
| App not installed | 簽章衝突、Android 版本、裝置儲存空間；先匯出資料 |
| 沒有 Artifact | Actions 打開失敗 step 看 stacktrace，需 Gradle 成功才上傳 |
## 驗證範圍
見 TEST_RESULTS.txt。真正 Android SDK/Gradle、APK 安裝、Android 瀏覽器回跳、Share/照片 picker、真實 Supabase、FCM、release signing 尚待驗證，不等同靜態 bundle Chromium 測試。官方參考：
https://capacitorjs.com/docs/updating/7-0
https://capacitorjs.com/docs/v7/apis/app
https://supabase.com/docs/guides/auth/redirect-urls
https://docs.codemagic.io/getting-started/yaml/
