/* ============================================================
   CONFIG — 所有需要外部 API 的位置都集中在這裡
   ============================================================ */
const CONFIG = {

  /* Google Maps Key 由 Pages Function 從環境變數送來，不存放於原始碼 */
  googleMapsApiKey: '',

  /* 地圖初始設定：全台灣、衛星圖、縮放 8 */
  map: {
    center: { lat: 23.6978, lng: 120.9605 },
    zoom: 8,
    mapTypeId: 'satellite',      // 'satellite' | 'hybrid'
    minZoom: 0,
    satelliteTrackingZoom: 0,
    maxZoom: 19
  },

  /* ---------- 飛機即時資料 ----------
     目前 provider = 'SIM'（模擬），填入 Key 後可改為：
       'OPENSKY' → OpenSky Network（免費，免 Key 亦可，但有流量限制）
       'ADSBX'   → ADS-B Exchange（需 RapidAPI Key）
  ------------------------------------ */
  aircraft: {
    provider: 'SIM',                       // 'SIM' | 'OPENSKY' | 'ADSBX'
    pollMs: 15000,                         // 真實資料輪詢間隔（毫秒）

    // OpenSky Network（台灣空域 bbox）
    opensky: {
      url: 'https://opensky-network.org/api/states/all',
      username: '',                        // 選填
      password: '',                        // 選填
      bbox: { lamin: 21.5, lomin: 119.0, lamax: 25.6, lomax: 122.5 }
    },

    // ADS-B Exchange（RapidAPI）
    adsbx: {
      apiKey: 'YOUR_ADSBX_API_KEY',        // ← 之後填入
      url: 'https://adsbexchange-com1.p.rapidapi.com/v2/lat/23.6978/lon/120.9605/dist/250/'
    }
  },

  /* ---------- 監視器 CCTV 資料 ----------
     provider 可改為：
       'TDX'    → 交通部 TDX（由 Pages Function 伺服器端認證）
       'CUSTOM' → 你自建的攝影機清單 API
     未設定時使用下方靜態清單（畫面顯示 NO SIGNAL 佔位）
  ---------------------------------------- */
  cctv: {
    provider: 'TDX',                       // 'TDX' | 'STATIC' | 'CUSTOM'
    tdx: {
      url: '/api/cctv'                     // Pages Function 使用伺服器端 TDX 憑證
    },
    customApi: 'YOUR_CCTV_API_URL',        // ← 之後填入（回傳 JSON 陣列）

    // 靜態監視節點（台灣各地示範點；stream 留空＝尚未串接）
    cameras: [
      { id:'CAM-101', name:'台北 · 市府路',     lat:25.0375, lng:121.5637, area:'台北市信義區', stream:'' },
      { id:'CAM-102', name:'台北 · 台北車站',   lat:25.0478, lng:121.5170, area:'台北市中正區', stream:'' },
      { id:'CAM-103', name:'桃園 · 國際機場',   lat:25.0797, lng:121.2342, area:'桃園市大園區', stream:'' },
      { id:'CAM-104', name:'國道1號 · 新竹段',  lat:24.8040, lng:120.9710, area:'新竹市',       stream:'' },
      { id:'CAM-105', name:'台中 · 台灣大道',   lat:24.1660, lng:120.6180, area:'台中市西屯區', stream:'' },
      { id:'CAM-106', name:'彰化 · 鹿港',       lat:24.0570, lng:120.4340, area:'彰化縣鹿港鎮', stream:'' },
      { id:'CAM-107', name:'南投 · 日月潭',     lat:23.8650, lng:120.9120, area:'南投縣魚池鄉', stream:'' },
      { id:'CAM-108', name:'雲林 · 斗六',       lat:23.7120, lng:120.5430, area:'雲林縣斗六市', stream:'' },
      { id:'CAM-109', name:'嘉義 · 阿里山',     lat:23.5100, lng:120.8000, area:'嘉義縣阿里山', stream:'' },
      { id:'CAM-110', name:'台南 · 安平港',     lat:22.9930, lng:120.1610, area:'台南市安平區', stream:'' },
      { id:'CAM-111', name:'高雄 · 85大樓',     lat:22.6120, lng:120.3010, area:'高雄市苓雅區', stream:'' },
      { id:'CAM-112', name:'墾丁 · 南灣',       lat:21.9550, lng:120.7570, area:'屏東縣恆春鎮', stream:'' },
      { id:'CAM-113', name:'台東 · 富岡漁港',   lat:22.7930, lng:121.1920, area:'台東縣台東市', stream:'' },
      { id:'CAM-114', name:'花蓮 · 太魯閣',     lat:24.1590, lng:121.6210, area:'花蓮縣秀林鄉', stream:'' },
      { id:'CAM-115', name:'宜蘭 · 蘇澳港',     lat:24.5960, lng:121.8420, area:'宜蘭縣蘇澳鎮', stream:'' },
      { id:'CAM-116', name:'澎湖 · 馬公港',     lat:23.5660, lng:119.5830, area:'澎湖縣馬公市', stream:'' }
    ]
  },

  /* 模擬飛機的移動倍率（1 = 真實速度，數值越大畫面越動感） */
  simSpeedFactor: 6
};

/* ============================================================
   全域狀態
   ============================================================ */
let map = null;                 // Google Map 實例
let infoWindow = null;          // 共用的資訊視窗
let aircraft = [];              // 飛機資料
let aircraftMarkers = new Map(); // id → Marker
let cameraMarkers = new Map();  // 僅保存當前視窗內的 CCTV Marker
let windyMarkers = new Map();   // Windy 攝影機獨立圖層，不與 TDX 節點混用
let windyCameraRecords = [];
let windyVisible = true;
let windyRequestController = null;
let windyRequestId = 0;
let windyRefreshTimer = 0;
let windyLastQueryKey = '';
let windyLastFetchAt = 0;
let windyLastRequestAt = 0;
let selectedWindyCameraId = null;
const CAMERA_MARKER_MIN_ZOOM = 10;
const MAX_VISIBLE_CAMERA_MARKERS = 250;
const WINDY_MARKER_MIN_ZOOM = 8;
const MAX_VISIBLE_WINDY_MARKERS = 250;
const WINDY_REGION = { north: 26.5, south: 21.5, east: 123.5, west: 117.5 };
const CAMERA_LIST_PAGE_SIZE = 80;
const CAMERA_FAVORITES_KEY = 'solov-camera-favorites-v1';
let cameraListLimit = CAMERA_LIST_PAGE_SIZE;
let cameraSearchQuery = '';
let showFavoriteCamerasOnly = false;
let favoriteCameraIds = readCameraFavorites();
let userLocationMarker = null;
let coordinateTargetMarker = null;
let cameraRefreshInProgress = false;
let fallbackFullscreen = false;
let selectedAircraftId = null;
let selectedCameraId = null;
let tickCount = 0;
let earthquakes = [];
let earthquakeMarkers = new Map();
let earthquakesVisible = false;
let earthquakeMagnitudeFilter = '2.5';
let earthquakeRefreshInProgress = false;
let earthquakeUpdatedAt = 0;
let earthquakeRequestController = null;
let earthquakeRequestId = 0;
let weatherRequestController = null;
let weatherRequestId = 0;
let weatherLastCenter = null;
let weatherLastFetchAt = 0;
let weatherDebounceTimer = 0;
let satelliteRecords = [];
let satellitePositions = new Map();
let satelliteMarkers = new Map();
let satelliteModule = null;
let satelliteModulePromise = null;
let satelliteDataPromise = null;
let satelliteTrackingActive = false;
let satelliteTrackingTimer = 0;
let satelliteLoadFailed = false;
let satelliteListUpdatedAt = 0;
let satelliteSearchQuery = '';
let selectedSatelliteId = null;
let satelliteInfoOpen = false;

const $ = (id) => document.getElementById(id);

function readSharedView(){
  const params = new URLSearchParams(window.location.search);
  const rawLat = params.get('lat'), rawLng = params.get('lng'), rawZoom = params.get('z');
  const lat = rawLat !== null && rawLat.trim() !== '' ? Number(rawLat) : NaN;
  const lng = rawLng !== null && rawLng.trim() !== '' ? Number(rawLng) : NaN;
  const zoom = rawZoom !== null && rawZoom.trim() !== '' ? Number(rawZoom) : NaN;
  const mapType = params.get('map');
  const quakeMag = params.get('qmag');
  return {
    center: Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
      ? { lat, lng } : null,
    zoom: Number.isFinite(zoom) ? Math.max(CONFIG.map.minZoom, Math.min(CONFIG.map.maxZoom, Math.round(zoom))) : null,
    mapType: mapType === 'hybrid' || mapType === 'satellite' ? mapType : null,
    earthquakes: params.get('quake') === '1',
    quakeMag: ['2.5', '4.5', 'significant'].includes(quakeMag) ? quakeMag : null
  };
}

const sharedView = readSharedView();
earthquakesVisible = sharedView.earthquakes;
earthquakeMagnitudeFilter = sharedView.quakeMag || '2.5';

/* ============================================================
   工具函式
   ============================================================ */

/** 座標格式化：23.6978°N 120.9605°E */
function formatLatLng(lat, lng){
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns} ${Math.abs(lng).toFixed(4)}°${ew}`;
}

/** 更新頂部游標座標顯示 */
function setCursorCoord(lat, lng){
  $('cursorCoord').textContent = formatLatLng(lat, lng);
}

/* ------------------------------------------------------------
   離線模擬圖層
   Google Maps 尚未載入時，用線性換算把經緯度投影到地圖區塊上，
   讓飛機與監視節點在待命畫面中依然可見、可點擊。
   ------------------------------------------------------------ */
const SIM_BBOX = { north: 25.8, south: 21.4, west: 119.0, east: 122.5 };

function latLngToPercent(lat, lng){
  const fx = (lng - SIM_BBOX.west) / (SIM_BBOX.east - SIM_BBOX.west);
  const fy = (SIM_BBOX.north - lat) / (SIM_BBOX.north - SIM_BBOX.south);
  return {
    x: Math.max(0, Math.min(1, fx)) * 100,
    y: Math.max(0, Math.min(1, fy)) * 100
  };
}

/** 更新模擬圖層上的飛機位置 */
function updateSimLayer(){
  if (map) return;
  const layer = $('simLayer');
  aircraft.forEach(a => {
    let el = layer.querySelector(`[data-plane="${a.id}"]`);
    if (!el){
      el = document.createElement('div');
      el.className = 'sim-plane';
      el.dataset.plane = a.id;
      el.title = a.cs;
      layer.appendChild(el);
    }
    const p = latLngToPercent(a.lat, a.lng);
    el.style.left = p.x + '%';
    el.style.top = p.y + '%';
    el.style.transform = `translate(-50%,-50%) rotate(${a.hdg}deg)`;
  });
}

/** 更新模擬圖層上的監視節點 */
function updateSimCameras(){
  if (map) return;
  const layer = $('simLayer');
  layer.querySelectorAll('.sim-cam').forEach(el => el.remove());
  // 待命模式只是示意，不建立全量 TDX 節點，以免地圖尚未就緒時卡住畫面。
  CONFIG.cctv.cameras.slice(0, 40).forEach(c => {
    const p = latLngToPercent(c.lat, c.lng);
    const el = document.createElement('div');
    el.className = 'sim-cam';
    el.dataset.cam = c.id;
    el.title = c.name;
    el.style.left = p.x + '%';
    el.style.top = p.y + '%';
    el.onclick = () => selectCamera(c.id);
    layer.appendChild(el);
  });
}

/** 系統日誌 */
function addLog(msg, type = ''){
  const box = $('logBox');
  const t = new Date().toLocaleTimeString('zh-TW', { hour12:false, timeZone:'Asia/Taipei' });
  const line = document.createElement('div');
  const time = document.createElement('span');
  time.className = 'log-time';
  time.textContent = `[${t}] `;
  const message = document.createElement('span');
  if (type) message.className = type;
  message.textContent = msg;
  line.append(time, message);
  box.prepend(line);
  while (box.children.length > 7) box.removeChild(box.lastChild);
}

/** 文字形式的相對高度 FL（flight level） */
function toFL(altFt){
  return 'FL' + String(Math.round(altFt / 100)).padStart(3, '0');
}

/* ============================================================
   時鐘
   ============================================================ */
function updateClock(){
  const now = new Date();
  $('clockTime').textContent = now.toLocaleTimeString('zh-TW', { hour12:false, timeZone:'Asia/Taipei' });
  $('clockDate').textContent = now.toLocaleDateString('zh-TW', { timeZone:'Asia/Taipei' })
                                  .replace(/\//g, ' / ');
  if (!$('cctv').classList.contains('windy-feed')) {
    $('cctvTime').textContent = now.toLocaleTimeString('zh-TW', { hour12:false, timeZone:'Asia/Taipei' });
  }
}
setInterval(updateClock, 1000);
updateClock();

/* ============================================================
   Google Maps 載入與初始化
   ============================================================ */

/** 從 Pages Function 取得環境變數，再載入 Google Maps JS API */
async function loadGoogleMaps(){
  let key = '';
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const config = await response.json();
    key = config.googleMapsApiKey || '';
    CONFIG.googleMapsApiKey = key;
  } catch (error) {
    addLog('無法讀取 Pages 設定，進入待命模式', 'warn');
    setConnection('STANDBY', 'gold');
    return;
  }
  if (!key){
    addLog('未設定 GOOGLE_MAPS_API_KEY，進入待命模式', 'warn');
    setConnection('STANDBY', 'gold');
    return;
  }
  window.initMap = initMap;
  const s = document.createElement('script');
  s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=geometry&language=zh-TW&region=TW&v=weekly&callback=initMap`;
  s.async = true;
  s.defer = true;
  s.onerror = () => { addLog('Google Maps 載入失敗', 'err'); setConnection('OFFLINE', 'red'); };
  document.head.appendChild(s);
}

