// Narzędzie „swietaWPolsce” (lekcja 3, warsztat 3, poziom dla szybkich; drugie narzędzie
// pracy domowej). Dni ustawowo wolne w Polsce z darmowego API Nager.Date, bez klucza:
// GET https://date.nager.at/api/v3/PublicHolidays/{rok}/PL
// Studio Nova nie prowadzi konsultacji w te dni.

const HOLIDAYS_URL = "https://date.nager.at/api/v3/PublicHolidays";
const TIME_ZONE = "Europe/Warsaw";
const TIMEOUT_MS = 8000;
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;

type ApiHoliday = { date: string; localName: string; name?: string; global?: boolean };

export type HolidaysResult =
  | {
      rok: number;
      miesiac: number | null;
      swieta: { data: string; nazwa: string; dzienTygodnia: string }[];
      liczba: number;
      pobrano: string;
      zrodlo: string;
    }
  | { blad: string };

// Dzień tygodnia liczony w UTC, żeby data RRRR-MM-DD nie przesunęła się przez strefę czasową.
function weekday(date: string): string {
  return new Intl.DateTimeFormat("pl-PL", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

// Z odpowiedzi API zostawiamy tylko datę, polską nazwę i dzień tygodnia.
export function summarizeHolidays(
  holidays: ApiHoliday[],
  rok: number,
  miesiac: number | null,
  fetchedAt: Date,
): HolidaysResult {
  const prefix = miesiac ? `${rok}-${String(miesiac).padStart(2, "0")}-` : `${rok}-`;
  const swieta = holidays
    .filter((h) => h.global !== false && h.date.startsWith(prefix))
    .map((h) => ({ data: h.date, nazwa: h.localName, dzienTygodnia: weekday(h.date) }));

  return {
    rok,
    miesiac,
    swieta,
    liczba: swieta.length,
    pobrano: new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeStyle: "short", timeZone: TIME_ZONE }).format(
      fetchedAt,
    ),
    zrodlo: "Nager.Date (date.nager.at)",
  };
}

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

// Każdy problem kończy się czytelnym komunikatem dla modelu, a nie błędem aplikacji.
export async function getHolidays(
  { rok, miesiac }: { rok: number; miesiac?: number },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<HolidaysResult> {
  if (!Number.isInteger(rok) || rok < MIN_YEAR || rok > MAX_YEAR) {
    return { blad: `Podaj rok z zakresu ${MIN_YEAR}–${MAX_YEAR}.` };
  }
  if (miesiac !== undefined && (!Number.isInteger(miesiac) || miesiac < 1 || miesiac > 12)) {
    return { blad: "Miesiąc musi być liczbą od 1 do 12." };
  }

  let data: unknown;
  try {
    const response = await fetchImpl(`${HOLIDAYS_URL}/${rok}/PL`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) {
      return { blad: "Serwis z kalendarzem świąt odrzucił zapytanie. Spróbuj ponownie później." };
    }
    data = await response.json();
  } catch {
    return { blad: "Serwis z kalendarzem świąt (Nager.Date) nie odpowiada. Spróbuj ponownie za chwilę." };
  }

  if (!Array.isArray(data)) {
    return { blad: "Serwis z kalendarzem świąt zwrócił nieoczekiwane dane. Spróbuj ponownie później." };
  }
  return summarizeHolidays(data as ApiHoliday[], rok, miesiac ?? null, now());
}
