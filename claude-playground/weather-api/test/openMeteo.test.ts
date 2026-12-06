import { test } from "node:test";
import assert from "node:assert/strict";
import { getCurrentWeather, UpstreamError } from "../src/openMeteo.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("getCurrentWeather returns weather for a found city", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async (input: URL) => {
    if (input.host.startsWith("geocoding-api")) {
      return jsonResponse({
        results: [{ name: "Kyiv", country: "Ukraine", latitude: 50.45, longitude: 30.52 }],
      });
    }
    return jsonResponse({ current: { time: "2026-12-06T19:00", temperature_2m: 3.4 } });
  });

  const weather = await getCurrentWeather("Kyiv");

  assert.deepEqual(weather, {
    city: "Kyiv",
    country: "Ukraine",
    temperature: 3.4,
    unit: "°C",
    time: "2026-12-06T19:00",
  });
  const forecastUrl = fetchMock.mock.calls[1].arguments[0] as URL;
  assert.equal(forecastUrl.searchParams.get("latitude"), "50.45");
  assert.equal(forecastUrl.searchParams.get("longitude"), "30.52");
});

test("getCurrentWeather returns null when geocoding finds nothing", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => jsonResponse({ generationtime_ms: 0.1 }));

  assert.equal(await getCurrentWeather("Qwxzzyplk"), null);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("getCurrentWeather throws UpstreamError on a non-2xx response", async (t) => {
  t.mock.method(globalThis, "fetch", async () => jsonResponse({ error: true }, 500));

  await assert.rejects(getCurrentWeather("Kyiv"), UpstreamError);
});

test("getCurrentWeather throws UpstreamError on a network failure", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed");
  });

  await assert.rejects(getCurrentWeather("Kyiv"), UpstreamError);
});