/** 地圖初始化（Google Maps 載入完成後自動呼叫） */
function initMap(){
  const el = $('map');

  map = new google.maps.Map(el, {
    center: sharedView.center || CONFIG.map.center,
    zoom: sharedView.zoom ?? CONFIG.map.zoom,
    mapTypeId: sharedView.mapType || CONFIG.map.mapTypeId,
    minZoom: CONFIG.map.minZoom,
    maxZoom: CONFIG.map.maxZoom,
    disableDefaultUI: true,             // 關閉預設 UI，改用自訂 HUD 按鈕
    gestureHandling: 'greedy',          // 手機可單指拖曳
    clickableIcons: false,
    keyboardShortcuts: false,
    backgroundColor: '#03070a',
    tilt: 0
  });

  infoWindow = new google.maps.InfoWindow({ maxWidth: 280 });
  infoWindow.addListener('closeclick', () => { satelliteInfoOpen = false; });

  /* 隱藏待命畫面（地圖已就緒） */
  setTimeout(() => $('fallback').classList.add('hide'), 400);
  $('simLayer').classList.add('hide');   // 地圖就緒後隱藏離線模擬圖層

  /* --- 滑鼠移動：即時更新頂部座標 --- */
  map.addListener('mousemove', (e) => {
    if (!e.latLng) return;
    setCursorCoord(e.latLng.lat(), e.latLng.lng());
  });

  /* --- 地圖移動/縮放：更新面板中心座標與縮放等級 --- */
  const syncView = () => {
    const c = map.getCenter();
    const z = map.getZoom();
    $('centerCoord').textContent = formatLatLng(c.lat(), c.lng());
    $('zoomLevel').textContent = z;
    $('scaleText').textContent = `ZOOM ${z} · CENTER ${c.lat().toFixed(3)}, ${c.lng().toFixed(3)}`;
  };
  map.addListener('idle', () => {
    syncView();
    updateCameraMarkers();
    scheduleWindyCameras();
    syncEarthquakeMarkers();
    syncSatelliteTracking();
    scheduleCenterWeather();
  });
  map.addListener('zoom_changed', () => {
    syncView();
    syncSatelliteTracking();
  });
  syncView();

  /* --- 自訂控制鈕 --- */
  $('zoomIn').onclick  = () => map.setZoom(map.getZoom() + 1);
  $('zoomOut').onclick = () => map.setZoom(map.getZoom() - 1);

  $('btnSat').onclick = () => {
    map.setMapTypeId('satellite');
    $('btnSat').classList.add('active');
    $('btnHyb').classList.remove('active');
    $('modeStatus').textContent = '衛星 SATELLITE';
    addLog('圖層切換：衛星影像');
  };
  $('btnHyb').onclick = () => {
    map.setMapTypeId('hybrid');
    $('btnHyb').classList.add('active');
    $('btnSat').classList.remove('active');
    $('modeStatus').textContent = '混合 HYBRID';
    addLog('圖層切換：混合影像');
  };
  $('earthquakeToggle').onclick = toggleEarthquakeLayer;
  $('satelliteSearch').addEventListener('input', (event) => {
    satelliteSearchQuery = event.currentTarget.value.trim().toLocaleLowerCase();
    if (map && satellitePositions.size) renderSatelliteList(map.getCenter());
  });
  $('shareView').onclick = shareMapView;
  $('earthquakeToggle').setAttribute('aria-pressed', String(earthquakesVisible));
  $('earthquakeToggle').classList.toggle('active', earthquakesVisible);
  $('earthquakeToggle').textContent = earthquakesVisible ? '隱藏地震' : '顯示地震';
  $('quakeMagnitude').value = earthquakeMagnitudeFilter;
  $('btnSat').classList.toggle('active', map.getMapTypeId() === 'satellite');
  $('btnHyb').classList.toggle('active', map.getMapTypeId() === 'hybrid');
  if (map.getMapTypeId() === 'hybrid') $('modeStatus').textContent = '混合 HYBRID';
  $('homeMap').onclick = () => {
    map.panTo(CONFIG.map.center);
    map.setZoom(CONFIG.map.zoom);
    addLog('視角已重設：台灣全景', 'ok');
  };
  $('locateMe').onclick = locateUser;
  $('toggleFullscreen').onclick = toggleMapFullscreen;
  document.addEventListener('fullscreenchange', syncFullscreenButton);
  window.addEventListener('resize', () => google.maps.event.trigger(map, 'resize'));

  setConnection('ONLINE', 'green');
  addLog('衛星圖層初始化完成', 'ok');
  addLog('台灣全域掃描啟動', 'ok');

  /* 繪製監視器節點 */
  renderCameras();
  renderEarthquakeList();
  syncEarthquakeMarkers();
  /* 若機隊資料已存在，補上地圖標記 */
  if (aircraft.length) drawAircraft();
}

/* ============================================================
   人造衛星追蹤（只在最低縮放層級載入與推算）
   ============================================================ */
const SATELLITE_MODULE_URL = 'https://cdn.jsdelivr.net/npm/satellite.js@7.2.0/+esm';
const SATELLITE_UPDATE_MS = 2000;

function setSatelliteTag(label, live = false){
  const tag = $('satelliteTag');
  tag.textContent = label;
  tag.classList.toggle('live', live);
}

function setSatelliteListMessage(message){
  const list = $('satelliteList');
  const empty = document.createElement('div');
  empty.className = 'empty-state';
  empty.textContent = message;
  list.replaceChildren(empty);
}

function loadSatelliteModule(){
  if (!satelliteModulePromise){
    satelliteModulePromise = import(SATELLITE_MODULE_URL).then(module => {
      if (typeof module.json2satrec !== 'function' || typeof module.propagate !== 'function'){
        throw new Error('satellite_module_api_missing');
      }
      satelliteModule = module;
      return module;
    });
  }
  return satelliteModulePromise;
}

async function loadSatelliteData(){
  if (satelliteRecords.length) return satelliteRecords;
  if (satelliteLoadFailed) throw new Error('satellite_loading_stopped');
  if (satelliteDataPromise) return satelliteDataPromise;

  satelliteDataPromise = (async () => {
    await loadSatelliteModule();
    const response = await fetch('/api/satellites', {
      headers: { Accept: 'application/json' },
      cache: 'default'
    });
    if (response.status !== 200){
      throw new Error(`satellite_feed_http_${response.status}`);
    }
    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error('satellite_feed_invalid');

    const records = [];
    payload.forEach(omm => {
      try {
        const satrec = satelliteModule.json2satrec(omm);
        const id = String(omm.NORAD_CAT_ID || '');
        const name = String(omm.OBJECT_NAME || '').trim();
        if (!id || !name || !satrec) return;
        records.push({ id, name: name.slice(0, 100), objectId: String(omm.OBJECT_ID || ''), satrec });
      } catch (_) { /* Skip malformed OMM records; never retry the upstream feed here. */ }
    });
    if (!records.length) throw new Error('satellite_feed_empty');

    satelliteRecords = records;
    $('satelliteStatus').textContent = '軌道推算中';
    $('satelliteVisibleCount').textContent = `— / ${records.length} 顆`;
    return records;
  })().catch(error => {
    satelliteLoadFailed = true;
    setSatelliteTag('OFFLINE');
    $('satelliteStatus').textContent = '載入失敗，已停止重試';
    $('satelliteVisibleCount').textContent = '無資料';
    setSatelliteListMessage('衛星資料或推算模組無法載入；此頁面不會自動重試，請稍後重新整理。');
    addLog('衛星資料載入失敗，已停止自動重試', 'warn');
    throw error;
  });
  return satelliteDataPromise;
}

function satelliteSymbol(selected){
  return {
    path: google.maps.SymbolPath.CIRCLE,
    scale: selected ? 6 : 3.7,
    fillColor: selected ? '#e3bb63' : '#37e5d6',
    fillOpacity: 0.95,
    strokeColor: '#061319',
    strokeWeight: selected ? 1.8 : 1.1
  };
}

function syncSatelliteTracking(){
  if (!map) return;
  const shouldTrack = map.getZoom() <= CONFIG.map.satelliteTrackingZoom;
  if (shouldTrack === satelliteTrackingActive){
    if (shouldTrack) updateSatellitePositions();
    return;
  }

  satelliteTrackingActive = shouldTrack;
  if (!shouldTrack){
    clearInterval(satelliteTrackingTimer);
    satelliteTrackingTimer = 0;
    satelliteMarkers.forEach(marker => marker.setMap(null));
    satelliteMarkers.clear();
    satellitePositions.clear();
    if (satelliteInfoOpen){
      infoWindow.close();
      satelliteInfoOpen = false;
    }
    if (!satelliteLoadFailed){
      setSatelliteTag('STANDBY');
      $('satelliteStatus').textContent = '縮至 ZOOM 0 啟動';
      $('satelliteVisibleCount').textContent = satelliteRecords.length
        ? `已快取 ${satelliteRecords.length} 顆` : '尚未載入';
      setSatelliteListMessage('縮小地圖至 ZOOM 0，即可啟動全球衛星追蹤。');
    }
    return;
  }

  if (satelliteLoadFailed) return;
  setSatelliteTag('LOADING', true);
  $('satelliteStatus').textContent = '載入軌道資料…';
  $('satelliteVisibleCount').textContent = '等待資料';
  setSatelliteListMessage('正在取得軌道資料並計算位置…');
  satelliteTrackingTimer = window.setInterval(updateSatellitePositions, SATELLITE_UPDATE_MS);
  loadSatelliteData().then(() => {
    if (satelliteTrackingActive) updateSatellitePositions();
  }).catch(() => { /* The visible panel reports the stopped request. */ });
}

