// Pages Function runtime endpoint for browser-required public configuration.
// Keep the Google Maps key in Pages environment variables, not in Git source.
// Note: Maps JavaScript API keys are necessarily visible to browsers; restrict
// the key by HTTP referrer and API in Google Cloud Console.
export async function onRequestGet({ env }) {
  const candidate = env.GOOGLE_MAPS_API_KEY || "";
  // Google Maps browser keys use the AIza prefix. Do not expose an unrelated
  // secret (for example a hex token) if the wrong value was stored here.
  const key = candidate.startsWith("AIza") ? candidate : "";
  return new Response(JSON.stringify({ googleMapsApiKey: key }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
