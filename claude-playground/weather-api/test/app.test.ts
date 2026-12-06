import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { UpstreamError, type Weather } from "../src/openMeteo.js";

const kyiv: Weather = {
  city: "Kyiv",
  country: "Ukraine",
  temperature: 3.4,
  unit: "°C",
  time: "2026-12-06T19:00",
};

test("GET /weather returns 200 with weather for a known city", async () => {
  const app = createApp(async (city) => (city === "Kyiv" ? kyiv : null));
  const res = await request(app).get("/weather?city=Kyiv");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, kyiv);
});

test("GET /weather returns 404 for an unknown city", async () => {
  const app = createApp(async () => null);
  const res = await request(app).get("/weather?city=Qwxzzyplk");
  assert.equal(res.status, 404);
  assert.deepEqual(res.body, { error: "City not found" });
});

test("GET /weather returns 400 when city is missing", async () => {
  const app = createApp(async () => kyiv);
  const res = await request(app).get("/weather");
  assert.equal(res.status, 400);
});

test("GET /weather returns 400 when city is blank", async () => {
  const app = createApp(async () => kyiv);
  const res = await request(app).get("/weather?city=%20%20");
  assert.equal(res.status, 400);
});

test("GET /weather returns 502 when the weather service fails", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = createApp(async () => {
    throw new UpstreamError("down");
  });
  const res = await request(app).get("/weather?city=Kyiv");
  assert.equal(res.status, 502);
  assert.deepEqual(res.body, { error: "Weather service unavailable" });
});