function updateSatellitePositions(){
  if (!map || !satelliteTrackingActive || !satelliteModule || !satelliteRecords.length) return;
  const bounds = map.getBounds();
  const center = map.getCenter();
  if (!bounds || !center) return;

  const now = new Date();
  const gmst = satelliteModule.gstime(now);
  const nextPositions = new Map();
  const visible = [];
  const visibleIds = new Set();
  satelliteRecords.forEach(record => {
    try {
      const pv = satelliteModule.propagate(record.satrec, now);
      if (!pv || !pv.position || !Number.isFinite(pv.position.x)) return;
      const geodetic = satelliteModule.eciToGeodetic(pv.position, gmst);
      const lat = satelliteModule.degreesLat(geodetic.latitude);
      const lng = satelliteModule.degreesLong(geodetic.longitude);
      const altitudeKm = geodetic.height;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(altitudeKm) || altitudeKm <= 0) return;

      const position = { lat, lng };
      const state = { ...record, position, altitudeKm };
      nextPositions.set(record.id, state);
      if (!bounds.contains(position)) return;
      visible.push(state);
      visibleIds.add(record.id);

      let marker = satelliteMarkers.get(record.id);
      if (!marker){
        marker = new google.maps.Marker({
          map, position, icon: satelliteSymbol(record.id === selectedSatelliteId),
          title: `${record.name} · NORAD ${record.id}`, zIndex: 100, optimized: true
        });
        marker.addListener('click', () => selectSatellite(record.id));
        satelliteMarkers.set(record.id, marker);
      } else {
        marker.setMap(map);
        marker.setPosition(position);
        marker.setIcon(satelliteSymbol(record.id === selectedSatelliteId));
      }
      if (record.id === selectedSatelliteId && satelliteInfoOpen){
        infoWindow.setPosition(position);
        infoWindow.setContent(satelliteInfoContent(state, now));
      }
    } catch (_) { /* One invalid or decayed orbit must not stop the remaining tracks. */ }
  });

  satelliteMarkers.forEach((marker, id) => {
    if (!visibleIds.has(id)){
      marker.setMap(null);
      satelliteMarkers.delete(id);
    }
  });
  satellitePositions = nextPositions;
  $('satelliteStatus').textContent = visible.length ? '軌道推算中' : '視窗內無目標';
  $('satelliteVisibleCount').textContent = `${visible.length} / ${satelliteRecords.length} 顆`;
  $('satellitePositionTime').textContent = now.toLocaleTimeString('zh-TW', {
    hour12: false, timeZone: 'Asia/Taipei'
  });
  setSatelliteTag('TRACKING', true);

  if (now.getTime() - satelliteListUpdatedAt >= 10000){
    renderSatelliteList(center);
    satelliteListUpdatedAt = now.getTime();
  }
}

function renderSatelliteList(center){
  const list = $('satelliteList');
  const scrollTop = list.scrollTop;
  const lat0 = center.lat() * Math.PI / 180;
  const query = satelliteSearchQuery;
  const nearest = Array.from(satellitePositions.values()).filter(state =>
    !query || `${state.name} ${state.id} ${state.objectId}`.toLocaleLowerCase().includes(query)
  ).sort((a,b) => {
    const da = (a.position.lat-center.lat()) ** 2 + ((a.position.lng-center.lng()) * Math.cos(lat0)) ** 2;
    const db = (b.position.lat-center.lat()) ** 2 + ((b.position.lng-center.lng()) * Math.cos(lat0)) ** 2;
    return da - db;
  }).slice(0, query ? 20 : 8);

  if (!nearest.length){
    setSatelliteListMessage(query ? '找不到相符的名稱、NORAD 編號或軌道識別碼。' : '目前沒有可推算的衛星；拖曳地圖可查看其他區域。');
    return;
  }
  list.replaceChildren();
  nearest.forEach(state => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `item satellite-item${state.id === selectedSatelliteId ? ' active' : ''}`;
    button.setAttribute('aria-label', `追蹤 ${state.name}，NORAD ${state.id}`);
    const top = document.createElement('span');
    top.className = 'top-line';
    const name = document.createElement('span');
    name.className = 'code satellite-name';
    name.textContent = state.name;
    const id = document.createElement('span');
    id.className = 'type';
    id.textContent = `NORAD ${state.id}`;
    top.append(name, id);
    const sub = document.createElement('span');
    sub.className = 'sub';
    const coordinates = document.createElement('span');
    coordinates.textContent = `${state.position.lat.toFixed(2)}, ${state.position.lng.toFixed(2)}`;
    const altitude = document.createElement('span');
    altitude.className = 'hi';
    altitude.textContent = `高度 ${state.altitudeKm.toFixed(0)} km`;
    sub.append(coordinates, altitude);
    button.append(top, sub);
    button.addEventListener('click', () => selectSatellite(state.id));
    list.appendChild(button);
  });
  list.scrollTop = scrollTop;
}

function selectSatellite(id){
  const state = satellitePositions.get(String(id));
  if (!state || !map) return;
  selectedSatelliteId = state.id;
  map.panTo(state.position);
  if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
  showSatelliteInfo(state);
  renderSatelliteList(map.getCenter());
  updateSatellitePositions();
}

function satelliteInfoContent(state, at = new Date()){
  return `<div class="iw"><h4>人造衛星 · 軌道推算</h4>
    <div class="r"><span>目標</span><span>${escapeHtml(state.name)}</span></div>
    <div class="r"><span>NORAD 編號</span><span>${escapeHtml(state.id)}</span></div>
    <div class="r"><span>高度</span><span>${state.altitudeKm.toFixed(1)} km</span></div>
    <div class="r"><span>地面投影</span><span>${state.position.lat.toFixed(3)}, ${state.position.lng.toFixed(3)}</span></div>
    <div class="r"><span>推算時間</span><span>${at.toLocaleTimeString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'})}</span></div>
    <div class="note">位置由軌道元素推算，並非即時遙測資料。</div></div>`;
}

function showSatelliteInfo(state){
  if (!map || !infoWindow) return;
  satelliteInfoOpen = true;
  infoWindow.setContent(satelliteInfoContent(state));
  infoWindow.setPosition(state.position);
  infoWindow.open({ map });
}

/** 更新頂部連線狀態 */
function setConnection(text, color){
  $('connStatus').textContent = text;
  const dot = $('connDot');
  dot.className = 'dot ' + (color === 'green' ? '' : color);
}

/* ============================================================
   空中目標（飛機）
   ============================================================ */

/* 模擬機群：航線涵蓋台灣本島與周邊空域 */
const SIM_SEED = [
  { cs:'EVA872',  type:'B787-9',   op:'長榮航空', lat:24.85, lng:121.15, hdg:215, alt:32500, spd:465 },
  { cs:'CAL102',  type:'A350-900', op:'中華航空', lat:23.95, lng:120.35, hdg:32,  alt:38000, spd:482 },
  { cs:'SJX812',  type:'A321neo',  op:'星宇航空', lat:22.75, lng:120.55, hdg:14,  alt:21000, spd:410 },
  { cs:'UIA8921', type:'ATR72-600',op:'立榮航空', lat:25.05, lng:121.55, hdg:248, alt:12000, spd:240 },
  { cs:'MDA511',  type:'ATR72-600',op:'華信航空', lat:23.55, lng:119.65, hdg:96,  alt:8000,  spd:212 },
  { cs:'CPA450',  type:'A330-300', op:'國泰航空', lat:21.95, lng:120.15, hdg:41,  alt:36000, spd:470 },
  { cs:'JAL809',  type:'B767-300', op:'日本航空', lat:25.25, lng:122.05, hdg:198, alt:34000, spd:455 },
  { cs:'TRA6812', type:'A320neo',  op:'台灣虎航', lat:22.35, lng:121.25, hdg:330, alt:29000, spd:430 },
  { cs:'NCA812',  type:'B747-8F',  op:'貨運航班', lat:24.35, lng:119.95, hdg:118, alt:31000, spd:460 },
  { cs:'RCH335',  type:'C-130J',   op:'運輸機',   lat:23.15, lng:121.95, hdg:272, alt:18000, spd:300 },
  { cs:'KHH77',   type:'UH-60M',   op:'空勤總隊', lat:22.62, lng:120.28, hdg:80,  alt:1500,  spd:120 },
  { cs:'PCH01',   type:'AS365',    op:'海巡署',   lat:24.15, lng:121.75, hdg:152, alt:900,   spd:110 }
];

/** 建立模擬機隊資料 */
function buildSimAircraft(){
  aircraft = SIM_SEED.map((a, i) => ({
    id: 'AC-' + String(i + 1).padStart(3, '0'),
    cs: a.cs,
    type: a.type,
    op: a.op,
    lat: a.lat,
    lng: a.lng,
    hdg: a.hdg,
    alt: a.alt,
    spd: a.spd,
    simulated: true
  }));
}

/** 飛機圖示（SVG 箭頭，隨航向旋轉） */
function aircraftSymbol(heading){
  return {
    path: 'M 0 -1 L 0.55 0.85 L 0 0.45 L -0.55 0.85 Z',
    fillColor: '#e3bb63',
    fillOpacity: 0.95,
    strokeColor: '#0a0a0a',
    strokeWeight: 1,
    scale: 9,
    rotation: heading,
    anchor: new google.maps.Point(0, 0)
  };
}

/** 監視器圖示（菱形） */
function cameraSymbol(){
  return {
    path: 'M 0 -0.6 L 0.6 0 L 0 0.6 L -0.6 0 Z',
    fillColor: '#37e5d6',
    fillOpacity: 0.9,
    strokeColor: '#04222a',
    strokeWeight: 1.4,
    scale: 6,
    anchor: new google.maps.Point(0, 0)
  };
}

/** 啟動追蹤（依 CONFIG.aircraft.provider 決定資料來源） */
function startAircraftTracking(){
  if (window.__trackingStarted) return;   // 避免重複啟動
  window.__trackingStarted = true;

  if (CONFIG.aircraft.provider === 'SIM' || !CONFIG.aircraft.provider){
    buildSimAircraft();
    drawAircraft();
    addLog(`模擬機群上線：${aircraft.length} 架`, 'ok');
    setInterval(tickSimAircraft, 1000);         // 每秒更新位置
  } else {
    fetchLiveAircraft();                         // 抓取真實資料
    setInterval(fetchLiveAircraft, CONFIG.aircraft.pollMs);
  }
  setInterval(renderAircraftList, 2000);         // 每 2 秒刷新左側清單
}

