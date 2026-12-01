# SOLOV 天眼系統 (Solov Sky Eye System)

以 Google Maps JavaScript API 打造的深色軍事科技風「天眼」介面，預設顯示全台灣衛星影像，可追蹤空域飛機並檢視各地監視器節點。
https://solov-sky-eye.pages.dev/

## 功能

- Google Maps 衛星圖（center 23.6978, 120.9605、zoom 8，完整涵蓋全台）
- 頂部狀態列：連線狀態、圖層模式、即時游標經緯度、台北時間
- 左側面板：覆蓋範圍、視角、中心座標、縮放等級、鏈路狀態、空中目標、監視節點、系統日誌
- 飛機標記（可模擬或接 OpenSky / ADS-B Exchange）
- TDX CCTV 節點與影像視窗，可搜尋、收藏、分批載入；保留現有 TDX 功能
- Windy.com Webcams v3 攝影機圖層可獨立開關，依地圖視窗載入並顯示攝影機群集；點選單一攝影機顯示快照並連到 Windy 詳情頁
- Windy 圖片按官方條款連結至 Windy 攝影機頁，面板標示「Webcams provided by Windy.com」及新增攝影機來源連結
- 手動刷新 CCTV 或 Windy 資料；切換或關閉影像時停止舊串流，降低手機背景流量
- 地圖快速回到台灣全景、使用裝置定位，以及切換全螢幕
- 可分別輸入十進位緯度與經度直接移至座標，檢查有效範圍並標示目標位置
- 手機版安全區友善的底部抽屜、較大的觸控按鈕，並適配窄螢幕與橫向畫面
- 參考 [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view) 的分層資料探索概念，新增 USGS 全球地震圖層、地震規模篩選與事件清單
- 中心天氣快照：地圖中心移動後查詢 Open-Meteo 氣溫、體感、濕度與風況；中心小幅移動時節流，並提供手動更新
- 分享目前地圖中心、縮放、衛星／混合模式與地震圖層狀態，可透過系統分享或複製連結
- 地圖縮放至全球視角的最小等級 ZOOM 0 時，載入 CelesTrak VISUAL 軌道元素並以 SGP4 每 2 秒更新衛星地面投影；可按名稱或 NORAD 編號搜尋並定位目標，離開最低縮放時停止推算並隱藏標記
- 公開資訊可能延遲或不完整；天氣快照不是氣象警報，地震與天氣資料只供參考，不適合緊急應變或導航

## 使用與 API 設定

1. 在 Cloudflare Pages 專案的 Production 環境設定 `GOOGLE_MAPS_API_KEY`。
2. `/api/config` Pages Function 從環境變數讀取 Google Maps Key；前端原始碼不包含該 Key。Google Maps 瀏覽器 Key 會傳到瀏覽器，請在 Google Cloud Console 限制 HTTP referrer 為網站網域。
3. 需要真實航班時，把 `CONFIG.aircraft.provider` 改為 `OPENSKY` 或 `ADSBX` 並設定相應憑證。
4. TDX 憑證以 Cloudflare Pages Production Secrets `TDX_CLIENT_ID` 和 `TDX_CLIENT_SECRET` 儲存；`/api/cctv` Pages Function 在伺服器端取得 TDX CCTV 資料，前端不接觸憑證或 Access Token。
5. Windy API 金鑰以 Cloudflare Pages Production Secret `WINDY_API_KEY` 儲存。`/api/windy-webcams` Pages Function 只代理台灣地區的 v3 地圖群集請求，使用 `X-WINDY-API-KEY` 標頭，並將成功結果短暫快取於 Cloudflare Edge；瀏覽器不會取得 API Key。
6. Windy 攝影機圖層在地圖 ZOOM 8 以上依可視範圍載入。點選標記時優先嵌入 API 提供的 Windy 播放器；無播放器時才顯示快照。快照只採用 API 回傳的可用尺寸並保持原尺寸或縮小，不放大；影像 URL 與玩家連結具短效性，因此只短暫快取 API 回應。
7. Windy API 使用遵守 [官方 Webcams API 條款](https://api.windy.com/webcams/terms)：只使用 API 回傳的圖片 URL、不拉伸圖片、每張快照連到 Windy 攝影機詳情頁，並在介面標示 Windy 來源。API v3 端點、玩家欄位和回應欄位參考 [官方遷移文件](https://api.windy.com/webcams/version-transfer) 及 [API 文件](https://api.windy.com/webcams/docs)；免費方案影像尺寸有限，但播放器尺寸不限，方案資訊參考 [官方定價頁](https://api.windy.com/webcams/pricing)。
8. 自訂監視器清單可將 `CONFIG.cctv.provider` 改為 `CUSTOM` 並設定 API URL。
9. 地震資料來自 USGS GeoJSON M2.5+ 過去 24 小時 feed；資料由 USGS 提供並約每分鐘更新。
10. 中心天氣由 [Open-Meteo Forecast API](https://open-meteo.com/en/docs) 提供，使用目前地圖中心座標；移動地圖後以節流方式查詢，也可手動刷新。
11. `/api/satellites` Pages Function 代理 CelesTrak VISUAL OMM JSON；邊緣與瀏覽器快取至少兩小時，符合 [CelesTrak GP 使用政策](https://celestrak.org/usage-policy.php) 的更新間隔要求。衛星位置由 [satellite.js 7.2.0](https://github.com/shashwatak/satellite-js) 的 SGP4 推算，並非即時遙測或精密導航資料；格式參考 [CelesTrak GP 欄位文件](https://celestrak.org/NORAD/documentation/gp-data-formats.php)。

## 檔案結構

- `index.html`：頁面結構與外部 CSS／JavaScript 的載入入口。
- `styles.css`：介面版面、深色主題、地圖 HUD 與手機版樣式。
- `app.js`：Google Maps、TDX 與 Windy 攝影機、飛機標記、人造衛星軌道推算與互動邏輯。
- `assets/solov-icon.jpg`：使用者提供的天眼系統品牌圖標。
- `favicon.ico`、`apple-touch-icon.png`：瀏覽器分頁與 iOS 主畫面圖標。
- `functions/api/`：Cloudflare Pages API Functions、伺服器端設定代理，以及 CCTV、Windy、衛星資料代理與快取。

## 技術

純 HTML + CSS + JavaScript，無其他框架依賴。
