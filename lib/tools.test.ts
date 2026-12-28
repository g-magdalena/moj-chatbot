// Testy narzędzia „czas”, diagnostyki i etykiet na danych lokalnych. Nie wywołują modelu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { getTimeInZone } from "./time.ts";
import { usedToolNames } from "./tool-labels.ts";
import { diagnose } from "./tools.ts";

const WINTER = new Date("2026-11-28T13:27:00Z"); // 14:27 w Polsce (UTC+1)
const SUMMER = new Date("2026-07-15T10:00:00Z"); // 12:00 w Polsce (UTC+2)

test("czas: bez strefy zwraca czas w Polsce", () => {
  const result = getTimeInZone({}, WINTER);

  assert.ok(!("blad" in result));
  assert.equal(result.strefaCzasowa, "Europe/Warsaw");
  assert.equal(result.data, "2026-11-28");
  assert.equal(result.dzienTygodnia, "sobota");
  assert.equal(result.godzina, "14:27");
  assert.equal(result.roznicaWzgledemPolski, "ta sama godzina co w Polsce");
});

test("czas: Lizbona jest godzinę wcześniej niż Polska", () => {
  const result = getTimeInZone({ strefa: "Europe/Lisbon" }, WINTER);

  assert.ok(!("blad" in result));
  assert.equal(result.godzina, "13:27");
  assert.equal(result.przesuniecieUTC, "UTC+00:00");
  assert.equal(result.roznicaGodzin, -1);
  assert.equal(result.roznicaWzgledemPolski, "1 h wcześniej niż w Polsce");
});

test("czas: Nowy Jork latem jest 6 h wcześniej, Tokio zimą 8 h później", () => {
  const ny = getTimeInZone({ strefa: "America/New_York" }, SUMMER);
  const tokyo = getTimeInZone({ strefa: "Asia/Tokyo" }, WINTER);

  assert.ok(!("blad" in ny) && ny.roznicaGodzin === -6);
  assert.ok(!("blad" in tokyo) && tokyo.roznicaGodzin === 8);
});

test("czas: po północy w danej strefie jest już następny dzień", () => {
  const result = getTimeInZone({ strefa: "Europe/Warsaw" }, new Date("2026-12-31T23:30:00Z"));

  assert.ok(!("blad" in result));
  assert.equal(result.data, "2027-01-01");
  assert.equal(result.dzienTygodnia, "piątek");
});

test("czas: nieznana strefa daje czytelny komunikat", () => {
  const result = getTimeInZone({ strefa: "Europe/Atlantyda" }, WINTER);

  assert.ok("blad" in result && result.blad.includes("Nieznana strefa czasowa"));
});

test("diagnostyka: pokazuje tylko tak/nie dla zmiennych, nigdy ich wartości", () => {
  const env = { OPENROUTER_API_KEY: "sk-or-TAJNE", OPENROUTER_MODEL: "google/gemini-3.8-flash", NEXT_PUBLIC_SUPABASE_URL: "https://tajny-adres.test" };

  const result = diagnose({ modelId: "google/gemini-3.8-flash", toolNames: ["pogoda", "waluty"], stepLimit: 5 }, env, WINTER);

  assert.deepEqual(result.zmienneUstawione, {
    OPENROUTER_API_KEY: "tak",
    OPENROUTER_MODEL: "tak",
    NEXT_PUBLIC_SUPABASE_URL: "tak",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "nie",
  });
  assert.equal(result.gotowe, false);
  assert.equal(result.podsumowanie, "Brakuje ustawień: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  assert.equal(result.limitKrokow, 5);
  assert.equal(result.liczbaNarzedzi, 2);
  const text = JSON.stringify(result);
  assert.ok(!text.includes("sk-or-TAJNE") && !text.includes("https://tajny-adres.test"), "wartości sekretów nie trafiają do wyniku");
});

test("etykiety: kolejność użycia, bez powtórzeń, wyszukiwanie rozpoznane po źródłach", () => {
  const parts = [
    { type: "step-start" },
    { type: "tool-czas" },
    { type: "text" },
    { type: "source-url" },
    { type: "source-url" },
    { type: "tool-czas" },
    { type: "tool-waluty" },
  ];

  assert.deepEqual(usedToolNames(parts), ["czas", "web_search", "waluty"]);
});

test("etykiety: odpowiedź bez narzędzi nie ma etykiet", () => {
  assert.deepEqual(usedToolNames([{ type: "step-start" }, { type: "text" }]), []);
});