/** 每秒推進模擬飛機位置（含邊界重生） */
function tickSimAircraft(){
  tickCount++;
  aircraft.forEach(a => {
    const rad = a.hdg * Math.PI / 180;
    // 速度換算：節 → 度/秒（並乘上模擬倍率讓畫面更有動感）
    const v = a.spd * 0.0000018 * CONFIG.simSpeedFactor;
    a.lat += Math.cos(rad) * v;
    a.lng += (Math.sin(rad) * v) / Math.cos(a.lat * Math.PI / 180);

    // 航向微幅修正（模擬真實飛行）
    if (tickCount % 6 === 0) a.hdg = (a.hdg + (Math.random() - 0.5) * 6 + 360) % 360;

    // 超出台灣空域 → 從另一側重新進入
    if (a.lat > 25.8) { a.lat = 21.6; a.lng = 119.2 + Math.random() * 3.2; }
    if (a.lat < 21.4) { a.lat = 25.7; a.lng = 119.2 + Math.random() * 3.2; }
    if (a.lng > 122.6) a.lng = 119.1;
    if (a.lng < 119.0) a.lng = 122.5;
  });

  // 更新地圖上的標記
  aircraft.forEach(a => {
    const m = aircraftMarkers.get(a.id);
    if (!m) return;
    m.setPosition({ lat: a.lat, lng: a.lng });
    m.setIcon(aircraftSymbol(a.hdg));
  });

  // 讓延遲數值有些微跳動，增加真實感
  if (tickCount % 3 === 0){
    $('latency').textContent = (110 + Math.floor(Math.random() * 40)) + ' ms';
  }

  updateSimLayer();   // 地圖未就緒時同步更新模擬圖層
}

/** 依資料建立/更新飛機標記 */
function drawAircraft(){
  // 地圖尚未就緒時，仍保留資料與清單，僅略過標記繪製
  if (map){
    aircraft.forEach(a => {
      const marker = new google.maps.Marker({
        map,
        position: { lat: a.lat, lng: a.lng },
        icon: aircraftSymbol(a.hdg),
        title: a.cs,
        zIndex: 100,
        optimized: false
      });

      marker.addListener('click', () => {
        selectedAircraftId = a.id;
        highlightAircraftItem(a.id);
        openAircraftInfo(a);
      });

      aircraftMarkers.set(a.id, marker);
    });
  }
  $('acCount').textContent = aircraft.length;
  renderAircraftList();
  updateSimLayer();
}

/** 飛機資訊視窗 */
function openAircraftInfo(a){
  if (!map || !infoWindow) return;
  const marker = aircraftMarkers.get(a.id);
  if (!marker) return;
  satelliteInfoOpen = false;
  infoWindow.setContent(`
    <div class="iw">
      <h4>${a.cs} · ${a.type}</h4>
      <div class="r"><span>航空公司</span><span>${a.op}</span></div>
      <div class="r"><span>高度</span><span>${a.alt.toLocaleString()} ft / ${toFL(a.alt)}</span></div>
      <div class="r"><span>速度</span><span>${Math.round(a.spd)} kt</span></div>
      <div class="r"><span>航向</span><span>${String(Math.round(a.hdg)).padStart(3,'0')}°</span></div>
      <div class="r"><span>位置</span><span>${a.lat.toFixed(4)}, ${a.lng.toFixed(4)}</span></div>
      <div class="r"><span>識別碼</span><span>${a.id}</span></div>
      <div class="note">${a.simulated ? '模擬資料 · 接入 OpenSky / ADS-B 後顯示即時航班' : `即時資料 · ${a.src || 'ADS-B'}`}</div>
    </div>
  `);
  infoWindow.open(map, marker);
}

