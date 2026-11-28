// Testy własnych narzędzi i etykiet na danych lokalnych. Nie wywołują modelu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { usedToolNames } from "./tool-labels.ts";
import { getCurrentTime } from "./tools.ts";

test("aktualnyCzas: data, dzień tygodnia i godzina w strefie Europe/Warsaw", () => {
  // 28.11.2026, 13:27 UTC = 14:27 w Polsce (czas zimowy, UTC+1).
  const result = getCurrentTime(new Date("2026-11-28T13:27:00Z"));
  assert.deepEqual(result, {
    data: "2026-11-28",
    dzienTygodnia: "sobota",
    godzina: "14:27",
    strefaCzasowa: "Europe/Warsaw",
  });
});

test("aktualnyCzas: po północy w Polsce jest już następny dzień", () => {
  // 23:30 UTC 31 grudnia = 00:30 1 stycznia w Polsce.
  const result = getCurrentTime(new Date("2026-12-31T23:30:00Z"));
  assert.equal(result.data, "2027-01-01");
  assert.equal(result.dzienTygodnia, "piątek");
});

test("etykiety: kolejność użycia, bez powtórzeń, wyszukiwanie rozpoznane po źródłach", () => {
  const parts = [
    { type: "step-start" },
    { type: "tool-aktualnyCzas" },
    { type: "text" },
    { type: "source-url" },
    { type: "source-url" },
    { type: "tool-aktualnyCzas" },
  ];
  assert.deepEqual(usedToolNames(parts), ["aktualnyCzas", "web_search"]);
});

test("etykiety: odpowiedź bez narzędzi nie ma etykiet", () => {
  assert.deepEqual(usedToolNames([{ type: "step-start" }, { type: "text" }]), []);
});
