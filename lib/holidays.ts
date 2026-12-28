// Narzędzie „swieta” (lekcja 3 i 4). Dni ustawowo wolne w podanym kraju z darmowego API
// Nager.Date, bez klucza:
// GET https://date.nager.at/api/v3/PublicHolidays/{rok}/{kodKraju}
// → [{ date, localName, name, global, counties, ... }]; nieznany kraj: HTTP 404, zły rok: HTTP 400.
// Święta regionalne (global = false) pomijamy — obowiązują tylko w części kraju.
// Pomijamy też dni bez typu "Public" (np. karnawał w Portugalii) — nie są ustawowo wolne.
// W Polsce Studio Nova nie prowadzi konsultacji w te dni.

import { type FetchLike, fetchedAtLabel, getJson } from "./http.ts";

const HOLIDAYS_URL = "https://date.nager.at/api/v3/PublicHolidays";
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;

type ApiHoliday = { date: string; localName: string; name?: string; global?: boolean; types?: string[] };

export type HolidaysResult =
  | {
      kraj: string;
      rok: number;
      miesiac: number | null;
      swieta: { data: string; nazwa: string; nazwaAng: string | null; dzienTygodnia: string }[];
      liczba: number;
      pobrano: string;
      zrodlo: string;
    }
  | { blad: string };

// Dzień tygodnia liczony w UTC, żeby data RRRR-MM-DD nie przesunęła się przez strefę czasową.
function weekday(date: string): string {
  return new Intl.DateTimeFormat("pl-PL", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

// Z odpowiedzi API zostawiamy tylko datę, nazwę (lokalną i angielską) i dzień tygodnia.
export function summarizeHolidays(
  holidays: ApiHoliday[],
  kraj: string,
  rok: number,
  miesiac: number | null,
  fetchedAt: Date,
): HolidaysResult {
  const prefix = miesiac ? `${rok}-${String(miesiac).padStart(2, "0")}-` : `${rok}-`;
  const swieta = holidays
    .filter((h) => h.global !== false && (h.types?.includes("Public") ?? true) && h.date.startsWith(prefix))
    .map((h) => ({
      data: h.date,
      nazwa: h.localName,
      nazwaAng: h.name && h.name !== h.localName ? h.name : null,
      dzienTygodnia: weekday(h.date),
    }));

  return {
    kraj,
    rok,
    miesiac,
    swieta,
    liczba: swieta.length,
    pobrano: fetchedAtLabel(fetchedAt),
    zrodlo: "Nager.Date (date.nager.at)",
  };
}

// Każdy problem kończy się czytelnym komunikatem dla modelu, a nie błędem aplikacji.
export async function getHolidays(
  { rok, miesiac, kraj = "PL" }: { rok: number; miesiac?: number; kraj?: string },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<HolidaysResult> {
  const country = kraj.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    return { blad: "Podaj dwuliterowy kod kraju (ISO 3166-1), np. PL, PT, DE albo IT." };
  }
  if (!Number.isInteger(rok) || rok < MIN_YEAR || rok > MAX_YEAR) {
    return { blad: `Podaj rok z zakresu ${MIN_YEAR}–${MAX_YEAR}.` };
  }
  if (miesiac !== undefined && (!Number.isInteger(miesiac) || miesiac < 1 || miesiac > 12)) {
    return { blad: "Miesiąc musi być liczbą od 1 do 12." };
  }

  const result = await getJson(`${HOLIDAYS_URL}/${rok}/${country}`, fetchImpl);
  if (!result.ok) {
    return { blad: "Serwis z kalendarzem świąt (Nager.Date) nie odpowiada. Spróbuj ponownie za chwilę." };
  }
  if (result.status === 404) return { blad: `Kalendarz świąt nie obsługuje kraju o kodzie „${country}”.` };
  if (result.status !== 200) {
    return { blad: "Serwis z kalendarzem świąt odrzucił zapytanie. Spróbuj ponownie później." };
  }
  if (!Array.isArray(result.body)) {
    return { blad: "Serwis z kalendarzem świąt zwrócił nieoczekiwane dane. Spróbuj ponownie później." };
  }
  return summarizeHolidays(result.body as ApiHoliday[], country, rok, miesiac ?? null, now());
}
