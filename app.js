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
    minZoom: 6,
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
const CAMERA_MARKER_MIN_ZOOM = 10;
const MAX_VISIBLE_CAMERA_MARKERS = 250;
let selectedAircraftId = null;
let tickCount = 0;

const $ = (id) => document.getElementById(id);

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
  line.innerHTML = `<span class="log-time">[${t}]</span> <span class="${type}">${msg}</span>`;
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
  $('cctvTime').textContent = now.toLocaleTimeString('zh-TW', { hour12:false, timeZone:'Asia/Taipei' });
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
    center: CONFIG.map.center,          // 台灣中心 23.6978, 120.9605
    zoom: CONFIG.map.zoom,              // 預設縮放 8（完整涵蓋全台）
    mapTypeId: CONFIG.map.mapTypeId,    // 預設衛星圖 satellite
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
  });
  map.addListener('zoom_changed', syncView);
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

  setConnection('ONLINE', 'green');
  addLog('衛星圖層初始化完成', 'ok');
  addLog('台灣全域掃描啟動', 'ok');

  /* 繪製監視器節點 */
  renderCameras();
  /* 若機隊資料已存在，補上地圖標記 */
  if (aircraft.length) drawAircraft();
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

  // 左側清單
  const box = $('cameraList');
  box.innerHTML = cams.map(c => `
    <div class="item" data-cam="${escapeHtml(c.id)}">
      <div class="top-line">
        <span class="code">${escapeHtml(c.name)}</span>
        <span class="type">${escapeHtml(c.id)}</span>
      </div>
      <div class="sub">
        <span class="hi">${escapeHtml(c.area)}</span>
        <span>${c.stream ? 'LIVE' : 'NO SIGNAL'}</span>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('[data-cam]').forEach(el => {
    el.onclick = () => selectCamera(el.dataset.cam);
  });

  // 地圖未就緒時使用模擬節點；地圖就緒後依縮放和視窗範圍載入標記。
  if (!map){ updateSimCameras(); return; }   // 地圖未就緒時改畫在模擬圖層
  updateCameraMarkers();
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

/** 選取監視器：移動地圖 + 開啟影像視窗 */
function selectCamera(id){
  const cam = CONFIG.cctv.cameras.find(c => c.id === id);
  if (!cam) return;

  document.querySelectorAll('#cameraList .item').forEach(el => {
    el.classList.toggle('active', el.dataset.cam === id);
  });

  if (map){
    map.panTo({ lat: cam.lat, lng: cam.lng });
    if (map.getZoom() < 11) map.setZoom(11);
  }

  openCctv(cam);
}

/** 開啟監視器影像視窗（有 stream 就播放，沒有就顯示 NO SIGNAL） */
function openCctv(cam){
  $('cctvTitle').textContent = 'CCTV // ' + cam.name;
  $('cctvCamId').textContent = cam.id;
  $('cctvCoord').textContent = `${cam.lat.toFixed(4)}, ${cam.lng.toFixed(4)}`;
  $('cctvSource').textContent = CONFIG.cctv.provider === 'STATIC' ? '待串接' : CONFIG.cctv.provider;
  $('cctv').classList.add('show');

  const screen = document.querySelector('#cctv .screen');
  // 清除舊的影像元素
  screen.querySelectorAll('video, img').forEach(el => el.remove());
  $('cctvNoSignal').style.display = 'flex';

  if (cam.stream){
    $('cctvNoSignal').style.display = 'none';
    // 依串流類型建立對應元素：.m3u8 → HLS，圖片 → img
    if (cam.stream.match(/\.(jpg|jpeg|png)(\?|$)/i) || /mjpg|mjpeg/i.test(cam.stream)){
      const img = document.createElement('img');
      img.src = cam.stream;
      img.alt = cam.name;
      screen.prepend(img);
    } else {
      const video = document.createElement('video');
      video.src = cam.stream;
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      screen.prepend(video);
    }
    addLog(`監視器連線：${cam.name}`, 'ok');
  } else {
    addLog(`監視器 ${cam.id} 尚未提供串流`, 'warn');
  }
}

$('cctvClose').onclick = () => {
  $('cctv').classList.remove('show');
  document.querySelectorAll('#cameraList .item').forEach(el => el.classList.remove('active'));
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

async function fetchLiveCameras(){
  try{
    let list = [];
    let freshness = 'fresh';
    if (CONFIG.cctv.provider === 'TDX'){
      const res = await fetch(CONFIG.cctv.tdx.url, { cache:'default', signal:AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error('TDX proxy HTTP ' + res.status);
      freshness = res.headers.get('X-Solov-CCTV') || 'fresh';
      list = await res.json();                // Function 回傳已正規化的攝影機清單
    } else if (CONFIG.cctv.provider === 'CUSTOM'){
      const res = await fetch(CONFIG.cctv.customApi);
      if (!res.ok) throw new Error('Custom CCTV API HTTP ' + res.status);
      list = await res.json();
    }
    if (!Array.isArray(list) || !list.length) throw new Error('Empty CCTV list');
    CONFIG.cctv.cameras = list;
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

/* 手機面板開關 */
$('panelToggle').onclick = () => {
  const open = $('sidepanel').classList.toggle('open');
  $('panelToggle').textContent = open ? '收合' : '面板';
};

/* ============================================================
   啟動流程
   ============================================================ */
(function boot(){
  addLog('SOLOV 天眼系統啟動中…');
  addLog('載入衛星圖層模組', 'ok');

  // 監視器清單先渲染（地圖未就緒時只顯示面板）
  $('camCount').textContent = CONFIG.cctv.cameras.length;
  renderCameras();

  // 啟動空中目標追蹤（地圖未就緒時仍會更新面板清單）
  startAircraftTracking();

  // 若使用非 STATIC 的 CCTV 來源，先抓取清單
  if (CONFIG.cctv.provider !== 'STATIC') fetchLiveCameras();

  // 延遲載入 Google Maps，讓 UI 先呈現
  setTimeout(loadGoogleMaps, 300);
})();
