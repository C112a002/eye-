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
    body: form
  });
  if (!response.ok) throw new Error(`token_http_${response.status}`);
  const payload = await response.json();
  if (!payload.access_token) throw new Error("token_missing");
  const lifetime = Math.max(60, Number(payload.expires_in) || 3600);
  tokenCache = { value: payload.access_token, expiresAt: Date.now() + lifetime * 1000 };
  return tokenCache.value;
}

export async function onRequestGet({ env }) {
  if (!env.TDX_CLIENT_ID || !env.TDX_CLIENT_SECRET) {
    return json({ error: "TDX credentials are not configured" }, 503);
  }

  if (cameraCache.value && cameraCache.expiresAt > Date.now()) {
    return json(cameraCache.value);
  }

  try {
    const token = await getToken(env);
    const response = await fetch(CCTV_URL, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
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
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        const id = camera.CCTVID || camera.CCTVCameraID || camera.CameraID || `TDX-${index + 1}`;
        const name = camera.LocationDescription || camera.RoadName || String(id);
        return {
          id: `TDX-${id}`,
          name: String(name),
          lat,
          lng,
          area: String(camera.RoadName || camera.LocationDescription || "台灣高速公路"),
          stream: String(camera.VideoStreamURL || camera.VideoImageURL || "")
        };
      })
      .filter(Boolean);

    cameraCache = { value: cameras, expiresAt: Date.now() + 60_000 };
    return json(cameras, 200, {
      "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=30"
    });
  } catch (error) {
    // Keep upstream response details and credentials out of public responses/logs.
    return json({ error: "TDX CCTV service unavailable" }, 502);
  }
}
