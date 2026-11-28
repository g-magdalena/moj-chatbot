// Narzędzie „pogoda” (lekcja 3, warsztat 1, poziom dla szybkich).
// Dane z darmowego API Open-Meteo, bez klucza:
// 1) geocoding-api.open-meteo.com zamienia nazwę miasta na współrzędne,
// 2) api.open-meteo.com/v1/forecast zwraca pogodę dla tych współrzędnych.

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIME_ZONE = "Europe/Warsaw";
const TIMEOUT_MS = 8000;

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

type Place = { name: string; country?: string; admin1?: string; latitude: number; longitude: number };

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

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

async function getJson(url: URL, fetchImpl: FetchLike): Promise<unknown> {
  const response = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Każdy problem kończy się czytelnym komunikatem dla modelu, a nie błędem aplikacji.
export async function getWeather(
  { miasto, dni = 3 }: { miasto: string; dni?: number },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<WeatherResult> {
  const city = miasto.trim();
  if (!city) return { blad: "Nie podano miasta. Zapytaj użytkownika, dla jakiego miejsca sprawdzić pogodę." };
  const days = Math.min(Math.max(Math.round(dni), 1), 7);

  let place: Place | undefined;
  try {
    const url = new URL(GEOCODING_URL);
    url.search = new URLSearchParams({ name: city, count: "1", language: "pl", format: "json" }).toString();
    const geo = (await getJson(url, fetchImpl)) as { results?: Place[] };
    place = geo.results?.[0];
  } catch {
    return { blad: "Serwis pogodowy Open-Meteo nie odpowiada. Spróbuj ponownie za chwilę." };
  }
  if (!place) return { blad: `Nie znaleziono miejscowości „${city}”. Poproś o dokładniejszą nazwę.` };

  try {
    const url = new URL(FORECAST_URL);
    url.search = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: "temperature_2m,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: TIME_ZONE,
      forecast_days: String(days),
    }).toString();
    const data = (await getJson(url, fetchImpl)) as ForecastResponse & { error?: boolean };
    if (data.error) return { blad: "Serwis pogodowy Open-Meteo odrzucił zapytanie. Spróbuj ponownie później." };
    return summarizeWeather(place, data, now());
  } catch {
    return { blad: "Serwis pogodowy Open-Meteo nie odpowiada. Spróbuj ponownie za chwilę." };
  }
}
