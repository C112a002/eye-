// Windy Webcams API v3 proxy for Cloudflare Pages Functions.
// WINDY_API_KEY is a Pages secret and is never sent to the browser or included in responses.
const SOURCE_URL = "https://api.windy.com/webcams/api/v3/map/clusters";
const REGION = { north: 26.5, south: 21.5, east: 123.5, west: 117.5 };
const CACHE_TTL_SECONDS = 240;
const CACHE_VERSION = 3;
const FAILURE_TTL_SECONDS = 60;
const MAX_CAMERAS = 500;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store, max-age=0",
      ...headers
    }
  });
}

function finiteParam(params, name, min, max) {
  const raw = params.get(name);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function httpsUrl(value, windyOnly = false) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:") return "";
    if (windyOnly && url.hostname !== "windy.com" && !url.hostname.endsWith(".windy.com")) return "";
    return url.href.slice(0, 2048);
  } catch (_) { return ""; }
}

function bestCurrentImage(camera) {
  const current = camera?.images?.current;
  if (!current || typeof current !== "object") return { url: "" };
  const sizes = camera?.images?.sizes || {};
  const candidates = Object.entries(current).map(([name, value]) => {
    const width = Number(sizes?.[name]?.width) || 0;
    const height = Number(sizes?.[name]?.height) || 0;
    return { name, url: httpsUrl(value), area: width > 0 && height > 0 ? width * height : 0 };
  }).filter(image => image.url);
  const largest = candidates.filter(image => image.area > 0).sort((a, b) => b.area - a.area)[0];
  return largest || candidates.find(image => image.name === "icon") || candidates[0] || { url: "" };
}

function webcamPlayerUrl(camera) {
  for (const candidate of [camera?.player?.live, camera?.player?.day]) {
    const value = typeof candidate === "string"
      ? candidate
      : candidate?.available !== false ? candidate?.embed : "";
    const url = httpsUrl(value, true);
    if (url) return url;
  }
  return "";
}

