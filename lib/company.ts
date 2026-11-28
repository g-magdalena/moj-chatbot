// Narzędzie „sprawdzFirme” (lekcja 4, warsztat 1, poziom dla szybkich).
// Dane firmy po numerze NIP z Białej listy podatników VAT Ministerstwa Finansów, bez klucza:
// GET https://wl-api.mf.gov.pl/api/search/nip/{nip}?date=RRRR-MM-DD
// → { result: { subject: { name, nip, statusVat, regon, krs, residenceAddress, workingAddress,
//      registrationLegalDate, removalDate, accountNumbers, representatives, ... } | null, requestId } }
// Brak podmiotu w wykazie: subject = null. Zły NIP albo data z przyszłości: HTTP 400 z polem message.
// Do modelu NIE przekazujemy numerów kont, PESEL ani nazwisk reprezentantów — nie są potrzebne.

import { type FetchLike, TIME_ZONE_PL, fetchedAtLabel, getJson } from "./http.ts";

const WHITELIST_URL = "https://wl-api.mf.gov.pl/api/search/nip";
const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7];

type Subject = {
  name?: string;
  nip?: string;
  statusVat?: string;
  regon?: string | null;
  krs?: string | null;
  residenceAddress?: string | null;
  workingAddress?: string | null;
  registrationLegalDate?: string | null;
  removalDate?: string | null;
};

export type CompanyResult =
  | {
      nip: string;
      wWykazie: true;
      nazwa: string;
      statusVat: string;
      regon: string | null;
      krs: string | null;
      adres: string | null;
      dataRejestracjiVat: string | null;
      pobrano: string;
      zrodlo: string;
    }
  | { nip: string; wWykazie: false; komunikat: string; pobrano: string; zrodlo: string }
  | { blad: string };

// NIP: 10 cyfr, ostatnia to suma kontrolna (wagi 6,5,7,2,3,4,5,6,7; reszta z dzielenia przez 11).
export function normalizeNip(input: string): string | null {
  const digits = input.replace(/^PL/i, "").replace(/[\s-]/g, "");
  return /^\d{10}$/.test(digits) ? digits : null;
}

export function isValidNip(nip: string): boolean {
  const sum = NIP_WEIGHTS.reduce((acc, weight, i) => acc + weight * Number(nip[i]), 0);
  const check = sum % 11;
  return check !== 10 && check === Number(nip[9]);
}

const todayInPoland = (now: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE_PL }).format(now);
const SOURCE = "Biała lista podatników VAT, Ministerstwo Finansów (wl-api.mf.gov.pl)";

export async function checkCompany(
  { nip }: { nip: string },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<CompanyResult> {
  const normalized = normalizeNip(nip);
  if (!normalized) return { blad: "NIP musi mieć 10 cyfr (można z kreskami albo przedrostkiem PL)." };
  if (!isValidNip(normalized)) return { blad: `NIP ${normalized} ma złą sumę kontrolną — to nie jest poprawny numer.` };

  const at = now();
  const result = await getJson(`${WHITELIST_URL}/${normalized}?date=${todayInPoland(at)}`, fetchImpl);
  if (!result.ok) return { blad: "Wykaz podatników VAT Ministerstwa Finansów nie odpowiada. Spróbuj ponownie za chwilę." };
  if (result.status === 429) return { blad: "Przekroczono dzienny limit zapytań do wykazu VAT. Spróbuj ponownie później." };
  if (result.status !== 200) {
    const message = (result.body as { message?: string } | null)?.message;
    return { blad: message ? `Wykaz VAT odrzucił zapytanie: ${message}` : "Wykaz VAT zwrócił błąd. Spróbuj ponownie później." };
  }

  const subject = (result.body as { result?: { subject?: Subject | null } } | null)?.result?.subject;
  const fetched = { pobrano: fetchedAtLabel(at), zrodlo: SOURCE };
  if (!subject) {
    return {
      nip: normalized,
      wWykazie: false,
      komunikat: "Firmy o tym numerze NIP nie ma w wykazie podatników VAT (niezarejestrowana, wykreślona albo nie jest podatnikiem VAT).",
      ...fetched,
    };
  }

  return {
    nip: normalized,
    wWykazie: true,
    nazwa: subject.name ?? "brak nazwy w wykazie",
    statusVat: subject.statusVat ?? "nieznany",
    regon: subject.regon ?? null,
    krs: subject.krs ?? null,
    adres: subject.workingAddress ?? subject.residenceAddress ?? null,
    dataRejestracjiVat: subject.registrationLegalDate ?? null,
    ...fetched,
  };
}