/** 左側空中目標清單 */
function renderAircraftList(){
  const box = $('aircraftList');
  const sorted = [...aircraft].sort((x, y) => y.alt - x.alt).slice(0, 8);
  box.innerHTML = sorted.map(a => `
    <div class="item ${a.id === selectedAircraftId ? 'active' : ''}" data-ac="${a.id}">
      <div class="top-line">
        <span class="code">${a.cs}</span>
        <span class="type">${a.type}</span>
      </div>
      <div class="sub">
        <span class="hi">${toFL(a.alt)}</span>
        <span>${Math.round(a.spd)}kt</span>
        <span>HDG ${String(Math.round(a.hdg)).padStart(3,'0')}</span>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('[data-ac]').forEach(el => {
    el.onclick = () => {
      const a = aircraft.find(x => x.id === el.dataset.ac);
      if (!a) return;
      selectedAircraftId = a.id;
      renderAircraftList();
      if (map){
        if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
        map.panTo({ lat: a.lat, lng: a.lng });
        if (map.getZoom() < 9) map.setZoom(9);
        openAircraftInfo(a);
      }
    };
  });
  $('acCount').textContent = aircraft.length;
}

function highlightAircraftItem(id){
  document.querySelectorAll('#aircraftList .item').forEach(el => {
    el.classList.toggle('active', el.dataset.ac === id);
  });
}

/* ------------------------------------------------------------
   【待串接】OpenSky / ADS-B Exchange 真實航班資料
   ------------------------------------------------------------
   啟用方式：把 CONFIG.aircraft.provider 改成 'OPENSKY' 或 'ADSBX'
   ------------------------------------------------------------ */
async function fetchLiveAircraft(){
  try{
    let list = [];

    if (CONFIG.aircraft.provider === 'OPENSKY'){
      const b = CONFIG.aircraft.opensky.bbox;
      const url = `${CONFIG.aircraft.opensky.url}?lamin=${b.lamin}&lomin=${b.lomin}&lamax=${b.lamax}&lomax=${b.lomax}`;
      const res = await fetch(url);              // 如需帳號，加上 Authorization header
      const data = await res.json();
      list = (data.states || []).map((s, i) => ({
        id: 'LIVE-' + (s[0] || i),
        cs: (s[1] || 'UNKNOWN').trim(),
        type: '—',
        op: s[2] || '—',
        lat: s[6],
        lng: s[5],
        hdg: s[10] || 0,
        alt: (s[13] || s[7] || 0) * 3.28084,     // 公尺 → 英呎
        spd: (s[9] || 0) * 1.94384,              // m/s → 節
        simulated: false,
        src: 'OpenSky'
      })).filter(a => a.lat && a.lng);

    } else if (CONFIG.aircraft.provider === 'ADSBX'){
      // ADS-B Exchange（RapidAPI）：填入 Key 後即可使用
      const res = await fetch(CONFIG.aircraft.adsbx.url, {
        headers: {
          'X-RapidAPI-Key': CONFIG.aircraft.adsbx.apiKey,
          'X-RapidAPI-Host': 'adsbexchange-com1.p.rapidapi.com'
        }
      });
      const data = await res.json();
      list = (data.ac || []).map(a => ({
        id: 'ADSB-' + a.hex,
        cs: (a.flight || a.r || a.hex).trim(),
        type: a.t || '—',
        op: a.ownOp || '—',
        lat: a.lat, lng: a.lon,
        hdg: a.track || 0,
        alt: a.alt_baro || 0,
        spd: a.gs || 0,
        simulated: false,
        src: 'ADS-B'
      }));
    }

    if (!list.length){ addLog('即時航班回傳為空，維持現有目標', 'warn'); return; }

    // 移除舊標記後重繪
    aircraftMarkers.forEach(m => m.setMap(null));
    aircraftMarkers.clear();
    aircraft = list;
    drawAircraft();
    addLog(`即時航班更新：${list.length} 架`, 'ok');

  } catch (err){
    console.error(err);
    addLog('即時航班取得失敗，請檢查 API', 'err');
  }
}

/* ============================================================
   監視器節點（CCTV）
   ============================================================ */
function escapeHtml(value){
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
}

function renderCameras(){
  const cams = CONFIG.cctv.cameras;
  $('camCount').textContent = cams.length;
  $('camTag').textContent = 'CCTV · ' + cams.length;
  cameraListLimit = CAMERA_LIST_PAGE_SIZE;
  renderCameraList();
  // 地圖未就緒時使用模擬節點；地圖就緒後依縮放和視窗範圍載入標記。
  if (!map){ updateSimCameras(); return; }
  updateCameraMarkers();
}

/** 搜尋、收藏篩選與分批呈現大型攝影機清單。 */
function renderCameraList(){
  const cams = CONFIG.cctv.cameras;
  const box = $('cameraList');
  const query = cameraSearchQuery.trim().toLocaleLowerCase('zh-Hant');
  const matches = cams.filter(camera => {
    if (showFavoriteCamerasOnly && !favoriteCameraIds.has(camera.id)) return false;
    if (!query) return true;
    return `${camera.id} ${camera.name} ${camera.area}`.toLocaleLowerCase('zh-Hant').includes(query);
  });
  const visible = matches.slice(0, cameraListLimit);
  box.innerHTML = visible.map(c => `
    <div class="item camera-item ${c.id === selectedCameraId ? 'active' : ''}" data-cam="${escapeHtml(c.id)}">
      <div class="top-line">
        <button class="camera-select" type="button" aria-label="開啟監視器：${escapeHtml(c.name)}"><span class="code">${escapeHtml(c.name)}</span><span class="type">${escapeHtml(c.id)}</span></button>
        <button class="camera-star ${favoriteCameraIds.has(c.id) ? 'is-favorite' : ''}" type="button" data-favorite="${escapeHtml(c.id)}" aria-label="${favoriteCameraIds.has(c.id) ? '取消收藏' : '收藏'} ${escapeHtml(c.name)}" aria-pressed="${favoriteCameraIds.has(c.id)}">${favoriteCameraIds.has(c.id) ? '★' : '☆'}</button>
      </div>
      <div class="sub">
        <span class="hi">${escapeHtml(c.area)}</span>
        <span>${c.stream ? 'LIVE' : 'NO SIGNAL'}</span>
      </div>
    </div>
  `).join('');
  $('cameraResults').textContent = matches.length
    ? `顯示 ${visible.length} / ${matches.length} 台 · 已載入 ${cams.length} 台`
    : (cams.length ? '沒有符合條件的監視器' : '目前沒有可用監視器');
  const loadMore = $('cameraLoadMore');
  loadMore.hidden = visible.length >= matches.length;
  loadMore.textContent = `載入更多（${Math.min(CAMERA_LIST_PAGE_SIZE, matches.length - visible.length)} 台）`;
  box.querySelectorAll('[data-cam]').forEach(el => {
    el.onclick = event => {
      if (event.target.closest('[data-favorite]')) return;
      selectCamera(el.dataset.cam);
    };
  });
  box.querySelectorAll('[data-favorite]').forEach(button => {
    button.onclick = event => {
      event.stopPropagation();
      toggleCameraFavorite(button.dataset.favorite);
    };
  });
}

function readCameraFavorites(){
  try {
    const stored = JSON.parse(localStorage.getItem(CAMERA_FAVORITES_KEY) || '[]');
    return new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []);
  } catch (_) { return new Set(); }
}

function toggleCameraFavorite(id){
  const restoreFavoriteFocus = document.activeElement?.dataset?.favorite === id;
  if (favoriteCameraIds.has(id)) favoriteCameraIds.delete(id);
  else favoriteCameraIds.add(id);
  try { localStorage.setItem(CAMERA_FAVORITES_KEY, JSON.stringify([...favoriteCameraIds])); }
  catch (_) { addLog('瀏覽器無法儲存收藏，稍後仍可使用本次收藏', 'warn'); }
  renderCameraList();
  if (restoreFavoriteFocus){
    const replacement = [...$('cameraList').querySelectorAll('[data-favorite]')].find(button => button.dataset.favorite === id);
    (replacement || $('favoritesToggle')).focus();
  }
}

/** 僅在放大至區域層級後，建立可視地圖範圍內的 CCTV 標記。 */
function updateCameraMarkers(){
  if (!map) return;

  const bounds = map.getBounds();
  const zoom = map.getZoom() || 0;
  if (zoom < CAMERA_MARKER_MIN_ZOOM || !bounds){
    cameraMarkers.forEach(marker => marker.setMap(null));
    cameraMarkers.clear();
    return;
  }

  const center = map.getCenter();
  const centerLat = center.lat();
  const centerLng = center.lng();
  const cosLat = Math.cos(centerLat * Math.PI / 180);
  let visibleCameras = CONFIG.cctv.cameras.filter(camera => {
    const lat = Number(camera.lat);
    const lng = Number(camera.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) && bounds.contains({ lat, lng });
  });

  // 密集區域只載入離目前畫面中心最近的節點；再放大即可查看更細部標記。
  if (visibleCameras.length > MAX_VISIBLE_CAMERA_MARKERS){
    const distance = camera => {
      const dy = Number(camera.lat) - centerLat;
      const dx = (Number(camera.lng) - centerLng) * cosLat;
      return dx * dx + dy * dy;
    };
    visibleCameras = visibleCameras.sort((a, b) => distance(a) - distance(b)).slice(0, MAX_VISIBLE_CAMERA_MARKERS);
  }

  const visibleIds = new Set(visibleCameras.map(camera => camera.id));
  cameraMarkers.forEach((marker, id) => {
    if (!visibleIds.has(id)){
      marker.setMap(null);
      cameraMarkers.delete(id);
    }
  });

  visibleCameras.forEach(camera => {
    const position = { lat: Number(camera.lat), lng: Number(camera.lng) };
    const existing = cameraMarkers.get(camera.id);
    if (existing){
      existing.setPosition(position);
      existing.setTitle(camera.name);
      return;
    }

    const marker = new google.maps.Marker({
      map,
      position,
      icon: cameraSymbol(),
      title: camera.name,
      zIndex: 50,
      optimized: true
    });
    marker.addListener('click', () => selectCamera(camera.id));
    marker.camId = camera.id;
    cameraMarkers.set(camera.id, marker);
  });
}

/* ============================================================
   Windy.com Webcams v3 圖層（由 Pages Function 代理，金鑰只留在伺服器）
   ============================================================ */
function setWindyStatus(message, state = ''){
  const status = $('windyStatus');
  status.textContent = message;
  status.classList.toggle('live', state === 'live');
  status.classList.toggle('warn', state === 'warn');
}

function syncWindyToggle(){
  const button = $('windyToggle');
  button.textContent = windyVisible ? 'Windy 開啟' : 'Windy 關閉';
  button.setAttribute('aria-pressed', String(windyVisible));
  button.classList.toggle('active', windyVisible);
}

function getWindyViewport(){
  if (!map) return null;
  const bounds = map.getBounds();
  if (!bounds) return null;
  const northEast = bounds.getNorthEast();
  const southWest = bounds.getSouthWest();
  const viewport = {
    north: Math.min(northEast.lat(), WINDY_REGION.north),
    south: Math.max(southWest.lat(), WINDY_REGION.south),
    east: Math.min(northEast.lng(), WINDY_REGION.east),
    west: Math.max(southWest.lng(), WINDY_REGION.west)
  };
  return viewport.north > viewport.south && viewport.east > viewport.west ? viewport : null;
}

function getWindyClusterZoom(bounds){
  const latSpan = bounds.north - bounds.south;
  const lngSpan = bounds.east - bounds.west;
  for (let zoom = 4; zoom >= 0; zoom--){
    if (latSpan <= 22.5 / (2 ** (4 - zoom)) && lngSpan <= 45 / (2 ** (4 - zoom))) return zoom;
  }
  return 0;
}

function hideWindyMarkers(){
  windyMarkers.forEach(marker => marker.setMap(null));
}

function cancelWindyRequest(){
  if (!windyRequestController) return;
  windyRequestController.abort();
  windyRequestController = null;
  windyRequestId++;
  $('refreshWindy').removeAttribute('aria-busy');
}

function updateWindyMarkers(){
  if (!map || !windyVisible || map.getZoom() < WINDY_MARKER_MIN_ZOOM){
    hideWindyMarkers();
    return;
  }
  const bounds = map.getBounds();
  if (!bounds) return;
  const center = map.getCenter();
  const visible = windyCameraRecords.filter(camera => bounds.contains({lat:camera.lat,lng:camera.lng}));
  if (visible.length > MAX_VISIBLE_WINDY_MARKERS){
    visible.sort((a,b) => {
      const da = (a.lat-center.lat()) ** 2 + ((a.lng-center.lng()) * Math.cos(center.lat()*Math.PI/180)) ** 2;
      const db = (b.lat-center.lat()) ** 2 + ((b.lng-center.lng()) * Math.cos(center.lat()*Math.PI/180)) ** 2;
      return da-db;
    });
    visible.length = MAX_VISIBLE_WINDY_MARKERS;
  }
  const ids = new Set(visible.map(camera => camera.id));
  windyMarkers.forEach((marker,id) => {
    if (!ids.has(id)){ marker.setMap(null); windyMarkers.delete(id); }
  });
  visible.forEach(camera => {
    const clustered = camera.clusterSize > 1;
    const icon = {
      path: google.maps.SymbolPath.CIRCLE,
      scale: clustered ? 11 : 7,
      fillColor: clustered ? '#e3bb63' : '#ff9566',
      fillOpacity: .96,
      strokeColor: '#071117',
      strokeWeight: 2
    };
    const label = clustered ? {text:String(Math.min(camera.clusterSize,999)),color:'#061014',fontSize:'9px',fontWeight:'700'} : null;
    const existing = windyMarkers.get(camera.id);
    if (existing){
      existing.setMap(map);
      existing.setPosition({lat:camera.lat,lng:camera.lng});
      existing.setIcon(icon);
      existing.setLabel(label);
      existing.setTitle(clustered ? `${camera.clusterSize} 台 Windy.com 攝影機群集` : `Windy.com · ${camera.title}`);
      existing.windyCamera = camera;
      return;
    }
    const marker = new google.maps.Marker({
      map,
      position:{lat:camera.lat,lng:camera.lng},
      icon,
      label,
      title:clustered ? `${camera.clusterSize} 台 Windy.com 攝影機群集` : `Windy.com · ${camera.title}`,
      zIndex:clustered ? 75 : 60,
      optimized:true
    });
    marker.windyCamera = camera;
    marker.addListener('click', () => {
      const item = marker.windyCamera;
      if (item.clusterSize > 1 && map.getZoom() < CONFIG.map.maxZoom){
        map.panTo({lat:item.lat,lng:item.lng});
        map.setZoom(Math.min(CONFIG.map.maxZoom,Math.max(map.getZoom()+2,WINDY_MARKER_MIN_ZOOM+2)));
        return;
      }
      openWindyCamera(item);
    });
    windyMarkers.set(camera.id,marker);
  });
}

function scheduleWindyCameras(forceRefresh = false){
  clearTimeout(windyRefreshTimer);
  if (!map) return;
  syncWindyToggle();
  if (!windyVisible){
    cancelWindyRequest();
    hideWindyMarkers();
    setWindyStatus('Windy 攝影機圖層已關閉');
    return;
  }
  if (map.getZoom() < WINDY_MARKER_MIN_ZOOM){
    cancelWindyRequest();
    hideWindyMarkers();
    setWindyStatus(`放大至 ZOOM ${WINDY_MARKER_MIN_ZOOM} 以上載入 Windy 攝影機`, 'warn');
    return;
  }
  const bounds = getWindyViewport();
  if (!bounds){
    cancelWindyRequest();
    hideWindyMarkers();
    setWindyStatus('目前視野未涵蓋台灣 Windy 攝影機範圍');
    return;
  }
  const round = value => (Math.round(value*100)/100).toFixed(2);
  const params = new URLSearchParams({
    north:round(bounds.north), south:round(bounds.south),
    east:round(bounds.east), west:round(bounds.west),
    zoom:String(getWindyClusterZoom(bounds))
  });
  const queryKey = params.toString();
  if (!forceRefresh && queryKey === windyLastQueryKey && Date.now()-windyLastFetchAt < 180000){
    updateWindyMarkers();
    setWindyStatus(`${windyCameraRecords.length} 個 Windy 攝影機標記 · 快取`, 'live');
    return;
  }
  const requestDelay = Math.max(350,3000-(Date.now()-windyLastRequestAt));
  setWindyStatus(requestDelay > 350 ? 'Windy 查詢節流中…' : '正在查詢 Windy 攝影機…');
  windyRefreshTimer = setTimeout(() => fetchWindyCameras(params,queryKey),requestDelay);
}

async function fetchWindyCameras(params,queryKey){
  windyRequestController?.abort();
  const controller = new AbortController();
  windyRequestController = controller;
  const requestId = ++windyRequestId;
  const timeout = setTimeout(() => controller.abort(),15000);
  const refreshButton = $('refreshWindy');
  windyLastRequestAt = Date.now();
  refreshButton.setAttribute('aria-busy','true');
  try {
    const response = await fetch(`/api/windy-webcams?${params.toString()}`,{cache:'no-store',signal:controller.signal});
    if (!response.ok) throw new Error(`Windy proxy HTTP ${response.status}`);
    const payload = await response.json();
    if (requestId !== windyRequestId) return;
    if (!Array.isArray(payload.cameras)) throw new Error('Invalid Windy camera response');
    windyCameraRecords = payload.cameras.map(camera => {
      const lat = Number(camera?.lat), lng = Number(camera?.lng);
      if (!camera || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) return null;
      return {
        id:String(camera.id || camera.webcamId || '').slice(0,128),
        webcamId:String(camera.webcamId || '').slice(0,128),
        title:String(camera.title || 'Windy Webcam').slice(0,200),
        lat,lng,
        clusterSize:Math.max(1,Number(camera.clusterSize)||1),
        imageUrl:typeof camera.imageUrl === 'string' ? camera.imageUrl : '',
        playerUrl:typeof camera.playerUrl === 'string' ? camera.playerUrl : '',
        detailUrl:typeof camera.detailUrl === 'string' ? camera.detailUrl : '',
        lastUpdatedOn:typeof camera.lastUpdatedOn === 'string' ? camera.lastUpdatedOn : ''
      };
    }).filter(camera => camera && camera.id);
    windyLastQueryKey = queryKey;
    windyLastFetchAt = Date.now();
    updateWindyMarkers();
    setWindyStatus(windyCameraRecords.length
      ? `${windyCameraRecords.length} 個 Windy 攝影機標記`
      : '目前視野未找到 Windy 攝影機', windyCameraRecords.length ? 'live' : '');
  } catch (error){
    if (requestId !== windyRequestId || error.name === 'AbortError' && windyRequestController !== controller) return;
    setWindyStatus(windyCameraRecords.length
      ? `更新失敗，保留 ${windyCameraRecords.length} 個舊標記`
      : 'Windy 資料暫不可用；請稍後重試', 'warn');
    addLog('Windy 攝影機資料暫時無法更新', 'warn');
  } finally {
    clearTimeout(timeout);
    if (requestId === windyRequestId){
      windyRequestController = null;
      refreshButton.removeAttribute('aria-busy');
    }
  }
}

function toggleWindyLayer(){
  windyVisible = !windyVisible;
  syncWindyToggle();
  if (!windyVisible){
    cancelWindyRequest();
    hideWindyMarkers();
    setWindyStatus('Windy 攝影機圖層已關閉');
  } else {
    scheduleWindyCameras(true);
  }
  addLog(windyVisible ? 'Windy 攝影機圖層已開啟' : 'Windy 攝影機圖層已關閉');
}

const EARTHQUAKE_FEEDS = {
  '2.5': 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  '4.5': 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson',
  significant: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_day.geojson'
};
const MAX_VISIBLE_EARTHQUAKE_MARKERS = 400;

async function fetchEarthquakes(forceRefresh = false){
  earthquakeRequestController?.abort();
  const controller = new AbortController();
  earthquakeRequestController = controller;
  const requestId = ++earthquakeRequestId;
  const timeout = setTimeout(() => controller.abort(), 20000);
  $('quakeTag').textContent = '載入中';
  try {
    const response = await fetch(EARTHQUAKE_FEEDS[earthquakeMagnitudeFilter], {
      cache:forceRefresh ? 'no-store' : 'default', signal:controller.signal,
      headers:{ Accept:'application/geo+json, application/json' }
    });
    if (!response.ok) throw new Error(`USGS HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.features)) throw new Error('Invalid USGS GeoJSON');
    if (requestId !== earthquakeRequestId) return;
    earthquakes = payload.features.map(feature => {
      const coordinates = feature?.geometry?.coordinates;
      const properties = feature?.properties || {};
      const lng = Number(coordinates?.[0]), lat = Number(coordinates?.[1]);
      const mag = Number(properties.mag);
      if (!feature?.id || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180 || !Number.isFinite(mag)) return null;
      let detailUrl = 'https://earthquake.usgs.gov/';
      try {
        const candidate = new URL(String(properties.url || ''));
        if (candidate.protocol === 'https:' && candidate.hostname === 'earthquake.usgs.gov') detailUrl = candidate.href;
      } catch (_) {}
      return { id:String(feature.id).slice(0,120), lat, lng, depth:Number(coordinates[2]) || 0, mag,
        place:String(properties.place || '位置未提供').slice(0,240), time:Number(properties.time) || 0,
        sig:Number(properties.sig) || 0, url:detailUrl };
    }).filter(Boolean).sort((a,b) => b.time-a.time);
    earthquakeUpdatedAt = Date.now();
    $('quakeTag').textContent = 'USGS';
    $('quakeUpdated').textContent = new Date(earthquakeUpdatedAt).toLocaleTimeString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'});
    renderEarthquakeList();
    syncEarthquakeMarkers();
    addLog(`USGS 地震資料更新：${earthquakes.length} 筆`, 'ok');
  } catch (error) {
    if (requestId !== earthquakeRequestId || error.name === 'AbortError' && earthquakeRequestController !== controller) return;
    $('quakeTag').textContent = earthquakes.length ? '快取' : '離線';
    $('quakeCount').textContent = earthquakes.length ? `${earthquakes.length} 筆 · 上次資料` : '暫時無法取得';
    $('earthquakeList').innerHTML = earthquakes.length
      ? '<div class="empty-state">更新失敗，仍保留上次成功資料。</div>'
      : '<div class="empty-state">USGS 資料暫時無法載入。</div>';
    addLog('USGS 地震資料暫時無法更新', 'warn');
  } finally {
    clearTimeout(timeout);
    if (requestId === earthquakeRequestId) earthquakeRequestController = null;
  }
}

