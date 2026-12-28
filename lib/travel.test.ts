import assert from "node:assert/strict";
import { test } from "node:test";
import { currencyOf } from "./country-currency.ts";
import type { FetchLike } from "./http.ts";
import { firstSentences, loadCard, missingSentence, readCardRequest, readSummaryRequest } from "./travel.ts";
import { SOURCES, type SourceId } from "./travel-types.ts";

const now = () => new Date("2026-12-28T12:00:00Z");
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const lisbon = {
  name: "Lizbona", country: "Portugalia", country_code: "PT", timezone: "Europe/Lisbon", latitude: 38.7, longitude: -9.1,
};

// Udawane API. `broken` to fragment adresu źródła, które ma nie działać.
function fakeApi(broken = "nic-nie-jest-zepsute", place: object | null = lisbon) {
  const urls: string[] = [];
  const fetchImpl: FetchLike = async (url) => {
    urls.push(url);
    if (url.includes(broken)) throw new Error("brak sieci");
    if (url.includes("geocoding")) return json(place ? { results: [place] } : {});
    if (url.includes("open-meteo")) {
      return json({
        daily: {
          time: ["2027-01-04"], weather_code: [3], temperature_2m_max: [15.8], temperature_2m_min: [9.6],
          precipitation_probability_max: [20],
        },
      });
    }
    if (url.includes("nbp.pl")) {
      return json({ currency: "euro", code: "EUR", rates: [{ no: "1", effectiveDate: "2026-12-28", mid: 4.4261 }] });
    }
    if (url.includes("nager")) {
      const year = /\/(20\d\d)\//.exec(url)?.[1];
      return json([{ date: `${year}-01-01`, localName: "Ano Novo", name: "New Year's Day", global: true, counties: null, types: ["Public"] },
        { date: `${year}-02-09`, localName: "Carnaval", name: "Carnival", global: true, counties: null, types: ["Optional"] }]);
    }
    if (url.includes("wikipedia")) {
      return json({
        type: "standard", title: "Lizbona", extract: "Stolica Portugalii. Leży nad Tagiem. Trzecie zdanie.",
        content_urls: { desktop: { page: "https://pl.wikipedia.org/wiki/Lizbona" } },
      });
    }
    throw new Error(`nieznany adres ${url}`);
  };
  return { fetchImpl, urls };
}

const load = (id: SourceId, api = fakeApi(), data = "2027-01-04", awaria = false) =>
  loadCard({ id, miasto: "Lizbona", data, awaria }, api.fetchImpl, now);

test("wszystkie pięć kart ma dane i godzinę pobrania", async () => {
  const cards = await Promise.all(SOURCES.map(({ id }) => load(id)));
  for (const card of cards) {
    assert.equal(card.stan, "ok", JSON.stringify(card));
    if (card.stan === "ok") assert.equal(card.pobrano, "2026-12-28T12:00:00.000Z");
  }
  const values = cards.map((card) => (card.stan === "ok" ? card.wartosc : ""));
  assert.match(values[0], /9,6.*15,8°C/);
  assert.equal(values[1], "1 EUR = 4,4261 zł");
  assert.match(values[4], /12:00/);
});

test("awaria NBP psuje tylko kartę walut", async () => {
  const api = fakeApi("nbp.pl");
  const cards = await Promise.all(SOURCES.map(({ id }) => load(id, api)));
  assert.deepEqual(cards.filter((card) => card.stan === "brak").map((card) => card.id), ["waluty"]);
});

test("awaria geokodowania: Wikipedia nadal działa", async () => {
  const api = fakeApi("geocoding");
  assert.equal((await load("wikipedia", api)).stan, "ok");
  assert.equal((await load("czas", api)).stan, "brak");
});

test("tryb testowy wyłącza źródło bez pytania API", async () => {
  const api = fakeApi();
  assert.equal((await load("waluty", api, "2027-01-04", true)).stan, "brak");
  assert.equal(api.urls.length, 0);
});

test("nieznane miasto jest oznaczone", async () => {
  const card = await load("pogoda", fakeApi(undefined, null));
  assert.ok(card.stan === "brak" && card.nieznaneMiejsce);
});

test("święta pod koniec roku sięgają do następnego", async () => {
  const card = await load("swieta", fakeApi(), "2026-12-30");
  assert.ok(card.stan === "ok" && card.wartosc.includes("2027-01-01"));
});

test("dzień nieustawowy (Optional) nie jest pokazywany jako wolny", async () => {
  assert.ok(!JSON.stringify(await load("swieta", fakeApi(), "2027-01-01")).includes("Carnival"));
});

test("waluta kraju: znana, euro i nieznana", () => {
  assert.deepEqual([currencyOf("PT"), currencyOf("NO"), currencyOf("ZZ"), currencyOf(null)], ["EUR", "NOK", null, null]);
});

test("dwa zdania nie urywają się na skrócie", () => {
  assert.equal(firstSentences("W 2017 r. 505 tys. osób. Drugie. Trzecie."), "W 2017 r. 505 tys. osób. Drugie.");
});

test("zapytanie o kartę jest sprawdzane", () => {
  const ok = { zrodlo: "pogoda", miasto: "Rzym", data: "2027-01-04" };
  assert.ok(!("blad" in readCardRequest(ok)));
  assert.ok("blad" in readCardRequest({ ...ok, zrodlo: "inne" }));
  assert.ok("blad" in readCardRequest({ ...ok, miasto: " " }));
  assert.ok("blad" in readCardRequest({ ...ok, data: "jutro" }));
});

test("podsumowanie zna braki i nie dostaje danych brakującej karty", () => {
  const karty = [
    { id: "pogoda", stan: "ok", wartosc: "od 9 do 15°C", szczegoly: ["pochmurno"] },
    { id: "waluty", stan: "brak", powod: "NBP nie odpowiada" },
  ];
  const input = readSummaryRequest({ miasto: "Lizbona", data: "2027-01-04", karty });
  assert.deepEqual(input?.dane, ["Pogoda: od 9 do 15°C; pochmurno"]);
  assert.equal(missingSentence(input?.brak ?? []), "Zabrakło danych: Waluty, Święta, Wikipedia, Czas.");
  assert.equal(missingSentence([]), "");
});
