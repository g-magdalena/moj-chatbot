// Narzędzie „waluty” (lekcja 4): kurs średni NBP i przeliczenie kwoty, bez klucza.
// GET https://api.nbp.pl/api/exchangerates/rates/{tabela}/{kod}/?format=json
// Tabela A: główne waluty (aktualizowana w dni robocze), tabela B: pozostałe (raz w tygodniu).
// Odpowiedź: { currency, code, rates: [{ no, effectiveDate, mid }] }, mid = złote za 1 jednostkę.
// Nieznana waluta: HTTP 404. W weekend API zwraca ostatni opublikowany kurs.

import { type FetchLike, fetchedAtLabel, getJson } from "./http.ts";

const NBP_URL = "https://api.nbp.pl/api/exchangerates/rates";

type NbpRate = { currency: string; code: string; rates: { no: string; effectiveDate: string; mid: number }[] };

export type CurrencyResult =
  | {
      waluta: string;
      nazwa: string;
      kurs_PLN: number;
      opis: string;
      dataKursu: string;
      tabela: string;
      przeliczenie: { kwota: number; z: string; na: string; wynik: number } | null;
      pobrano: string;
      zrodlo: string;
    }
  | { blad: string };

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

export async function getCurrency(
  { waluta, kwota, kierunek = "na_zlote" }: { waluta: string; kwota?: number; kierunek?: "na_zlote" | "z_zlotych" },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<CurrencyResult> {
  const code = waluta.trim().toUpperCase();
  if (code === "PLN") return { blad: "Złoty to waluta bazowa NBP. Podaj inną walutę, np. EUR albo USD." };
  if (!/^[A-Z]{3}$/.test(code)) return { blad: "Podaj trzyliterowy kod waluty, np. EUR, USD albo GBP." };
  if (kwota !== undefined && (!Number.isFinite(kwota) || kwota < 0)) {
    return { blad: "Kwota musi być liczbą większą lub równą zero." };
  }

  let rate: NbpRate | null = null;
  for (const table of ["a", "b"]) {
    const result = await getJson(`${NBP_URL}/${table}/${code.toLowerCase()}/?format=json`, fetchImpl);
    if (!result.ok) return { blad: "Serwis kursów NBP nie odpowiada. Spróbuj ponownie za chwilę." };
    if (result.status === 404) continue; // nie ma tej waluty w tej tabeli, sprawdzamy następną
    if (result.status !== 200) return { blad: "Serwis kursów NBP zwrócił błąd. Spróbuj ponownie później." };
    rate = result.body as NbpRate;
    break;
  }
  if (!rate || !rate.rates?.[0]) {
    return { blad: `NBP nie publikuje kursu waluty „${code}”. Sprawdź kod waluty (np. EUR, USD, GBP).` };
  }

  const { mid, effectiveDate, no } = rate.rates[0];
  let przeliczenie = null;
  if (kwota !== undefined) {
    przeliczenie =
      kierunek === "z_zlotych"
        ? { kwota, z: "PLN", na: rate.code, wynik: round(kwota / mid, 2) }
        : { kwota, z: rate.code, na: "PLN", wynik: round(kwota * mid, 2) };
  }

  return {
    waluta: rate.code,
    nazwa: rate.currency,
    kurs_PLN: mid,
    opis: `1 ${rate.code} = ${mid} PLN (kurs średni NBP)`,
    dataKursu: effectiveDate,
    tabela: no,
    przeliczenie,
    pobrano: fetchedAtLabel(now()),
    zrodlo: "NBP (api.nbp.pl)",
  };
}
