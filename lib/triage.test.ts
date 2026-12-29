import assert from "node:assert/strict";
import { test } from "node:test";
import { runTriage } from "./agent-triage.ts";
import type { GenerateStructured } from "./structured.ts";
import { type TriageFields, buildCard, countPriorities, readTriageRequest, splitMails } from "./triage.ts";

const fields = (change: Partial<TriageFields> = {}): TriageFields => ({
  nadawca: "Model",
  temat: "Model",
  kategoria: "inne",
  priorytet: "średni",
  uzasadnienie: "Bo tak.",
  szkic: "Dzień dobry,\nsprawdzimy.\nZespół obsługi",
  uzyteFragmenty: [],
  ...change,
});
const price = { tytul: "Cennik 2026", tresc: "Pakiet Start kosztuje 490 zł netto.", podobienstwo: 0.6 };

test("maile dzieli linia z trzema myślnikami, a myślniki w treści nie", () => {
  const mails = splitMails("Od: Ada <ada@test.pl>\r\nTemat: Cena --- pytanie\r\nIle?\r\n --- \r\n\r\n---\nBez nagłówków");
  assert.equal(mails.length, 2);
  assert.deepEqual([mails[0].nadawca, mails[0].temat], ["Ada", "Cena --- pytanie"]);
  assert.deepEqual([mails[1].nadawca, mails[1].tekst], ["", "Bez nagłówków"]);
});

test("zapytanie: puste i ponad 10 maili dostają komunikat", () => {
  for (const bad of [null, {}, { maile: " \n---\n" }, { maile: 5 }]) assert.ok("message" in readTriageRequest(bad));
  assert.ok("mails" in readTriageRequest({ maile: Array(10).fill("mail").join("\n---\n") }));
  assert.match((readTriageRequest({ maile: Array(11).fill("mail").join("\n---\n") }) as { message: string }).message, /11/);
});

test("źródło pochodzi z wyszukiwania, a obca kwota daje ostrzeżenie", () => {
  const [mail] = splitMails("Od: Jan\nTemat: Start\nZapłaciłem 240 zł. Ile kosztuje Start?");
  const card = (change: Partial<TriageFields>) => {
    const result = buildCard(1, mail, fields(change), [price]);
    assert.ok(result.ok);
    return result;
  };
  const good = card({ szkic: "Start kosztuje 490 zł, a wpłatę 240 zł sprawdzimy.", uzyteFragmenty: [1, 7] });
  assert.deepEqual([good.zrodla, good.uwagi], [["Cennik 2026"], []]);
  assert.match(good.szkic, /Zespół obsługi$/);
  assert.equal(card({ szkic: "Start kosztuje 1 200 zł.", uzyteFragmenty: [1] }).uwagi.length, 1);
  assert.equal(card({ szkic: "Start kosztuje 490 zł." }).uwagi.length, 1);
});

test("triage: błąd jednego maila nie psuje reszty, a kolejność idzie od najpilniejszego", async () => {
  const mails = splitMails(["Od: Niski", "Od: Błąd", "Od: Wysoki1", "Od: Wyjątek", "Od: Wysoki2", "x".repeat(4001)].join("\n---\n"));
  const generate = (async ({ prompt }: { prompt: string }) => {
    if (prompt.includes("Błąd")) return { ok: false, message: "Model odmówił." };
    if (prompt.includes("Wyjątek")) throw new Error("test");
    return { ok: true, value: fields({ priorytet: prompt.includes("Wysoki") ? "wysoki" : "niski" }) };
  }) as unknown as GenerateStructured;

  const cards = await runTriage(mails, { generate, search: async () => Promise.reject(new Error("baza")) });

  assert.deepEqual(cards.map((card) => card.nadawca), ["Wysoki1", "Wysoki2", "Niski", "Błąd", "Wyjątek", "Mail 6"]);
  assert.deepEqual(countPriorities(cards), { wysoki: 2, średni: 0, niski: 1, bledy: 3 });
  assert.ok(cards[0].ok && /Baza wiedzy nie odpowiedziała/.test(cards[0].uwagi[0]));
});
