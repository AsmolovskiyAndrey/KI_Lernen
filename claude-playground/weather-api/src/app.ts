import express, { type Express } from "express";
import { getCurrentWeather, UpstreamError, type Weather } from "./openMeteo.js";

export type GetWeather = (city: string) => Promise<Weather | null>;

export function createApp(getWeather: GetWeather = getCurrentWeather): Express {
  const app = express();

  app.get("/weather", async (req, res) => {
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    if (!city) {
      res.status(400).json({ error: "Query parameter 'city' is required" });
      return;
    }

    try {
      const weather = await getWeather(city);
      if (!weather) {
        res.status(404).json({ error: "City not found" });
        return;
      }
      res.json(weather);
    } catch (error) {
      if (error instanceof UpstreamError) {
        console.error(error);
        res.status(502).json({ error: "Weather service unavailable" });
        return;
      }
      throw error;
    }
  });

  return app;
}
