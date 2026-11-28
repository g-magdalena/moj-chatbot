// Testy narzędzia „pogoda” na danych lokalnych (udawane API). Nie wywołują modelu ani internetu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { describeWeatherCode, getWeather } from "./weather.ts";

const FETCHED_AT = new Date("2026-11-28T13:30:00Z"); // 14:30 w Polsce

const GEO_KRAKOW = {
  results: [{ name: "Kraków", admin1: "Województwo małopolskie", country: "Polska", latitude: 50.06, longitude: 19.94 }],
};

const FORECAST = {
  latitude: 50.06,
  current: { time: "2026-11-28T14:30", temperature_2m: -2.8, weather_code: 3, wind_speed_10m: 16.6 },
  daily: {
    time: ["2026-11-28", "2026-11-29"],
    weather_code: [71, 0],
    temperature_2m_max: [-1.4, -3.8],
    temperature_2m_min: [-5.0, -8.8],
    precipitation_probability_max: [39, 0],
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Udawane API: geocoding zwraca miasto, forecast zwraca prognozę. Zapisuje adresy zapytań.
function fakeApi(geo: unknown, forecast: unknown, calls: string[] = []) {
  return async (url: string) => {
    calls.push(url);
    return url.includes("geocoding") ? json(geo) : json(forecast);
  };
}

test("pogoda: zwraca tylko potrzebne pola i datę pobrania", async () => {
  const result = await getWeather({ miasto: "Kraków", dni: 2 }, fakeApi(GEO_KRAKOW, FORECAST), () => FETCHED_AT);

  assert.deepEqual(result, {
    miejsce: "Kraków, Województwo małopolskie, Polska",
    teraz: { godzina: "2026-11-28 14:30", temperatura_C: -2.8, opis: "pochmurno", wiatr_kmh: 16.6 },
    prognoza: [
      { data: "2026-11-28", opis: "słabe opady śniegu", temp_min_C: -5.0, temp_max_C: -1.4, szansa_opadow_proc: 39 },
      { data: "2026-11-29", opis: "bezchmurnie", temp_min_C: -8.8, temp_max_C: -3.8, szansa_opadow_proc: 0 },
    ],
    pobrano: "28 listopada 2026 14:30",
    zrodlo: "Open-Meteo (open-meteo.com)",
  });
});

test("pogoda: zapytanie do API ma współrzędne miasta, strefę czasową i liczbę dni", async () => {
  const calls: string[] = [];

  await getWeather({ miasto: "Kraków", dni: 2 }, fakeApi(GEO_KRAKOW, FORECAST, calls), () => FETCHED_AT);

  const forecastUrl = new URL(calls[1]);
  assert.equal(forecastUrl.searchParams.get("latitude"), "50.06");
  assert.equal(forecastUrl.searchParams.get("timezone"), "Europe/Warsaw");
  assert.equal(forecastUrl.searchParams.get("forecast_days"), "2");
});

test("pogoda: liczba dni jest ograniczona do 1–7", async () => {
  const calls: string[] = [];

  await getWeather({ miasto: "Kraków", dni: 30 }, fakeApi(GEO_KRAKOW, FORECAST, calls), () => FETCHED_AT);

  assert.equal(new URL(calls[1]).searchParams.get("forecast_days"), "7");
});

test("pogoda: nieznane miasto daje czytelny komunikat", async () => {
  const result = await getWeather({ miasto: "Xyzzy" }, fakeApi({}, FORECAST));

  assert.deepEqual(result, { blad: "Nie znaleziono miejscowości „Xyzzy”. Poproś o dokładniejszą nazwę." });
});

test("pogoda: brak połączenia z API daje komunikat zamiast błędu aplikacji", async () => {
  const offline = async () => {
    throw new TypeError("fetch failed");
  };

  const result = await getWeather({ miasto: "Kraków" }, offline);

  assert.deepEqual(result, { blad: "Serwis pogodowy Open-Meteo nie odpowiada. Spróbuj ponownie za chwilę." });
});

test("pogoda: błąd HTTP z API daje komunikat zamiast błędu aplikacji", async () => {
  const serverError = async (url: string) => (url.includes("geocoding") ? json(GEO_KRAKOW) : json({}, 503));

  const result = await getWeather({ miasto: "Kraków" }, serverError);

  assert.ok("blad" in result, "oczekiwano pola blad");
});

test("pogoda: puste miasto nie wywołuje API", async () => {
  const calls: string[] = [];

  const result = await getWeather({ miasto: "  " }, fakeApi(GEO_KRAKOW, FORECAST, calls));

  assert.equal(calls.length, 0);
  assert.ok("blad" in result);
});

test("pogoda: nieznany kod WMO ma opis zamiast pustego pola", () => {
  assert.equal(describeWeatherCode(42), "nieznany kod pogody (42)");
});
