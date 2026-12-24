# 行動端交付與打包

## iOS（第一版推薦 PWA）
1. 部署至 HTTPS 正式網域。
2. iOS/iPadOS 16.4+：Safari 開啟 → 分享 → 加入主畫面。
3. 開啟主畫面圖示 → 登入 → 設定 → 啟用 Web Push（必須使用者主動點擊）→ 勾 Web Push 管道。
4. 驗證 Focus、通知允許、Wi-Fi/行動網路、離線讀取、登出清除快取。
5. 系統可能節流、封鎖或延遲通知；不要聲稱必達。站內與 Email 是備援。
6. 目前交付未包含 IPA、TestFlight 或 App Store 上架；IPA 簽署需 Apple Developer 帳號、Mac/Xcode、實際 bundle ID、裝置及簽章。若要 App Store 版，採 Capacitor 或原生 SwiftUI，加入原生價值功能並接受審核；不能保證單純 WebView 包裝通過。

來源：https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

## Android（推薦 TWA + Bubblewrap）
TWA 顯示已部署且自己擁有的 HTTPS PWA，保留既有 Web Push、登入及離線設計，不把 Next.js server 塞進 APK。
1. 安裝 Node、JDK、Android SDK（Bubblewrap 提供初始化引導）。
2. npm install -g @bubblewrap/cli
3. 部署正式網址並確認 /manifest.webmanifest、/sw.js、192/512 PNG。
4. 在專案根目錄執行：
   ```bash
   ./scripts/build-android.sh https://YOUR_DOMAIN
   # 或：
   mkdir android-twa && cd android-twa
   bubblewrap init --manifest=https://YOUR_DOMAIN/manifest.webmanifest
   bubblewrap build
   ```
5. 初始化時指定自己唯一 applicationId，例如 com.yourcompany.renewflow、名稱及版本號；保存 release keystore，不上傳 Git。
6. 以 keytool -list -v -keystore /path/to/keystore 取得 release SHA-256（Play App Signing 使用 Google Play 實際 app-signing certificate 而非 upload key）。
7. 複製 public/.well-known/assetlinks.example.json 為 public/.well-known/assetlinks.json，填入實際 applicationId、SHA-256，重新部署；確認公開 HTTPS 回傳 JSON、無登入/轉址。
8. 產出 APK 後 adb install -r ./app-release-signed.apk（實際檔名依 Bubblewrap 輸出）；驗證 Digital Asset Links 成功、無瀏覽器工具列、通知、深連結與返回鍵。
9. Google Play 發佈使用受要求的簽署 AAB、target SDK 和隱私/資料安全揭露；直接分享 APK 也要 release 簽署並妥善保管金鑰。
10. Android 實機、Chrome、Web Push 權限/通知通道需驗證。不是在本交付中已產出或測試過的 APK。

來源：https://developer.chrome.com/docs/android/trusted-web-activity/quick-start

## Capacitor（第二版，原生功能需要）
目前 Next App Router API routes 需要伺服器，不能直接把完整 Next 專案 static export 到 Capacitor。
- 抽出 components、lib 核心純函式及 client API into mobile SPA（例如 Vite React），API 仍呼叫正式 Next server；設定嚴格 CORS allowlist、OIDC/Supabase deep link、secure storage，不把 service role key 放進手機。
- 安裝 @capacitor/core、@capacitor/cli、@capacitor/android、@capacitor/ios，npx cap init、npx cap add android / ios 指向 SPA dist。
- npm run build，npx cap sync，npx cap open android / ios；Android 用 Android Studio 產出 signed APK/AAB；iOS 使用 Xcode archive/TestFlight。
- 原生通知使用 APNs/FCM 與 Capacitor push plugin，新增 native_devices 與獨立 delivery adapter；不能將 PWA PushSubscription 當作原生 token。
- 不使用只供開發的遠端 server.url 設定當正式 App 包裝。
- 未包含原生 project、簽章或商店提交；此為可執行後續移植路徑。
