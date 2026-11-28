// Testy narzędzia „swietaWPolsce” na danych lokalnych (udawane API). Nie wywołują internetu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { getHolidays } from "./holidays.ts";

const FETCHED_AT = new Date("2026-11-28T15:40:00Z"); // 16:40 w Polsce

// Fragment prawdziwej odpowiedzi Nager.Date dla Polski na 2026 rok.
const API_2026 = [
  { date: "2026-11-01", localName: "Wszystkich Świętych", name: "All Saints' Day", global: true },
  { date: "2026-11-11", localName: "Narodowe Święto Niepodległości", name: "Independence Day", global: true },
  { date: "2026-12-24", localName: "Wigilia Bożego Narodzenia", name: "Christmas Eve", global: true },
  { date: "2026-12-25", localName: "Boże Narodzenie", name: "Christmas Day", global: true },
  { date: "2026-12-26", localName: "Drugi Dzień Bożego Narodzenia", name: "St. Stephen's Day", global: true },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function fakeApi(body: unknown, calls: string[] = [], status = 200) {
  return async (url: string) => {
    calls.push(url);
    return json(body, status);
  };
}

test("święta: grudzień zwraca tylko grudniowe dni wolne z polską nazwą i dniem tygodnia", async () => {
  const result = await getHolidays({ rok: 2026, miesiac: 12 }, fakeApi(API_2026), () => FETCHED_AT);

  assert.deepEqual(result, {
    kraj: "PL",
    rok: 2026,
    miesiac: 12,
    swieta: [
      { data: "2026-12-24", nazwa: "Wigilia Bożego Narodzenia", nazwaAng: "Christmas Eve", dzienTygodnia: "czwartek" },
      { data: "2026-12-25", nazwa: "Boże Narodzenie", nazwaAng: "Christmas Day", dzienTygodnia: "piątek" },
      { data: "2026-12-26", nazwa: "Drugi Dzień Bożego Narodzenia", nazwaAng: "St. Stephen's Day", dzienTygodnia: "sobota" },
    ],
    liczba: 3,
    pobrano: "28 listopada 2026 16:40",
    zrodlo: "Nager.Date (date.nager.at)",
  });
});

test("święta: inny kraj, nieznany kraj i zły kod kraju", async () => {
  const calls: string[] = [];
  const pt = [{ date: "2026-12-08", localName: "Imaculada Conceição", name: "Immaculate Conception", global: true }];

  const portugal = await getHolidays({ kraj: "pt", rok: 2026, miesiac: 12 }, fakeApi(pt, calls), () => FETCHED_AT);
  const unknown = await getHolidays({ kraj: "XX", rok: 2026 }, fakeApi({}, [], 404));
  const badCode = await getHolidays({ kraj: "Portugalia", rok: 2026 }, fakeApi(pt));

  assert.equal(calls[0], "https://date.nager.at/api/v3/PublicHolidays/2026/PT");
  assert.ok("swieta" in portugal && portugal.swieta[0].nazwa === "Imaculada Conceição");
  assert.deepEqual(unknown, { blad: "Kalendarz świąt nie obsługuje kraju o kodzie „XX”." });
  assert.ok("blad" in badCode && badCode.blad.includes("dwuliterowy"));
});

test("święta: święta regionalne (global = false) są pomijane", async () => {
  const api = [
    { date: "2026-12-25", localName: "Natal", global: true },
    { date: "2026-12-26", localName: "Primeira Oitava", global: false },
  ];

  const result = await getHolidays({ kraj: "PT", rok: 2026, miesiac: 12 }, fakeApi(api), () => FETCHED_AT);

  assert.ok("swieta" in result);
  assert.deepEqual(
    result.swieta.map((s) => s.data),
    ["2026-12-25"],
  );
});

test("święta: zapytanie idzie pod adres z rokiem i kodem Polski", async () => {
  const calls: string[] = [];

  await getHolidays({ rok: 2026 }, fakeApi(API_2026, calls), () => FETCHED_AT);

  assert.deepEqual(calls, ["https://date.nager.at/api/v3/PublicHolidays/2026/PL"]);
});

test("święta: bez miesiąca zwraca cały rok", async () => {
  const result = await getHolidays({ rok: 2026 }, fakeApi(API_2026), () => FETCHED_AT);

  assert.ok("liczba" in result && result.liczba === 5);
});

test("święta: zły rok i zły miesiąc nie wywołują API", async () => {
  const calls: string[] = [];

  const badYear = await getHolidays({ rok: 1800 }, fakeApi(API_2026, calls));
  const badMonth = await getHolidays({ rok: 2026, miesiac: 13 }, fakeApi(API_2026, calls));

  assert.deepEqual(badYear, { blad: "Podaj rok z zakresu 2000–2100." });
  assert.deepEqual(badMonth, { blad: "Miesiąc musi być liczbą od 1 do 12." });
  assert.equal(calls.length, 0);
});

test("święta: brak połączenia z API daje komunikat zamiast błędu aplikacji", async () => {
  const offline = async () => {
    throw new TypeError("fetch failed");
  };

  const result = await getHolidays({ rok: 2026 }, offline);

  assert.deepEqual(result, { blad: "Serwis z kalendarzem świąt (Nager.Date) nie odpowiada. Spróbuj ponownie za chwilę." });
});

test("święta: błąd HTTP i nieoczekiwane dane dają komunikat", async () => {
  const httpError = await getHolidays({ rok: 2026 }, fakeApi({}, [], 500));
  const notAList = await getHolidays({ rok: 2026 }, fakeApi({ holidays: [] }));

  assert.ok("blad" in httpError);
  assert.ok("blad" in notAList);
});
