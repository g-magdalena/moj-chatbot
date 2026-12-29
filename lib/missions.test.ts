import assert from "node:assert/strict";
import { test } from "node:test";
import { type Research, readPages } from "./mission-research.ts";
import type { MissionResult } from "./mission-types.ts";
import { NO_DATA, readMissionRequest, runMission } from "./missions.ts";
import type { GenerateStructured } from "./structured.ts";

const page = (n: number) => ({ url: `https://strona${n}.pl/`, tytul: `Strona ${n}`, fragment: "" });
const answer = (value: unknown) => (async () => ({ ok: true, value })) as unknown as GenerateStructured;
const found = (...strony: ReturnType<typeof page>[]): Research => ({ ok: true, notatki: "", strony });
const pola = { firma1: "A", firma2: "B", firma3: "C", kryteria: "cena, języki" };

async function run(body: unknown, research: (task: string) => Research, generate: GenerateStructured) {
  const request = readMissionRequest(body);
  assert.ok("mission" in request);
  return runMission(request, { research: async (task) => research(task), generate });
}
const text = (wynik: MissionResult, tytul: string) => {
  const section = wynik.sekcje.find((item) => item.tytul === tytul);
  return section?.typ === "tekst" ? section.tekst : "";
};

test("źródła: tylko prawdziwe adresy http(s), bez powtórzeń", () => {
  const source = (url: string, title = "") => ({ sourceType: "url", url, title });
  assert.deepEqual(
    readPages([source("https://a.pl/x", "A"), source("https://a.pl/x"), source("javascript:alert(1)"), source("nic"), source("http://b.pl")]).map((p) => p.tytul),
    ["A", "b.pl"],
  );
});

test("formularz: komunikaty przy złych polach", () => {
  const message = (misja: string, values: unknown) => (readMissionRequest({ misja, pola: values }) as { message?: string }).message;
  assert.match(message("nieznana", {})!, /Nie ma takiej misji/);
  assert.match(message("raport", { temat: "  " })!, /Uzupełnij/);
  assert.match(message("raport", { temat: "x".repeat(201) })!, /200/);
  assert.match(message("porownanie", { ...pola, firma2: "a" })!, /różne/);
  assert.match(message("porownanie", { ...pola, kryteria: "cena" })!, /od 2 do 5/);
  assert.match(message("porownanie", { ...pola, kryteria: "a,b,c,d,e,f" })!, /od 2 do 5/);
  assert.equal(message("porownanie", pola), undefined);
});

test("raport: fakt bez prawdziwego źródła odpada, a sekcje są w kolejności", async () => {
  const outcome = await run({ misja: "raport", pola: { temat: "AI" } }, () => found(page(1), page(2)), answer({
    podsumowanie: "Tak [1].",
    fakty: [{ tekst: "Pierwszy [2]", zrodla: [2, 9] }, { tekst: "Zmyślony", zrodla: [9] }],
    nieUstalono: [],
    wnioski: ["Wniosek"],
  }));
  assert.ok(outcome.ok);
  assert.deepEqual(outcome.wynik.sekcje.map((s) => s.tytul), ["Podsumowanie", "Fakty", "Czego nie udało się ustalić", "Wnioski"]);
  const facts = outcome.wynik.sekcje[1];
  assert.deepEqual(facts.typ === "lista" && facts.punkty, [{ tekst: "Pierwszy", zrodla: [2] }]);
  assert.equal(outcome.wynik.uwagi.length, 1);
});

test("raport: puste wyszukiwanie nie uruchamia pisania", async () => {
  const outcome = await run({ misja: "raport", pola: { temat: "AI" } }, () => found(), async () => assert.fail("model nie powinien pisać"));
  assert.ok(outcome.ok && /nic nie zwróciło/.test(text(outcome.wynik, "Podsumowanie")));
});

test("porównanie: braki, wartości bez źródła i warunek rekomendacji", async () => {
  const cell = (firma: number, kryterium: number, wartosc: string, zrodla = [1]) => ({ firma, kryterium, wartosc, zrodla });
  const rekomendacja = { firma: 1, warunek: "Najlepszy wybór, jeśli zależy Ci na niskiej cenie.", uzasadnienie: "Jest najtańsza." };
  const cells = [cell(1, 1, "10 zł"), cell(2, 1, "20 zł"), cell(3, 1, "30 zł"), cell(1, 2, "5"), cell(2, 2, "brak wersji płatnej"), cell(3, 2, "7", [])];
  const search = (task: string): Research => (task.includes('"C"') ? { ok: false, message: "błąd" } : found(page(1)));

  const outcome = await run({ misja: "porownanie", pola }, search, answer({ komorki: cells, rekomendacja }));
  assert.ok(outcome.ok);
  const table = outcome.wynik.sekcje[0];
  assert.ok(table.typ === "tabela");
  assert.deepEqual(table.wiersze.map((row) => row.komorki.map((c) => c.tekst)), [["10 zł", "20 zł", NO_DATA], ["5", "brak wersji płatnej", NO_DATA]]);
  assert.equal(text(outcome.wynik, "Rekomendacja"), "A — najlepszy wybór, jeśli zależy Ci na niskiej cenie. Jest najtańsza.");
  assert.equal(outcome.wynik.zrodla.length, 1);
  assert.equal(outcome.wynik.uwagi.length, 1);

  // Wszystkie wyszukiwania się udały, ale zero i wartość bez źródła to nadal braki.
  const zero = cells.map((c) => (c.firma === 3 && c.kryterium === 1 ? { ...c, wartosc: "0" } : c));
  const all = await run({ misja: "porownanie", pola }, () => found(page(1)), answer({ komorki: zero, rekomendacja }));
  assert.ok(all.ok && all.wynik.sekcje[0].typ === "tabela");
  assert.deepEqual(all.wynik.sekcje[0].wiersze.map((row) => row.komorki[2].tekst), [NO_DATA, NO_DATA]);
  assert.match(all.wynik.uwagi[0], /bez źródła.*1/);

  const poor = await run({ misja: "porownanie", pola }, search, answer({ komorki: cells.slice(0, 3), rekomendacja }));
  assert.ok(poor.ok && /za dużo braków \(4 z 6\)/.test(text(poor.wynik, "Rekomendacja")));
  const none = await run({ misja: "porownanie", pola }, search, answer({ komorki: cells, rekomendacja: { ...rekomendacja, firma: 0 } }));
  assert.ok(none.ok && /Nie ma podstaw/.test(text(none.wynik, "Rekomendacja")));
  assert.deepEqual(await run({ misja: "porownanie", pola }, () => ({ ok: false, message: "błąd" }), answer({})), { ok: false, message: "błąd" });
});