function renderEarthquakeList(){
  $('quakeCount').textContent = `${earthquakes.length} 筆`;
  if (!earthquakes.length){
    $('earthquakeList').innerHTML = '<div class="empty-state">目前沒有符合此篩選的事件。</div>';
    return;
  }
  $('earthquakeList').innerHTML = earthquakes.slice(0,8).map(event => `
    <button class="item quake-item" type="button" data-quake="${escapeHtml(event.id)}" aria-label="查看規模 ${event.mag.toFixed(1)} 地震：${escapeHtml(event.place)}">
      <span class="top-line"><span class="quake-mag">M ${event.mag.toFixed(1)}</span><span class="quake-place">${escapeHtml(event.place)}</span></span>
      <span class="sub"><span>${event.time ? new Date(event.time).toLocaleString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'}) : '時間未提供'}</span><span class="quake-meta">深度 ${event.depth.toFixed(0)} km</span></span>
    </button>
  `).join('');
  $('earthquakeList').querySelectorAll('[data-quake]').forEach(button => {
    button.onclick = () => selectEarthquake(button.dataset.quake);
  });
}

function earthquakeMarkerIcon(event){
  const color = event.mag >= 6 ? '#ff5468' : event.mag >= 4.5 ? '#ff9654' : '#e3bb63';
  return { path:google.maps.SymbolPath.CIRCLE, scale:Math.min(15,4+event.mag*1.45),
    fillColor:color, fillOpacity:.86, strokeColor:'#101820', strokeWeight:1.5 };
}

function syncEarthquakeMarkers(){
  if (!map) return;
  if (!earthquakesVisible){
    earthquakeMarkers.forEach(marker => marker.setMap(null));
    return;
  }
  const bounds = map.getBounds();
  if (!bounds) return;
  let visible = earthquakes.filter(event => bounds.contains({lat:event.lat,lng:event.lng}));
  if (visible.length > MAX_VISIBLE_EARTHQUAKE_MARKERS){
    visible = visible.slice().sort((a,b) => b.sig-a.sig || b.mag-a.mag).slice(0,MAX_VISIBLE_EARTHQUAKE_MARKERS);
  }
  const ids = new Set(visible.map(event => event.id));
  earthquakeMarkers.forEach((marker,id) => {
    if (!ids.has(id)){ marker.setMap(null); earthquakeMarkers.delete(id); }
  });
  visible.forEach(event => {
    let marker = earthquakeMarkers.get(event.id);
    if (!marker){
      marker = new google.maps.Marker({map,position:{lat:event.lat,lng:event.lng},icon:earthquakeMarkerIcon(event),
        title:`M ${event.mag.toFixed(1)} · ${event.place}`,zIndex:80,optimized:true});
      marker.addListener('click', () => showEarthquakeInfo(event));
      earthquakeMarkers.set(event.id,marker);
    } else {
      marker.setMap(map);
      marker.setPosition({lat:event.lat,lng:event.lng});
      marker.setIcon(earthquakeMarkerIcon(event));
    }
  });
}

function toggleEarthquakeLayer(){
  earthquakesVisible = !earthquakesVisible;
  $('earthquakeToggle').setAttribute('aria-pressed',String(earthquakesVisible));
  $('earthquakeToggle').classList.toggle('active',earthquakesVisible);
  $('earthquakeToggle').textContent = earthquakesVisible ? '隱藏地震' : '顯示地震';
  syncEarthquakeMarkers();
  addLog(earthquakesVisible ? '地震事件圖層已開啟' : '地震事件圖層已關閉');
}