function normalizeWebcams(records) {
  if (!Array.isArray(records)) return null;
  return records.slice(0, MAX_CAMERAS).map((camera, index) => {
    const lat = Number(camera?.location?.latitude);
    const lng = Number(camera?.location?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    const title = String(camera.title || `Windy Webcam ${index + 1}`).trim().slice(0, 200);
    const webcamId = String(camera.webcamId ?? `cluster-${index + 1}`).slice(0, 128);
    const clusterSize = Math.max(1, Math.min(100000, Number(camera.clusterSize) || 1));
    const currentImage = bestCurrentImage(camera);
    return {
      id: `WINDY-${webcamId}`,
      webcamId,
      title,
      lat,
      lng,
      clusterSize,
      lastUpdatedOn: String(camera.lastUpdatedOn || "").slice(0, 40),
      imageUrl: currentImage.url,
      playerUrl: webcamPlayerUrl(camera),
      detailUrl: httpsUrl(camera.urls?.detail, true)
    };
  }).filter(Boolean);
}

function cacheFailure(edgeCache, negativeKey, status, waitUntil) {
  if (!edgeCache) return;
  try {
    const marker = new Response(JSON.stringify({ status }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${FAILURE_TTL_SECONDS}, s-maxage=${FAILURE_TTL_SECONDS}`
      }
    });
    const write = edgeCache.put(negativeKey, marker);
    if (waitUntil) waitUntil(write.catch(() => {}));
    else write.catch(() => {});
  } catch (_) { /* Negative caching is best effort. */ }
}

export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.WINDY_API_KEY) return json({ error: "Windy API is not configured." }, 503);

  const params = new URL(request.url).searchParams;
  const northInput = finiteParam(params, "north", -90, 90);
  const southInput = finiteParam(params, "south", -90, 90);
  const eastInput = finiteParam(params, "east", -180, 180);
  const westInput = finiteParam(params, "west", -180, 180);
  const zoomRaw = params.get("zoom");
  const zoom = zoomRaw !== null && /^\d+$/.test(zoomRaw) ? Number(zoomRaw) : NaN;
  if ([northInput, southInput, eastInput, westInput].some(value => value === null) ||
      !Number.isInteger(zoom) || zoom < 0 || zoom > 4 ||
      northInput <= southInput || eastInput <= westInput) {
    return json({ error: "Invalid map bounds or zoom." }, 400);
  }

  // Keep requests within Taiwan and its nearby islands to reduce unnecessary API traffic.
  const north = Math.min(northInput, REGION.north);
  const south = Math.max(southInput, REGION.south);
  const east = Math.min(eastInput, REGION.east);
  const west = Math.max(westInput, REGION.west);
  if (north <= south || east <= west) {
    return json({ source: "Windy Webcams API v3", cameras: [] }, 200);
  }

  // Windy's map endpoint limits the geographic span for each cluster zoom level.
  const maxLatSpan = 22.5 / (2 ** (4 - zoom));
  const maxLngSpan = 45 / (2 ** (4 - zoom));
  if (north - south > maxLatSpan + 0.01 || east - west > maxLngSpan + 0.01) {
    return json({ error: "Map bounds exceed the selected Windy zoom range." }, 400);
  }

  const rounded = value => (Math.round(value * 100) / 100).toFixed(2);
  const q = new URLSearchParams({
    northLat: rounded(north),
    eastLon: rounded(east),
    southLat: rounded(south),
    westLon: rounded(west),
    zoom: String(zoom),
    include: "images,location,player,urls",
    lang: "zh"
  });
  const cacheQuery = `v=${CACHE_VERSION}&${q.toString()}`;
  const cacheKey = new Request(new URL(`/api/windy-webcams?${cacheQuery}`, request.url), { method: "GET" });
  const negativeKey = new Request(new URL(`/api/windy-webcams?${cacheQuery}&__solov_error=1`, request.url), { method: "GET" });
  let edgeCache = null;
  try {
    edgeCache = caches.default;
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
    const failure = await edgeCache.match(negativeKey);
    if (failure) {
      const marker = await failure.json();
      const status = Number.isInteger(marker.status) && marker.status >= 400 && marker.status <= 599 ? marker.status : 502;
      return json({ error: "Windy webcam service is in a temporary cooldown." }, status);
    }
  } catch (_) { /* Continue with one upstream attempt if edge caching is unavailable. */ }

  try {
    const upstreamUrl = new URL(SOURCE_URL);
    upstreamUrl.search = q.toString();
    const upstream = await fetch(upstreamUrl, {
      headers: { "X-WINDY-API-KEY": env.WINDY_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    });
    if (upstream.status !== 200) {
      const status = upstream.status >= 400 && upstream.status <= 599 ? upstream.status : 502;
      cacheFailure(edgeCache, negativeKey, status === 401 || status === 403 ? 502 : status, waitUntil);
      return json({ error: "Windy webcam provider returned a non-200 response." }, status === 401 || status === 403 ? 502 : status);
    }

    const records = await upstream.json();
    const cameras = normalizeWebcams(records);
    if (!cameras) {
      cacheFailure(edgeCache, negativeKey, 502, waitUntil);
      return json({ error: "Windy webcam provider returned an invalid response." }, 502);
    }

    const response = json({ source: "Windy Webcams API v3", cameras }, 200, {
      "Cache-Control": `public, max-age=120, s-maxage=${CACHE_TTL_SECONDS}, stale-while-revalidate=120`,
      "X-Solov-Windcams": "fresh"
    });
    if (edgeCache) {
      const write = edgeCache.put(cacheKey, response.clone());
      if (waitUntil) waitUntil(write.catch(() => {}));
      else write.catch(() => {});
    }
    return response;
  } catch (_) {
    cacheFailure(edgeCache, negativeKey, 502, waitUntil);
    return json({ error: "Windy webcam service is temporarily unavailable." }, 502);
  }
}
