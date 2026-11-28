// Narzędzie „pogoda” (lekcja 3 i 4). Dane z darmowego API Open-Meteo, bez klucza:
// 1) geocoding-api.open-meteo.com zamienia nazwę miasta na współrzędne, kraj i strefę czasową,
// 2) api.open-meteo.com/v1/forecast zwraca pogodę: na kilka dni (forecast_days)
//    albo na konkretny dzień (start_date = end_date, najdalej ok. 16 dni naprzód).

import { type FetchLike, getJson } from "./http.ts";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIME_ZONE = "Europe/Warsaw";

// Kody pogody WMO z dokumentacji Open-Meteo, przetłumaczone na polski.
const WMO_CODES: Record<number, string> = {
  0: "bezchmurnie",
  1: "przeważnie bezchmurnie",
  2: "częściowe zachmurzenie",
  3: "pochmurno",
  45: "mgła",
  48: "mgła osadzająca szadź",
  51: "lekka mżawka",
  53: "umiarkowana mżawka",
  55: "gęsta mżawka",
  56: "lekka marznąca mżawka",
  57: "gęsta marznąca mżawka",
  61: "słaby deszcz",
  63: "umiarkowany deszcz",
  65: "silny deszcz",
  66: "słaby marznący deszcz",
  67: "silny marznący deszcz",
  71: "słabe opady śniegu",
  73: "umiarkowane opady śniegu",
  75: "silne opady śniegu",
  77: "ziarna śniegu",
  80: "przelotne opady deszczu",
  81: "umiarkowane przelotne opady deszczu",
  82: "gwałtowne przelotne opady deszczu",
  85: "słabe przelotne opady śniegu",
  86: "silne przelotne opady śniegu",
  95: "burza",
  96: "burza z drobnym gradem",
  97: "silna burza",
  99: "burza z dużym gradem",
};

export function describeWeatherCode(code: number): string {
  return WMO_CODES[code] ?? `nieznany kod pogody (${code})`;
}

export type Place = {
  name: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

type ForecastResponse = {
  current?: { time: string; temperature_2m: number; weather_code: number; wind_speed_10m: number };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
  };
};

export type WeatherResult =
  | {
      miejsce: string;
      kodKraju: string | null;
      strefaCzasowa: string;
      teraz: { godzina: string; temperatura_C: number; opis: string; wiatr_kmh: number } | null;
      prognoza: { data: string; opis: string; temp_min_C: number; temp_max_C: number; szansa_opadow_proc: number | null }[];
      pobrano: string;
      zrodlo: string;
    }
  | { blad: string };

// Z pełnej odpowiedzi API zostawiamy tylko pola potrzebne modelowi.
export function summarizeWeather(place: Place, data: ForecastResponse, fetchedAt: Date): WeatherResult {
  const daily = data.daily;
  const prognoza = daily
    ? daily.time.map((date, i) => ({
        data: date,
        opis: describeWeatherCode(daily.weather_code[i]),
        temp_min_C: daily.temperature_2m_min[i],
        temp_max_C: daily.temperature_2m_max[i],
        szansa_opadow_proc: daily.precipitation_probability_max[i] ?? null,
      }))
    : [];

  const current = data.current;
  return {
    miejsce: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    kodKraju: place.country_code ?? null,
    strefaCzasowa: place.timezone ?? TIME_ZONE,
    teraz: current
      ? {
          godzina: current.time.replace("T", " "),
          temperatura_C: current.temperature_2m,
          opis: describeWeatherCode(current.weather_code),
          wiatr_kmh: current.wind_speed_10m,
        }
      : null,
    prognoza,
    pobrano: new Intl.DateTimeFormat("pl-PL", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: TIME_ZONE,
    }).format(fetchedAt),
    zrodlo: "Open-Meteo (open-meteo.com)",
  };
}

const OFFLINE = "Serwis pogodowy Open-Meteo nie odpowiada. Spróbuj ponownie za chwilę.";

// Zamiana nazwy miasta na współrzędne, kraj i strefę czasową (geocoding Open-Meteo).
// Używana też przez dashboard.
export async function findPlace(
  miasto: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ place: Place } | { blad: string }> {
  const city = miasto.trim();
  if (!city) return { blad: "Nie podano miasta. Zapytaj użytkownika, dla jakiego miejsca sprawdzić dane." };
  const params = new URLSearchParams({ name: city, count: "1", language: "pl", format: "json" });
  const geo = await getJson(`${GEOCODING_URL}?${params}`, fetchImpl);
  if (!geo.ok || geo.status !== 200) return { blad: OFFLINE };
  const place = (geo.body as { results?: Place[] } | null)?.results?.[0];
  if (!place) return { blad: `Nie znaleziono miejscowości „${city}”. Poproś o dokładniejszą nazwę.` };
  return { place };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Każdy problem kończy się czytelnym komunikatem dla modelu, a nie błędem aplikacji.
// `data` (RRRR-MM-DD) to prognoza na konkretny dzień; bez niej — `dni` dni od dziś.
export async function getWeather(
  { miasto, dni = 3, data }: { miasto: string; dni?: number; data?: string },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<WeatherResult> {
  if (data !== undefined && (!ISO_DATE.test(data) || Number.isNaN(Date.parse(data)))) {
    return { blad: "Podaj datę w formacie RRRR-MM-DD, np. 2026-12-05." };
  }

  const found = await findPlace(miasto, fetchImpl);
  if ("blad" in found) return found;
  const { place } = found;

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    // Daty i godziny w czasie lokalnym miejsca, o które pytamy.
    timezone: place.timezone ?? TIME_ZONE,
  });
  if (data) {
    params.set("start_date", data);
    params.set("end_date", data);
  } else {
    params.set("forecast_days", String(Math.min(Math.max(Math.round(dni), 1), 7)));
  }

  const forecast = await getJson(`${FORECAST_URL}?${params}`, fetchImpl);
  if (!forecast.ok) return { blad: OFFLINE };
  const body = forecast.body as (ForecastResponse & { error?: boolean; reason?: string }) | null;
  // Open-Meteo zwraca błąd 400 z polem reason, gdy data jest poza zakresem prognozy (ok. 16 dni).
  if (body?.error || forecast.status === 400) {
    return data
      ? { blad: `Prognoza na ${data} nie jest jeszcze dostępna. Open-Meteo podaje ją na najbliższe 16 dni.` }
      : { blad: "Serwis pogodowy Open-Meteo odrzucił zapytanie. Spróbuj ponownie później." };
  }
  if (forecast.status !== 200 || !body) return { blad: OFFLINE };
  return summarizeWeather(place, body, now());
}