async function shareMapView(){
  if (!map) return;
  const center = map.getCenter();
  const url = new URL(window.location.href);
  url.searchParams.set('lat',center.lat().toFixed(5));
  url.searchParams.set('lng',center.lng().toFixed(5));
  url.searchParams.set('z',String(map.getZoom()));
  url.searchParams.set('map',map.getMapTypeId() === 'hybrid' ? 'hybrid' : 'satellite');
  url.searchParams.set('quake',earthquakesVisible ? '1' : '0');
  url.searchParams.set('qmag',earthquakeMagnitudeFilter);
  const shareUrl = url.toString();
  try {
    if (navigator.share){
      await navigator.share({title:'索洛夫天眼｜地圖視角',text:'分享索洛夫天眼地圖視角',url:shareUrl});
      addLog('已開啟系統分享面板','ok');
      return;
    }
    if (navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(shareUrl);
      addLog('地圖視角連結已複製','ok');
      return;
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  window.prompt('複製以下地圖視角連結：',shareUrl);
}

function selectEarthquake(id){
  const event = earthquakes.find(item => item.id === id);
  if (!event || !map) return;
  earthquakesVisible = true;
  $('earthquakeToggle').setAttribute('aria-pressed','true');
  $('earthquakeToggle').classList.add('active');
  $('earthquakeToggle').textContent = '隱藏地震';
  if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
  map.panTo({lat:event.lat,lng:event.lng});
  map.setZoom(Math.max(map.getZoom(),10));
  showEarthquakeInfo(event);
}

function showEarthquakeInfo(event){
  if (!map || !infoWindow) return;
  satelliteInfoOpen = false;
  const localTime = event.time ? new Date(event.time).toLocaleString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'}) : '未知';
  infoWindow.setContent(`<div class="iw"><h4>地震事件 · USGS</h4>
    <div class="r"><span>規模</span><span>M ${event.mag.toFixed(1)}</span></div>
    <div class="r"><span>位置</span><span>${escapeHtml(event.place)}</span></div>
    <div class="r"><span>深度</span><span>${event.depth.toFixed(1)} km</span></div>
    <div class="r"><span>時間</span><span>${escapeHtml(localTime)}</span></div>
    <div class="r"><span>座標</span><span>${event.lat.toFixed(3)}, ${event.lng.toFixed(3)}</span></div>
    <div class="note"><a href="${escapeHtml(event.url)}" target="_blank" rel="noopener noreferrer">開啟 USGS 事件詳情</a> · 資料可能延遲</div></div>`);
  infoWindow.setPosition({lat:event.lat,lng:event.lng});
  infoWindow.open({map});
}

const WEATHER_LABELS = {
  0:'晴朗',1:'大致晴朗',2:'局部多雲',3:'陰天',45:'有霧',48:'霧凇',
  51:'毛毛雨',53:'毛毛雨',55:'強毛毛雨',56:'凍毛毛雨',57:'凍毛毛雨',
  61:'小雨',63:'中雨',65:'大雨',66:'凍雨',67:'強凍雨',71:'小雪',73:'中雪',75:'大雪',77:'雪粒',
  80:'陣雨',81:'中度陣雨',82:'強陣雨',85:'陣雪',86:'強陣雪',95:'雷雨',96:'雷雨伴冰雹',99:'強雷雨伴冰雹'
};

function scheduleCenterWeather(forceRefresh = false){
  if (!map) return;
  const center = map.getCenter();
  const point = {lat:center.lat(),lng:center.lng()};
  clearTimeout(weatherDebounceTimer);
  weatherDebounceTimer = setTimeout(() => fetchCenterWeather(point,forceRefresh), forceRefresh ? 0 : 850);
}

async function fetchCenterWeather(point, forceRefresh = false){
  const lat = Number(point?.lat), lng = Number(point?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) return;
  const nearPrevious = weatherLastCenter && Math.abs(weatherLastCenter.lat-lat)<.15 && Math.abs(weatherLastCenter.lng-lng)<.15;
  if (!forceRefresh && nearPrevious && Date.now()-weatherLastFetchAt<15*60*1000) return;

  weatherRequestController?.abort();
  const controller = new AbortController();
  weatherRequestController = controller;
  const requestId = ++weatherRequestId;
  const timeout = setTimeout(() => controller.abort(),15000);
  const refreshButton = $('refreshWeather');
  refreshButton.setAttribute('aria-busy','true');
  try {
    const params = new URLSearchParams({
      latitude:lat.toFixed(4), longitude:lng.toFixed(4),
      current:'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
      timezone:'Asia/Taipei', wind_speed_unit:'kmh'
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`,{cache:'no-store',signal:controller.signal});
    if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
    const payload = await response.json();
    const current = payload?.current;
    if (requestId !== weatherRequestId) return;
    if (!current) throw new Error('Invalid Open-Meteo response');
    const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
    const temp = number(current.temperature_2m), feels = number(current.apparent_temperature);
    if (temp === null) throw new Error('Invalid Open-Meteo response');
    const humidity = number(current.relative_humidity_2m), wind = number(current.wind_speed_10m);
    const direction = number(current.wind_direction_10m), code = number(current.weather_code);
    const headings = ['北','東北','東','東南','南','西南','西','西北'];
    $('weatherTemp').textContent = `${temp.toFixed(1)}°C${feels === null ? '' : ` · 體感 ${feels.toFixed(1)}°`}`;
    $('weatherStatus').textContent = `${WEATHER_LABELS[code] || '天候未知'}${humidity === null ? '' : ` · 濕度 ${humidity}%`}`;
    $('weatherWind').textContent = `${direction === null ? '—' : headings[Math.round(direction/45)%8]+'風'}${wind === null ? '' : ` · ${wind.toFixed(0)} km/h`}`;
    const resultLat = number(payload.latitude), resultLng = number(payload.longitude);
    $('weatherCoord').textContent = `${(resultLat ?? lat).toFixed(2)}, ${(resultLng ?? lng).toFixed(2)}`;
    weatherLastCenter = {lat,lng};
    weatherLastFetchAt = Date.now();
  } catch (error) {
    if (requestId !== weatherRequestId || error.name === 'AbortError' && weatherRequestController !== controller) return;
    if (!weatherLastCenter){
      $('weatherTemp').textContent = '暫不可用';
      $('weatherStatus').textContent = '請稍後重試';
      $('weatherWind').textContent = '—';
      $('weatherCoord').textContent = `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
    }
  } finally {
    clearTimeout(timeout);
    if (requestId === weatherRequestId){
      weatherRequestController = null;
      refreshButton.removeAttribute('aria-busy');
    }
  }
}

/** 選取監視器：移動地圖 + 開啟影像視窗 */
function selectCamera(id){
  const cam = CONFIG.cctv.cameras.find(c => c.id === id);
  if (!cam) return;
  selectedCameraId = id;
  document.querySelectorAll('#cameraList .item').forEach(el => {
    el.classList.toggle('active', el.dataset.cam === id);
  });
  if (map){
    map.panTo({ lat: cam.lat, lng: cam.lng });
    if (map.getZoom() < 11) map.setZoom(11);
  }
  if (window.matchMedia('(max-width: 900px)').matches) setPanelOpen(false);
  openCctv(cam);
}

/** 開啟監視器影像視窗（有 stream 就播放，沒有就顯示 NO SIGNAL） */
function openCctv(cam){
  $('cctvTitle').textContent = 'CCTV // ' + cam.name;
  $('cctvCamId').textContent = cam.id;
  $('cctvCoord').textContent = `${cam.lat.toFixed(4)}, ${cam.lng.toFixed(4)}`;
  $('cctvSource').textContent = CONFIG.cctv.provider === 'STATIC' ? '待串接' : CONFIG.cctv.provider;
  $('cctvResolution').textContent = '1920×1080';
  $('cctv').classList.remove('windy-feed');
  const rec = document.querySelector('#cctv .rec');
  if (rec) rec.innerHTML = '<i></i>REC';
  selectedWindyCameraId = null;
  $('cctv').classList.add('show');
  document.body.classList.add('camera-open');
  if (window.matchMedia('(max-width: 900px)').matches) $('cctvClose').focus();
  const isCurrentCamera = () => selectedCameraId === cam.id && $('cctv').classList.contains('show');

  const screen = document.querySelector('#cctv .screen');
  // 切換攝影機時停止前一個串流，避免背景繼續消耗流量。
  stopCctvStream();
  setCctvStatus('正在連線…', true);

  if (cam.stream){
    const isImage = cam.stream.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i) || /mjpg|mjpeg/i.test(cam.stream);
    const isHls = /\.m3u8(\?|$)/i.test(cam.stream);
    if (isImage){
      const img = document.createElement('img');
      img.src = cam.stream;
      img.alt = cam.name;
      img.onload = () => { if (!isCurrentCamera()) return; $('cctvNoSignal').style.display = 'none'; addLog(`監視器影像已載入：${cam.name}`, 'ok'); };
      img.onerror = () => { if (isCurrentCamera()) setCctvStatus('影像載入失敗或來源無法連線', false); };
      screen.prepend(img);
    } else {
      const video = document.createElement('video');
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.addEventListener('loadeddata', () => { if (!isCurrentCamera()) return; $('cctvNoSignal').style.display = 'none'; addLog(`監視器串流已載入：${cam.name}`, 'ok'); }, { once:true });
      video.addEventListener('error', () => { if (isCurrentCamera()) setCctvStatus('影片載入失敗，請檢查串流網址或格式', false); }, { once:true });
      if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')){
        setCctvStatus('此瀏覽器不支援原生 HLS 播放（.m3u8）', false);
        return;
      }
      video.src = cam.stream;
      screen.prepend(video);
      video.play().catch(() => { if (isCurrentCamera()) setCctvStatus('播放被瀏覽器阻擋，請點選播放或檢查串流', false); });
    }
  } else {
    setCctvStatus('串流尚未串接 · 等待 API', false);
    addLog(`監視器 ${cam.id} 尚未提供串流`, 'warn');
  }
}

function openWindyCamera(camera){
  if (!camera) return;
  selectedWindyCameraId = camera.id;
  selectedCameraId = null;
  $('cctvTitle').textContent = `WINDY // ${camera.title}`;
  $('cctvCamId').textContent = `WINDY-${camera.webcamId || camera.id}`;
  $('cctvCoord').textContent = `${camera.lat.toFixed(4)}, ${camera.lng.toFixed(4)}`;
  $('cctvSource').textContent = 'Windy.com';
  $('cctvResolution').textContent = '攝影機快照';
  $('cctv').classList.add('windy-feed','show');
  document.body.classList.add('camera-open');
  if (window.matchMedia('(max-width: 900px)').matches) $('cctvClose').focus();
  const updated = Date.parse(camera.lastUpdatedOn || '');
  $('cctvTime').textContent = Number.isFinite(updated)
    ? `IMG ${new Date(updated).toLocaleTimeString('zh-TW',{hour12:false,timeZone:'Asia/Taipei'})}`
    : 'SNAPSHOT';
  const screen = document.querySelector('#cctv .screen');
  stopCctvStream();
  const rec = document.querySelector('#cctv .rec');
  if (rec) rec.innerHTML = '<i></i>SNAPSHOT';
  setCctvStatus('正在載入 Windy 攝影機快照…',true);

  const safeUrl = (value, windyOnly = false) => {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') return '';
      if (windyOnly && url.hostname !== 'windy.com' && !url.hostname.endsWith('.windy.com')) return '';
      return url.href;
    } catch (_) { return ''; }
  };
  const detailUrl = safeUrl(camera.detailUrl,true);
  const imageUrl = safeUrl(camera.imageUrl);
  const playerUrl = safeUrl(camera.playerUrl,true);
  if (playerUrl){
    $('cctvResolution').textContent = 'Windy 播放器';
    $('cctvTime').textContent = 'WINDY PLAYER';
    if (rec) rec.innerHTML = '<i></i>WINDY PLAYER';
    setCctvStatus('正在載入 Windy 播放器…',true);
    const frame = document.createElement('iframe');
    frame.className = 'windy-player';
    frame.src = playerUrl;
    frame.title = `Windy.com 攝影機播放器：${camera.title}`;
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.addEventListener('load',() => {
      if (selectedWindyCameraId !== camera.id || !$('cctv').classList.contains('show')) return;
      $('cctvNoSignal').style.display = 'none';
    },{once:true});
    screen.prepend(frame);
    addLog(`開啟 Windy.com 播放器：${camera.title}`,'ok');
    return;
  }
  if (!detailUrl || !imageUrl){
    setCctvStatus('此攝影機暫無可連結快照；請稍後再試',false);
    return;
  }
  const link = document.createElement('a');
  link.className = 'windy-image-link';
  link.href = detailUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label',`開啟 Windy.com 攝影機詳情：${camera.title}`);
  const image = document.createElement('img');
  image.src = imageUrl;
  image.alt = `${camera.title} · Windy.com 攝影機快照`;
  image.onload = () => {
    if (selectedWindyCameraId !== camera.id || !$('cctv').classList.contains('show')) return;
    $('cctvNoSignal').style.display = 'none';
  };
  image.onerror = () => {
    if (selectedWindyCameraId === camera.id) setCctvStatus('Windy 快照載入失敗；點選畫面可開啟攝影機頁',false);
  };
  link.appendChild(image);
  screen.prepend(link);
  addLog(`開啟 Windy 攝影機快照：${camera.title}`,'ok');
}

function setCctvStatus(message, loading){
  const status = $('cctvNoSignal');
  status.querySelector('.big').textContent = loading ? 'CONNECTING' : 'NO SIGNAL';
  status.querySelector('.small').textContent = message;
  status.style.display = 'flex';
}

function stopCctvStream(){
  document.querySelectorAll('#cctv .screen video').forEach(video => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.remove();
  });
  document.querySelectorAll('#cctv .screen a.windy-image-link').forEach(link => link.remove());
  document.querySelectorAll('#cctv .screen iframe.windy-player').forEach(frame => frame.remove());
  document.querySelectorAll('#cctv .screen img').forEach(image => image.remove());
}

function closeCctv(){
  const restoreFocus = $('cctv').contains(document.activeElement);
  $('cctv').classList.remove('show');
  document.body.classList.remove('camera-open');
  stopCctvStream();
  selectedCameraId = null;
  selectedWindyCameraId = null;
  $('cctv').classList.remove('windy-feed');
  document.querySelectorAll('#cameraList .item').forEach(el => el.classList.remove('active'));
  if (restoreFocus){
    const target = window.matchMedia('(max-width: 900px)').matches ? $('panelToggle') : $('homeMap');
    target.focus({ preventScroll:true });
  }
}

$('cctvClose').onclick = () => {
  closeCctv();
};

/* ------------------------------------------------------------
   TDX CCTV 清單經 Cloudflare Pages Function 代理；憑證不進入瀏覽器。
   ------------------------------------------------------------ */
const CCTV_CACHE_KEY = 'solov-tdx-cameras-v1';

function saveCameraCache(cameras){
  try { localStorage.setItem(CCTV_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), cameras })); }
  catch (_) { /* 私密瀏覽或儲存空間不足時，僅停用本機備援 */ }
}

