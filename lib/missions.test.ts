import assert from "node:assert/strict";
import { test } from "node:test";
import type { SearchKnowledge } from "./knowledge-search.ts";
import { type CheckFacts, type Fact, readFacts } from "./mission-facts.ts";
import { type Research, readPages } from "./mission-research.ts";
import type { MissionResult } from "./mission-types.ts";
import { NO_DATA, missionList, readMissionRequest, runMission } from "./missions.ts";
import { EMPTY_PROFILE } from "./profile.ts";
import type { GenerateStructured } from "./structured.ts";

const page = (n: number) => ({ url: `https://strona${n}.pl/`, tytul: `Strona ${n}`, fragment: "" });
// Rekomendację pisze osobne wywołanie, więc atrapa rozpoznaje je po nazwie.
const answer = (value: Record<string, unknown>) =>
  (async ({ name }: { name: string }) => ({ ok: true, value: name === "misja_rekomendacja" ? value.rekomendacja : value })) as unknown as GenerateStructured;
const found = (...strony: ReturnType<typeof page>[]): Research => ({ ok: true, notatki: "", strony });
const pola = { firma1: "A", firma2: "B", firma3: "C", kryteria: "cena, języki" };

const noSearch: SearchKnowledge = async () => assert.fail("ta misja nie czyta bazy wiedzy");

