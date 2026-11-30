// TDX CCTV proxy for Cloudflare Pages Functions.
// TDX_CLIENT_ID and TDX_CLIENT_SECRET are Cloudflare Pages secrets only;
// neither credential nor the OAuth access token is sent to the browser.
const TOKEN_URL = "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token";
const CCTV_URL = "https://tdx.transportdata.tw/api/basic/v2/Road/Traffic/CCTV/Freeway?$top=1000&$format=JSON";

let tokenCache = { value: "", expiresAt: 0 };
let cameraCache = { value: null, expiresAt: 0 };

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

async function getToken(env) {
  if (tokenCache.value && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.value;
  const form = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.TDX_CLIENT_ID,
    client_secret: env.TDX_CLIENT_SECRET
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error(`token_http_${response.status}`);
  const payload = await response.json();
  if (!payload.access_token) throw new Error("token_missing");
  const lifetime = Math.max(60, Number(payload.expires_in) || 3600);
  tokenCache = { value: payload.access_token, expiresAt: Date.now() + lifetime * 1000 };
  return tokenCache.value;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";
  const freshKey = new Request(new URL("/api/cctv", request.url), { method: "GET" });
  const staleKey = new Request(new URL("/api/cctv?__solov_stale=1", request.url), { method: "GET" });
  let edgeCache = null;
  let staleCameras = null;
  try {
    edgeCache = caches.default;
    if (!forceRefresh) {
      const fresh = await edgeCache.match(freshKey);
      if (fresh) return fresh;
    }
    const stale = await edgeCache.match(staleKey);
    if (stale) {
      const payload = await stale.json();
      if (Array.isArray(payload) && payload.length) staleCameras = payload;
    }
  } catch (_) { /* Continue to TDX if the edge cache is unavailable. */ }

  if (!env.TDX_CLIENT_ID || !env.TDX_CLIENT_SECRET) {
    return staleCameras
      ? json(staleCameras, 200, { "Cache-Control": "no-store", "X-Solov-CCTV": "stale" })
      : json({ error: "TDX credentials are not configured" }, 503);
  }

  if (!forceRefresh && cameraCache.value && cameraCache.expiresAt > Date.now()) {
    return json(cameraCache.value, 200, {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300",
      "X-Solov-CCTV": "fresh"
    });
  }

  try {
    const token = await getToken(env);
    const response = await fetch(CCTV_URL, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok) throw new Error(`cctv_http_${response.status}`);
    const payload = await response.json();
    const records = Array.isArray(payload)
      ? payload
      : (payload.Items || payload.CCTVs || payload.Data || []);
    const cameras = records
      .map((camera, index) => {
        const lat = Number(camera.PositionLat);
        const lng = Number(camera.PositionLon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
        const id = String(camera.CCTVID || camera.CCTVCameraID || camera.CameraID || `TDX-${index + 1}`).slice(0, 128);
        const name = String(camera.LocationDescription || camera.RoadName || id).slice(0, 200);
        let stream = "";
        try {
          const candidate = new URL(String(camera.VideoStreamURL || camera.VideoImageURL || "").slice(0, 2048));
          if (candidate.protocol === "https:" || candidate.protocol === "http:") stream = candidate.href;
        } catch (_) { /* Ignore malformed or non-HTTP media URLs. */ }
        return {
          id: `TDX-${id}`,
          name,
          lat,
          lng,
          area: String(camera.RoadName || camera.LocationDescription || "台灣高速公路").slice(0, 200),
          stream
        };
      })
      .filter(Boolean);

    cameraCache = { value: cameras, expiresAt: Date.now() + 60_000 };
    const freshResponse = json(cameras, 200, {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=300, stale-if-error=86400",
      "X-Solov-CCTV": "fresh"
    });
    if (edgeCache) {
      try {
        const writes = Promise.all([
          edgeCache.put(freshKey, freshResponse.clone()),
          edgeCache.put(staleKey, json(cameras, 200, {
            "Cache-Control": "public, max-age=604800",
            "X-Solov-CCTV": "stale"
          }))
        ]);
        if (waitUntil) waitUntil(writes.catch(() => {}));
        else writes.catch(() => {});
      } catch (_) { /* Cache writes are best effort; never fail the live response. */ }
    }
    return freshResponse;
  } catch (error) {
    // Keep upstream response details and credentials out of public responses/logs.
    return staleCameras
      ? json(staleCameras, 200, { "Cache-Control": "no-store", "X-Solov-CCTV": "stale" })
      : json({ error: "TDX CCTV service unavailable" }, 502);
  }
}
