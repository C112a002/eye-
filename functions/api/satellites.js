// Cache the CelesTrak VISUAL GP OMM feed at the Cloudflare edge so visitors
// share one provider request per data-refresh window rather than polling directly.
const SOURCE_URL = "https://celestrak.org/NORAD/elements/gp.php?GROUP=VISUAL&FORMAT=JSON";
const CACHE_TTL_SECONDS = 2 * 60 * 60;
const FAILURE_TTL_SECONDS = 15 * 60;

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
  } catch (_) { /* Negative caching is best effort; never trigger another retry here. */ }
}

export async function onRequestGet({ request, waitUntil }) {
  const cacheKey = new Request(new URL("/api/satellites?dataset=visual-gp-v1", request.url), { method: "GET" });
  const negativeKey = new Request(new URL("/api/satellites?dataset=visual-gp-error-v1", request.url), { method: "GET" });
  let edgeCache = null;
  try {
    edgeCache = caches.default;
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
    const failure = await edgeCache.match(negativeKey);
    if (failure) {
      const marker = await failure.json();
      const status = Number.isInteger(marker.status) && marker.status >= 400 && marker.status <= 599
        ? marker.status : 502;
      return json({ error: "Satellite service is in a temporary cooldown." }, status);
    }
  } catch (_) { /* Continue with one upstream attempt if edge caching is unavailable. */ }

  try {
    const upstream = await fetch(SOURCE_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000)
    });
    // Do not retry non-200 responses; suppress new upstream requests for 15 minutes.
    if (upstream.status !== 200) {
      const status = upstream.status >= 400 && upstream.status <= 599 ? upstream.status : 502;
      cacheFailure(edgeCache, negativeKey, status, waitUntil);
      return json({ error: "Satellite data provider returned a non-200 response." }, status);
    }

    const records = await upstream.json();
    if (!Array.isArray(records) || records.length === 0) {
      cacheFailure(edgeCache, negativeKey, 502, waitUntil);
      return json({ error: "Satellite data provider returned an invalid feed." }, 502);
    }
    const response = json(records, 200, {
      "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
      "X-Solov-Satellite": "visual-gp"
    });
    if (edgeCache) {
      const write = edgeCache.put(cacheKey, response.clone());
      if (waitUntil) waitUntil(write.catch(() => {}));
      else write.catch(() => {});
    }
    return response;
  } catch (_) {
    // Network and parse failures also enter a short cooldown; they are not retried.
    cacheFailure(edgeCache, negativeKey, 502, waitUntil);
    return json({ error: "Satellite data service is unavailable." }, 502);
  }
}
