# 7B 錄影

iPhone 保持在此 App 時錄影，並顯示同一球局的即時計分。不接收 P4，記分板只疊在畫面上。

## 在 Mac 建置

1. 安裝 Xcode 及 XcodeGen。
2. 在此目錄執行 `xcodegen generate`。
3. 開啟 `SevenBScoreRecorder.xcodeproj`，選擇簽署團隊與實機後執行。

模擬器無法驗證相機，必須使用實體 iPhone。輸入網站上的房號後開始。

## 在 Windows 安裝

推送這個目錄會由 GitHub Actions 產出未簽署的 `SevenBScoreRecorder.ipa`。用 Sideloadly 安裝到已連線的 iPhone，方式與血壓紀錄相同。

