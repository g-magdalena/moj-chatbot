// Testy narzędzi z lekcji 4 (waluty, Wikipedia, kalkulator, notatki) na udawanych API.
// Nie wywołują modelu ani internetu. Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculate } from "./calculator.ts";
import { getCurrency } from "./currency.ts";
import { createNotesStore } from "./notes.ts";
import { getWikipediaSummary, shortenSummary } from "./wikipedia.ts";

const NOW = () => new Date("2026-11-28T16:40:00Z"); // 17:40 w Polsce

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Udawane API: zwraca odpowiedź według fragmentu adresu i zapisuje zapytania.
function fakeApi(routes: [string, Response | (() => Response)][], calls: string[] = []) {
  return async (url: string) => {
    calls.push(url);
    const route = routes.find(([part]) => url.includes(part));
    if (!route) return json({}, 404);
    return typeof route[1] === "function" ? route[1]() : route[1].clone();
  };
}

const EUR = { table: "A", currency: "euro", code: "EUR", rates: [{ no: "231/A/NBP/2026", effectiveDate: "2026-11-27", mid: 4.4673 }] };

// ---------- waluty ----------

test("waluty: kurs euro i przeliczenie 250 EUR na złote", async () => {
  const result = await getCurrency({ waluta: "eur", kwota: 250 }, fakeApi([["/a/eur/", json(EUR)]]), NOW);

  assert.deepEqual(result, {
    waluta: "EUR",
    nazwa: "euro",
    kurs_PLN: 4.4673,
    opis: "1 EUR = 4.4673 PLN (kurs średni NBP)",
    dataKursu: "2026-11-27",
    tabela: "231/A/NBP/2026",
    przeliczenie: { kwota: 250, z: "EUR", na: "PLN", wynik: 1116.83 },
    pobrano: "28 listopada 2026 17:40",
    zrodlo: "NBP (api.nbp.pl)",
  });
});

test("waluty: ile euro za 1500 zł", async () => {
  const result = await getCurrency({ waluta: "EUR", kwota: 1500, kierunek: "z_zlotych" }, fakeApi([["/a/eur/", json(EUR)]]), NOW);

  assert.ok(!("blad" in result));
  assert.deepEqual(result.przeliczenie, { kwota: 1500, z: "PLN", na: "EUR", wynik: 335.77 });
});

test("waluty: waluta spoza tabeli A jest szukana w tabeli B", async () => {
  const calls: string[] = [];
  const aed = { table: "B", currency: "dirham ZEA", code: "AED", rates: [{ no: "047/B/NBP/2026", effectiveDate: "2026-11-25", mid: 1.1148 }] };

  const result = await getCurrency({ waluta: "AED" }, fakeApi([["/b/aed/", json(aed)]], calls), NOW);

  assert.ok(!("blad" in result) && result.kurs_PLN === 1.1148);
  assert.equal(calls.length, 2, "najpierw tabela A (404), potem B");
});

test("waluty: nieznana waluta, zły kod i PLN dają komunikat", async () => {
  const unknown = await getCurrency({ waluta: "XYZ" }, fakeApi([]), NOW);
  const badCode = await getCurrency({ waluta: "euro" }, fakeApi([]), NOW);
  const pln = await getCurrency({ waluta: "PLN" }, fakeApi([]), NOW);

  assert.ok("blad" in unknown && unknown.blad.includes("„XYZ”"));
  assert.ok("blad" in badCode && badCode.blad.includes("trzyliterowy"));
  assert.ok("blad" in pln && pln.blad.includes("waluta bazowa"));
});

test("waluty: brak połączenia z NBP daje komunikat zamiast błędu aplikacji", async () => {
  const offline = async () => {
    throw new TypeError("fetch failed");
  };

  const result = await getCurrency({ waluta: "EUR" }, offline, NOW);

  assert.deepEqual(result, { blad: "Serwis kursów NBP nie odpowiada. Spróbuj ponownie za chwilę." });
});

// ---------- wikipedia ----------

const LIZBONA = {
  type: "standard",
  title: "Lizbona",
  extract: "Lizbona – stolica i największe miasto Portugalii. Leży nad rzeką Tag.",
  content_urls: { desktop: { page: "https://pl.wikipedia.org/wiki/Lizbona" } },
};

test("wikipedia: streszczenie hasła i link", async () => {
  const result = await getWikipediaSummary({ haslo: "Lizbona" }, fakeApi([["/summary/Lizbona", json(LIZBONA)]]), NOW);

  assert.deepEqual(result, {
    haslo: "Lizbona",
    streszczenie: "Lizbona – stolica i największe miasto Portugalii. Leży nad rzeką Tag.",
    link: "https://pl.wikipedia.org/wiki/Lizbona",
    pobrano: "28 listopada 2026 17:40",
    zrodlo: "Wikipedia (pl.wikipedia.org)",
  });
});

test("wikipedia: nietrafiony tytuł jest szukany wyszukiwarką", async () => {
  const calls: string[] = [];
  const api = fakeApi(
    [
      ["/summary/lizbon", json({}, 404)],
      ["opensearch", json(["lizbon", ["Lizbona"], [""], ["https://pl.wikipedia.org/wiki/Lizbona"]])],
      ["/summary/Lizbona", json(LIZBONA)],
    ],
    calls,
  );

  const result = await getWikipediaSummary({ haslo: "lizbon" }, api, NOW);

  assert.ok(!("blad" in result) && result.haslo === "Lizbona");
  assert.equal(calls.length, 3);
});

