const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

export interface Weather {
  city: string;
  country: string;
  temperature: number;
  unit: "°C";
  time: string;
}

/** The weather service could not be reached or returned an error. */
export class UpstreamError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "UpstreamError";
  }
}

interface GeocodingResponse {
  results?: Array<{
    name: string;
    country?: string;
    latitude: number;
    longitude: number;
  }>;
}

interface ForecastResponse {
  current: {
    time: string;
    temperature_2m: number;
  };
}

async function fetchJson<T>(url: URL): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new UpstreamError(`Request to ${url.host} failed`, { cause: error });
  }
  if (!response.ok) {
    throw new UpstreamError(`${url.host} responded with status ${response.status}`);
  }
  return (await response.json()) as T;
}

/** Returns the current weather for a city, or null if the city is not found. */
export async function getCurrentWeather(city: string): Promise<Weather | null> {
  const geoUrl = new URL(GEOCODING_URL);
  geoUrl.search = new URLSearchParams({
    name: city,
    count: "1",
    language: "en",
    format: "json",
  }).toString();

  const geo = await fetchJson<GeocodingResponse>(geoUrl);
  const place = geo.results?.[0];
  if (!place) {
    return null;
  }

  const forecastUrl = new URL(FORECAST_URL);
  forecastUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m",
    temperature_unit: "celsius",
    timezone: "auto",
  }).toString();

  const forecast = await fetchJson<ForecastResponse>(forecastUrl);

  return {
    city: place.name,
    country: place.country ?? "",
    temperature: forecast.current.temperature_2m,
    unit: "°C",
    time: forecast.current.time,
  };
}