function readCameraCache(){
  try {
    const saved = JSON.parse(localStorage.getItem(CCTV_CACHE_KEY) || 'null');
    if (!saved || !Number.isFinite(Number(saved.savedAt)) || Date.now() - Number(saved.savedAt) > 7 * 86400000 || !Array.isArray(saved.cameras)) return null;
    const cameras = saved.cameras.map(c => {
      const lat = Number(c?.lat), lng = Number(c?.lng);
      if (!c || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      const stream = typeof c.stream === 'string' && /^https?:\/\//i.test(c.stream) ? c.stream.slice(0, 2048) : '';
      return { id: String(c.id || '').slice(0, 128), name: String(c.name || '').slice(0, 200), lat, lng,
        area: String(c.area || '').slice(0, 200), stream };
    }).filter(c => c && c.id && c.name);
    return cameras.length ? cameras : null;
  } catch (_) { return null; }
}

function normalizeCameraList(records){
  if (!Array.isArray(records)) return [];
  return records.slice(0, 20000).map((camera, index) => {
    if (!camera || typeof camera !== 'object') return null;
    const lat = Number(camera.lat), lng = Number(camera.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    const id = String(camera.id || `CAM-${index + 1}`).trim().slice(0, 128);
    const name = String(camera.name || id).trim().slice(0, 200);
    const area = String(camera.area || '').trim().slice(0, 200);
    let stream = '';
    try {
      const candidate = new URL(String(camera.stream || ''));
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') stream = candidate.href.slice(0, 2048);
    } catch (_) {}
    return id && name ? { id, name, lat, lng, area, stream } : null;
  }).filter(Boolean);
}

async function fetchLiveCameras(forceRefresh = false){
  try{
    let list = [];
    let freshness = 'fresh';
    if (CONFIG.cctv.provider === 'TDX'){
      const baseUrl = CONFIG.cctv.tdx.url;
      const url = forceRefresh ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}refresh=1` : baseUrl;
      const res = await fetch(url, { cache:forceRefresh ? 'no-store' : 'default', signal:AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error('TDX proxy HTTP ' + res.status);
      freshness = res.headers.get('X-Solov-CCTV') || 'fresh';
      list = await res.json();                // Function 回傳已正規化的攝影機清單
    } else if (CONFIG.cctv.provider === 'CUSTOM'){
      const res = await fetch(CONFIG.cctv.customApi, { cache:forceRefresh ? 'no-store' : 'default', signal:AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error('Custom CCTV API HTTP ' + res.status);
      list = await res.json();
    }
    list = normalizeCameraList(list);
    if (!list.length) throw new Error('Empty or invalid CCTV list');
    CONFIG.cctv.cameras = list;
    favoriteCameraIds = new Set([...favoriteCameraIds].filter(id => list.some(camera => camera.id === id)));
    try { localStorage.setItem(CAMERA_FAVORITES_KEY, JSON.stringify([...favoriteCameraIds])); } catch (_) {}
    if (CONFIG.cctv.provider === 'TDX' && freshness !== 'stale') saveCameraCache(list);
    renderCameras();
    addLog(freshness === 'stale'
      ? `TDX 暫無回應，顯示 Edge 快取：${list.length} 台`
      : `監視器清單更新：${list.length} 台`, freshness === 'stale' ? 'warn' : 'ok');
  } catch (err){
    console.error(err);
    const cached = CONFIG.cctv.provider === 'TDX' ? readCameraCache() : null;
    if (cached){
      CONFIG.cctv.cameras = cached;
      renderCameras();
      addLog(`TDX 暫時無回應，使用最近成功快取：${cached.length} 台`, 'warn');
    } else {
      addLog('監視器清單取得失敗，顯示示範節點', 'err');
    }
  }
}

/* ============================================================
   其他互動
   ============================================================ */

function locateUser(){
  if (!navigator.geolocation){
    addLog('此裝置不支援定位功能', 'warn');
    return;
  }
  const button = $('locateMe');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  navigator.geolocation.getCurrentPosition(position => {
    const location = { lat: position.coords.latitude, lng: position.coords.longitude };
    if (!userLocationMarker){
      userLocationMarker = new google.maps.Marker({
        map,
        position: location,
        title: '我的位置',
        zIndex: 500,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#37e5d6',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2
        }
      });
    } else {
      userLocationMarker.setPosition(location);
      userLocationMarker.setMap(map);
    }
    map.panTo(location);
    map.setZoom(Math.max(map.getZoom(), 12));
    setCursorCoord(location.lat, location.lng);
    addLog(`已定位：${formatLatLng(location.lat, location.lng)}`, 'ok');
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }, error => {
    const message = error.code === 1 ? '定位權限已拒絕' : error.code === 3 ? '定位逾時，請再試一次' : '無法取得目前位置';
    addLog(message, 'warn');
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
}

function setCoordinateSearchFeedback(message, isError = false){
  const feedback = $('coordinateFeedback');
  feedback.textContent = message;
  feedback.hidden = !message;
  feedback.classList.toggle('error',isError);
}

function searchCoordinates(event){
  event.preventDefault();
  const latInput = $('coordinateLat'), lngInput = $('coordinateLng');
  const rawLat = latInput.value.trim(), rawLng = lngInput.value.trim();
  const lat = rawLat === '' ? NaN : Number(rawLat);
  const lng = rawLng === '' ? NaN : Number(rawLng);
  const invalidLat = !Number.isFinite(lat) || Math.abs(lat)>90;
  const invalidLng = !Number.isFinite(lng) || Math.abs(lng)>180;
  latInput.setAttribute('aria-invalid',String(invalidLat));
  lngInput.setAttribute('aria-invalid',String(invalidLng));
  $('coordinateLatField').classList.toggle('invalid',invalidLat);
  $('coordinateLngField').classList.toggle('invalid',invalidLng);

  if (invalidLat || invalidLng){
    setCoordinateSearchFeedback('請輸入有效座標：緯度 −90 至 90，經度 −180 至 180。',true);
    (invalidLat ? latInput : lngInput).focus();
    return;
  }
  if (!map){
    setCoordinateSearchFeedback('地圖尚未載入，請稍後再試。',true);
    return;
  }

  const position = {lat,lng};
  if (!coordinateTargetMarker){
    coordinateTargetMarker = new google.maps.Marker({
      map, position, title:`座標定位：${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      zIndex:450,
      icon:{path:google.maps.SymbolPath.CIRCLE,scale:7,fillColor:'#e3bb63',fillOpacity:1,strokeColor:'#37e5d6',strokeWeight:2}
    });
  } else {
    coordinateTargetMarker.setPosition(position);
    coordinateTargetMarker.setTitle(`座標定位：${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    coordinateTargetMarker.setMap(map);
  }
  map.panTo(position);
  map.setZoom(Math.max(map.getZoom(),12));
  setCoordinateSearchFeedback(`已定位：${formatLatLng(lat,lng)}`);
  addLog(`座標定位：${formatLatLng(lat,lng)}`,'ok');
}

async function toggleMapFullscreen(){
  const mapwrap = $('mapwrap');
  if (document.fullscreenElement === mapwrap){
    await document.exitFullscreen();
  } else if (fallbackFullscreen){
    fallbackFullscreen = false;
  } else if (mapwrap.requestFullscreen){
    try { await mapwrap.requestFullscreen(); }
    catch (_) { fallbackFullscreen = true; }
  } else {
    fallbackFullscreen = true;
  }
  syncFullscreenButton();
  google.maps.event.trigger(map, 'resize');
}

function syncFullscreenButton(){
  const active = document.fullscreenElement === $('mapwrap') || fallbackFullscreen;
  document.body.classList.toggle('map-fullscreen', active);
  $('toggleFullscreen').setAttribute('aria-pressed', String(active));
  $('toggleFullscreen').setAttribute('aria-label', active ? '離開全螢幕地圖' : '切換全螢幕地圖');
  $('toggleFullscreen').title = active ? '離開全螢幕' : '切換全螢幕地圖';
  $('toggleFullscreen').textContent = active ? '×' : '⛶';
  if (map) google.maps.event.trigger(map, 'resize');
}

function setPanelOpen(open){
  $('sidepanel').classList.toggle('open', open);
  const content = $('sheetContent');
  const mobile = window.matchMedia('(max-width: 900px)').matches;
  const moveFocusToHandle = mobile && !open && content.contains(document.activeElement);
  content.inert = mobile && !open;
  $('panelToggle').setAttribute('aria-expanded', String(open));
  $('sheetHandle').setAttribute('aria-expanded', String(open));
  $('sheetHandle').setAttribute('aria-label', open ? '收合資訊面板' : '展開資訊面板');
  $('panelToggle').textContent = open ? '收合面板' : '開啟面板';
  if (moveFocusToHandle) $('sheetHandle').focus({ preventScroll:true });
}

function togglePanel(){
  setPanelOpen(!$('sidepanel').classList.contains('open'));
}

$('panelToggle').onclick = togglePanel;
$('sheetHandle').onclick = togglePanel;
setPanelOpen(false);
$('coordinateSearch').addEventListener('submit',searchCoordinates);
$('coordinateLat').addEventListener('input',() => {
  $('coordinateLat').setAttribute('aria-invalid','false');
  $('coordinateLatField').classList.remove('invalid');
  setCoordinateSearchFeedback('');
});
$('coordinateLat').addEventListener('keydown',event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  $('coordinateLng').focus();
});
$('coordinateLng').addEventListener('input',() => {
  $('coordinateLng').setAttribute('aria-invalid','false');
  $('coordinateLngField').classList.remove('invalid');
  setCoordinateSearchFeedback('');
});
$('coordinateLng').addEventListener('keydown',event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  $('coordinateSearch').requestSubmit();
});
window.addEventListener('resize', () => {
  const open = $('sidepanel').classList.contains('open');
  setPanelOpen(open);
});
$('cameraSearch').addEventListener('input', event => {
  cameraSearchQuery = event.target.value;
  cameraListLimit = CAMERA_LIST_PAGE_SIZE;
  renderCameraList();
});
$('favoritesToggle').onclick = () => {
  showFavoriteCamerasOnly = !showFavoriteCamerasOnly;
  $('favoritesToggle').setAttribute('aria-pressed', String(showFavoriteCamerasOnly));
  $('favoritesToggle').classList.toggle('active', showFavoriteCamerasOnly);
  $('favoritesToggle').innerHTML = `${showFavoriteCamerasOnly ? '★' : '☆'} <span>${showFavoriteCamerasOnly ? '只看收藏' : '收藏'}</span>`;
  renderCameraList();
};
$('cameraLoadMore').onclick = () => {
  cameraListLimit += CAMERA_LIST_PAGE_SIZE;
  renderCameraList();
};
$('refreshQuakes').onclick = () => fetchEarthquakes(true);
$('quakeMagnitude').addEventListener('change', event => {
  earthquakeMagnitudeFilter = ['2.5','4.5','significant'].includes(event.target.value) ? event.target.value : '2.5';
  fetchEarthquakes(true);
});
$('refreshWeather').onclick = () => map
  ? scheduleCenterWeather(true)
  : fetchCenterWeather(sharedView.center || CONFIG.map.center,true);
$('refreshCameras').onclick = async () => {
  if (cameraRefreshInProgress) return;
  cameraRefreshInProgress = true;
  const button = $('refreshCameras');
  button.disabled = true;
  button.textContent = '…';
  button.setAttribute('aria-busy', 'true');
  try {
    if (CONFIG.cctv.provider === 'STATIC'){
      renderCameras();
      addLog('監視器示範清單已刷新', 'ok');
    } else {
      await fetchLiveCameras(true);
    }
  } finally {
    button.disabled = false;
    button.textContent = '↻';
    button.removeAttribute('aria-busy');
    cameraRefreshInProgress = false;
  }
};
$('windyToggle').onclick = toggleWindyLayer;
$('refreshWindy').onclick = () => scheduleWindyCameras(true);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if ($('cctv').classList.contains('show')) closeCctv();
  if ($('sidepanel').classList.contains('open')) setPanelOpen(false);
});

/* 未載入地圖時，仍可用滑鼠位置模擬座標顯示 */
$('mapwrap').addEventListener('mousemove', (e) => {
  if (map) return;                       // 有地圖時交由 Google Maps 事件處理
  const r = e.currentTarget.getBoundingClientRect();
  const fx = (e.clientX - r.left) / r.width;
  const fy = (e.clientY - r.top) / r.height;
  const lat = 25.4 - fy * 3.6;           // 約 21.8 ~ 25.4°N
  const lng = 119.3 + fx * 2.9;          // 約 119.3 ~ 122.2°E
  setCursorCoord(lat, lng);
});

/* ============================================================
   啟動流程
   ============================================================ */
(function boot(){
  addLog('SOLOV 天眼系統啟動中…');
  addLog('載入衛星圖層模組', 'ok');

  // 監視器清單先渲染（地圖未就緒時只顯示面板）
  $('camCount').textContent = CONFIG.cctv.cameras.length;
  renderCameras();

  // 地震資料不依賴 Google Maps，可在地圖載入前先取得。
  fetchEarthquakes();
  // 即使地圖金鑰缺失或地圖載入較慢，也先以台灣預設／分享中心載入天氣。
  fetchCenterWeather(sharedView.center || CONFIG.map.center);

  // 啟動空中目標追蹤（地圖未就緒時仍會更新面板清單）
  startAircraftTracking();

  // 若使用非 STATIC 的 CCTV 來源，先抓取清單
  if (CONFIG.cctv.provider !== 'STATIC') fetchLiveCameras();

  // 延遲載入 Google Maps，讓 UI 先呈現
  setTimeout(loadGoogleMaps, 300);
})();