test("wikipedia: brak hasła i strona ujednoznaczniająca dają komunikat", async () => {
  const missing = await getWikipediaSummary(
    { haslo: "Xyzabcowo" },
    fakeApi([["/summary/", json({}, 404)], ["opensearch", json(["Xyzabcowo", [], [], []])]]),
    NOW,
  );
  const ambiguous = await getWikipediaSummary(
    { haslo: "Merkury" },
    fakeApi([["/summary/Merkury", json({ type: "disambiguation", title: "Merkury", extract: "Merkury może oznaczać:" })]]),
    NOW,
  );

  assert.deepEqual(missing, { blad: "Nie znalazłem w polskiej Wikipedii hasła „Xyzabcowo”." });
  assert.ok("blad" in ambiguous && ambiguous.blad.includes("kilka znaczeń"));
});

test("wikipedia: długie streszczenie jest skracane do pełnych zdań", () => {
  const long = "Pierwsze zdanie. ".repeat(80);

  const short = shortenSummary(long, 100);

  assert.ok(short.length <= 100);
  assert.ok(short.endsWith("."));
});

// ---------- kalkulator ----------

test("kalkulator: 3 noclegi po 420 zł plus 2 bilety po 389 zł (w kilku krokach)", () => {
  const nights = calculate({ operacja: "pomnoz", liczby: [3, 420] }, NOW);
  const tickets = calculate({ operacja: "pomnoz", liczby: [2, 389] }, NOW);
  assert.ok(!("blad" in nights) && !("blad" in tickets));

  const total = calculate({ operacja: "dodaj", liczby: [nights.wynik, tickets.wynik] }, NOW);

  assert.ok(!("blad" in total));
  assert.equal(total.wynik, 2038);
  assert.equal(total.dzialanie, "1260 + 778 = 2038");
});

test("kalkulator: procent, potęga i usuwanie błędów zapisu liczb", () => {
  const percent = calculate({ operacja: "procent", liczby: [23, 400] }, NOW);
  const power = calculate({ operacja: "potega", liczby: [2, 10] }, NOW);
  const decimals = calculate({ operacja: "dodaj", liczby: [0.1, 0.2] }, NOW);

  assert.ok(!("blad" in percent) && percent.wynik === 92);
  assert.ok(!("blad" in power) && power.wynik === 1024);
  assert.ok(!("blad" in decimals) && decimals.wynik === 0.3);
});

test("kalkulator: dzielenie przez zero i za mało liczb dają komunikat", () => {
  assert.deepEqual(calculate({ operacja: "podziel", liczby: [10, 0] }, NOW), { blad: "Nie można dzielić przez zero." });
  assert.deepEqual(calculate({ operacja: "dodaj", liczby: [5] }, NOW), { blad: "Podaj co najmniej dwie liczby." });
});

test("kalkulator: nie przyjmuje tekstu ani kodu zamiast liczb", () => {
  const result = calculate({ operacja: "dodaj", liczby: [1, "process.exit()" as unknown as number] }, NOW);

  assert.deepEqual(result, { blad: "Wszystkie argumenty muszą być liczbami." });
});

// ---------- notatki ----------

// Atrapa tabeli notes. O tym, że każdy widzi tylko swoje, decyduje RLS w bazie, a nie ten kod.
function fakeNotes(failure?: string) {
  const rows: { id: number; content: string; created_at: string }[] = [];
  const error = failure ? { message: failure } : null;
  const db = {
    from: (table: string) => {
      assert.equal(table, "notes");
      return {
        select: () => ({
          order: () => ({ limit: async (max: number) => ({ data: error ? null : [...rows].reverse().slice(0, max), error }) }),
        }),
        insert: (row: { content: string }) => {
          assert.deepEqual(Object.keys(row), ["content"], "user_id wpisuje baza, a nie aplikacja");
          const saved = { id: rows.length + 1, created_at: NOW().toISOString(), ...row };
          if (!error) rows.push(saved);
          return { select: () => ({ single: async () => ({ data: error ? null : saved, error }) }) };
        },
      };
    },
  } as unknown as SupabaseClient;
  return createNotesStore(db, NOW);
}

test("notatki: zapisz i pokaż, od najstarszej", async () => {
  const notes = fakeNotes();

  const saved = await notes({ akcja: "zapisz", tresc: " sprawdzić ceny lotów " });
  await notes({ akcja: "zapisz", tresc: "druga" });
  const list = await notes({ akcja: "pokaz" });

  assert.ok("zapisano" in saved && saved.zapisano.tresc === "sprawdzić ceny lotów");
  assert.ok("notatki" in list && list.liczbaNotatek === 2);
  assert.deepEqual(list.notatki.map((note) => note.tresc), ["sprawdzić ceny lotów", "druga"]);
});

test("notatki: pusta i za długa notatka oraz awaria bazy dają komunikat", async () => {
  assert.deepEqual(await fakeNotes()({ akcja: "zapisz", tresc: "  " }), { blad: "Podaj treść notatki do zapisania." });
  assert.ok("blad" in (await fakeNotes()({ akcja: "zapisz", tresc: "x".repeat(501) })));
  for (const akcja of ["zapisz", "pokaz"] as const) assert.ok("blad" in (await fakeNotes("awaria")({ akcja, tresc: "x" })));
});