async function run(
  body: unknown,
  research: (task: string) => Research,
  generate: GenerateStructured,
  search = noSearch,
  profile = async () => EMPTY_PROFILE,
  check: CheckFacts = async () => ({ ok: true, fakty: [] }),
) {
  const request = readMissionRequest(body);
  assert.ok("mission" in request);
  return runMission(request, { research: async (task) => research(task), generate, search, profile, check });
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
  assert.deepEqual(facts.typ === "lista" && facts.punkty, [{ tekst: "Pierwszy", zrodla: [1] }]);
  // Zostaje tylko użyta strona, z nowym numerem.
  assert.deepEqual(outcome.wynik.zrodla, [{ numer: 1, url: "https://strona2.pl/", tytul: "Strona 2" }]);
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

test("rekomendacja: model widzi tylko tabelę, a jego błąd nie kasuje tabeli", async () => {
  const komorki = [1, 2, 3].flatMap((firma) => [1, 2].map((kryterium) => ({ firma, kryterium, wartosc: "5", zrodla: [1] })));
  let prompt = "";
  const generate = (async (request: { name: string; prompt: string }) => {
    if (request.name !== "misja_rekomendacja") return { ok: true, value: { komorki } };
    prompt = request.prompt;
    return { ok: false, message: "Za dużo zapytań." };
  }) as unknown as GenerateStructured;
  const outcome = await run({ misja: "porownanie", pola }, () => ({ ok: true, notatki: "TAJNE NOTATKI", strony: [page(1)] }), generate);
  assert.ok(outcome.ok && outcome.wynik.sekcje[0].typ === "tabela");
  assert.match(text(outcome.wynik, "Rekomendacja"), /Nie udało się/);
  assert.ok(prompt.includes('"cena": "5"') && !/TAJNE|strona1/.test(prompt));
});

const cennik = [
  { tytul: "Cennik", tresc: "Pakiet Start kosztuje 490 zł netto miesięcznie.", podobienstwo: 0.6 },
  { tytul: "FAQ", tresc: "Wdrożenie trwa 5 dni roboczych.", podobienstwo: 0.5 },
];
const oferta = {
  wystarczy: true,
  doUzupelnienia: [],
  potrzeby: ["Jeden agent"],
  pakiet: { nazwa: "Pakiet Start", uzasadnienie: "Wystarczy jeden agent.", zrodla: [1, 2] },
  pytania: [
    { pytanie: "Ile trwa wdrożenie?", odpowiedz: "5 dni roboczych", zrodla: [2] },
    { pytanie: "Czy działa z Allegro?", odpowiedz: "Tak", zrodla: [] },
  ],
  szkic: "Dzień dobry, Start kosztuje 490 zł netto.",
  uzytePreferencje: [] as string[],
};
const zapytanie = { misja: "oferta", pola: { zapytanie: "Mam sklep.\nIle kosztuje agent i ile trwa wdrożenie?" } };
const noWeb = () => assert.fail("oferta nie korzysta z internetu");

test("oferta: pakiet i odpowiedzi mają źródła, a reszta to brak danych", async () => {
  const outcome = await run(zapytanie, noWeb, answer(oferta), async () => cennik);
  assert.ok(outcome.ok);
  const [, pakiet, pytania, szkic] = outcome.wynik.sekcje;
  assert.deepEqual(pakiet.typ === "lista" && pakiet.punkty, [{ tekst: "Start: Wystarczy jeden agent.", zrodla: [1] }]);
  assert.deepEqual(pytania.typ === "tabela" && pytania.wiersze.map((row) => row.komorki[0]), [
    { tekst: "5 dni roboczych", zrodla: [2] },
    { tekst: NO_DATA, zrodla: [] },
  ]);
  assert.match(szkic.typ === "szkic" ? szkic.tekst : "", /Zespół obsługi$/);
  assert.deepEqual(outcome.wynik.zrodla.map((source) => source.tytul), ["Cennik", "FAQ"]);
  assert.equal(outcome.wynik.uwagi.length, 1);
});

test("oferta: zmyślony pakiet i obca kwota dają ostrzeżenia", async () => {
  const fake = { ...oferta, pytania: [], pakiet: { ...oferta.pakiet, nazwa: "Premium" }, szkic: "Premium za 99 zł." };
  const outcome = await run(zapytanie, noWeb, answer(fake), async () => cennik);
  assert.ok(outcome.ok && outcome.wynik.uwagi.length === 2);
  assert.deepEqual(outcome.wynik.sekcje[1].typ === "lista" && outcome.wynik.sekcje[1].punkty, [{ tekst: NO_DATA, zrodla: [] }]);
});

test("oferta: za mało danych, pusta baza i awaria bazy", async () => {
  const never = (async () => assert.fail("model nie powinien działać")) as unknown as GenerateStructured;
  const short = await run({ misja: "oferta", pola: { zapytanie: "zrób to" } }, noWeb, never);
  assert.ok(short.ok && /Uzupełnij/.test(text(short.wynik, "Potrzebuję więcej danych")));
  const offTopic = await run(zapytanie, noWeb, answer({ ...oferta, wystarczy: false, doUzupelnienia: ["Liczba agentów"] }), async () => cennik);
  assert.ok(offTopic.ok && offTopic.wynik.sekcje.length === 2 && !JSON.stringify(offTopic.wynik).includes("490"));
  const empty = await run(zapytanie, noWeb, never, async () => []);
  assert.ok(empty.ok && /brak danych/.test(text(empty.wynik, "Dobrany pakiet")));
  const broken = await run(zapytanie, noWeb, never, async () => Promise.reject(new Error("baza")));
  assert.ok(!broken.ok && /Baza wiedzy nie odpowiada/.test(broken.message));
});

const list = (wynik: MissionResult, tytul: string) => {
  const section = wynik.sekcje.find((item) => item.tytul === tytul);
  return section?.typ === "lista" ? section.punkty : [];
};
const fact = (narzedzie: string, tekst: string, ok = true): Fact => ({ narzedzie, zrodlo: "Źródło", tekst, ok });

test("oferta: baza wiedzy, pamięć i narzędzia w jednym wyniku", async () => {
  const fakty = [fact("kalkulator", "490 × 12 = 5880"), fact("waluty", "Serwis nie odpowiada.", false), fact("swieta", "2027-01-06 (środa) Święto Trzech Króli")];
  let prompt = "";
  const generate = (async (request: { prompt: string }) => {
    prompt = request.prompt;
    return {
      ok: true,
      value: {
        ...oferta,
        pytania: [{ pytanie: "Czy możemy porozmawiać 6 stycznia?", odpowiedz: "To dzień wolny", zrodla: [4] }],
        szkic: "Dzień dobry, Start kosztuje 490 zł netto, a za rok 5 880 zł netto.\n\nZespół obsługi",
        uzytePreferencje: ["styl odpowiedzi", "zmyślona"],
      },
    };
  }) as unknown as GenerateStructured;
  const profile = async () => ({ name: "Ada", preferences: { "styl odpowiedzi": "krótko", miasto: "Toruń" } });
  const outcome = await run(zapytanie, noWeb, generate, async () => cennik, profile, async (text, fragments) => {
    assert.ok(text.includes("Mam sklep") && fragments.length === 2);
    return { ok: true, fakty };
  });
  assert.ok(outcome.ok);
  const { wynik } = outcome;
  // Kwota z kalkulatora jest znana, więc nie ma ostrzeżenia. Nieudane narzędzie nie jest źródłem.
  assert.deepEqual(wynik.uwagi, []);
  assert.deepEqual(wynik.zrodla.map((source) => source.cytat), [cennik[0].tresc, fakty[2].tekst, fakty[0].tekst]);
  assert.ok(prompt.includes("5880") && !prompt.includes("Serwis nie odpowiada"));
  const szkic = wynik.sekcje.find((item) => item.typ === "szkic");
  assert.ok(szkic?.typ === "szkic" && szkic.tekst.endsWith("netto.\n\nAda\nZespół obsługi"));
  const used = list(wynik, "Z czego skorzystał agent").map((item) => item.tekst).join("\n");
  assert.match(used, /przeczytane fragmenty: 2, dokumenty: Cennik, FAQ/);
  assert.match(used, /podpis: Ada; styl: styl odpowiedzi \(krótko\)/);
  assert.ok(!/zmyślona|Toruń/.test(used) && used.includes("490 × 12 = 5880"));
});

test("oferta: awaria pamięci i narzędzi nie zatrzymuje szkicu", async () => {
  const outcome = await run(zapytanie, noWeb, answer({ ...oferta, pytania: [] }), async () => cennik, async () => Promise.reject(new Error("baza")), async () => ({ ok: false, message: "Za długo." }));
  assert.ok(outcome.ok && outcome.wynik.uwagi.length === 2);
  assert.match(outcome.wynik.uwagi.join(" "), /profilu.*nie użył narzędzi/);
});

test("fakty: czytelne wyniki, bez powtórzeń i bez NIP, którego nie ma w zapytaniu", () => {
  const swieta = { kraj: "PL", rok: 2027, miesiac: 1, liczba: 1, swieta: [{ data: "2027-01-06", nazwa: "Trzech Króli", nazwaAng: null, dzienTygodnia: "środa" }], pobrano: "", zrodlo: "Nager.Date" };
  const company = { nip: "5213017228", wWykazie: false, komunikat: "Nie ma w wykazie.", pobrano: "", zrodlo: "VAT" };
  const results = [
    { toolName: "swieta", input: {}, output: swieta },
    { toolName: "swieta", input: {}, output: swieta },
    { toolName: "sprawdzFirme", input: { nip: "521-301-72-28" }, output: company },
    { toolName: "kalkulator", input: {}, output: { blad: "Nie można dzielić przez zero." } },
  ];
  assert.deepEqual(readFacts(results, "Nasz NIP to 521 301 72 28.").map((item) => [item.narzedzie, item.ok]), [["swieta", true], ["sprawdzFirme", true], ["kalkulator", false]]);
  const other = readFacts(results, "Bez numeru.");
  assert.equal(other.length, 2);
  assert.equal(other[0].tekst, "Dni wolne, kraj PL, 01.2027: 2027-01-06 (środa) Trzech Króli.");
});

test("nowe konto bez cennika: komunikat nie każe robić tego, czego ta osoba nie może", async () => {
  const outcome = await run(zapytanie, noWeb, async () => assert.fail("model nie powinien działać"), async () => []);
  assert.ok(outcome.ok && /Dokumenty dodaje administrator/.test(text(outcome.wynik, "Dobrany pakiet")));
  const example = missionList().find((item) => item.id === "oferta")!.pola[0];
  assert.ok(example.przyklad && example.przyklad.length <= example.maks);
});
