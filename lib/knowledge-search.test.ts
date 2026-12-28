import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { partialFindings } from "./agent-steps.ts";
import { MIN_SIMILARITY, createKnowledgeTool, searchKnowledge } from "./knowledge-search.ts";
import { type Fragment, citedFragments } from "./knowledge-sources.ts";
import { buildSystemPrompt } from "./studio-nova.ts";

const start: Fragment = { tytul: "Cennik 2026", tresc: "Pakiet Start kosztuje 490 zł netto.", podobienstwo: 0.62 };
const trial: Fragment = { tytul: "FAQ", tresc: "Pakiet Start można testować 14 dni.", podobienstwo: 0.48 };
const answer = (text: string, fragmenty: Fragment[] = [start, trial]) => [
  { type: "tool-searchKnowledge", output: { fragmenty } },
  { type: "text", text },
];

test("wyszukiwanie: embedding pytania idzie do match_chunks, a słabe fragmenty odpadają", async () => {
  let sent: { url: string; body: Record<string, unknown> } | undefined;
  const db = createClient("https://test.supabase.co", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        sent = { url: String(input), body: JSON.parse(String(init?.body)) };
        return new Response(
          JSON.stringify([
            { id: 1, document_id: 1, title: "Cennik 2026", content: "Start", similarity: 0.61234 },
            { id: 2, document_id: 1, title: "Cennik 2026", content: "Obok", similarity: MIN_SIMILARITY - 0.01 },
          ]),
        );
      },
    },
  });
  const asked: string[][] = [];
  const found = await searchKnowledge(db, async (texts) => (asked.push(texts), [[0.1, 0.2]]), "Ile kosztuje Start?");

  assert.deepEqual(asked, [["Ile kosztuje Start?"]]);
  assert.match(sent!.url, /\/rpc\/match_chunks$/);
  assert.deepEqual(sent!.body, { query_embedding: "[0.1,0.2]", match_count: 3 });
  assert.deepEqual(found, [{ tytul: "Cennik 2026", tresc: "Start", podobienstwo: 0.612 }]);
});

const run = (search: Parameters<typeof createKnowledgeTool>[0]) =>
  (createKnowledgeTool(search).execute as unknown as (i: object, o: object) => Promise<Record<string, unknown>>)({ pytanie: "x" }, {});

test("narzędzie: brak fragmentów i awaria bazy to dwa różne komunikaty", async () => {
  assert.match(String((await run(async () => [])).komunikat), /nie ma fragmentu/);
  const failed = await run(async () => {
    throw new Error("baza");
  });
  assert.match(String(failed.blad), /nie odpowiada/);
  assert.equal(failed.fragmenty, undefined);
});

test("źródła: tylko fragmenty z zacytowanego dokumentu", () => {
  assert.deepEqual(citedFragments(answer("490 zł netto.\n\n📎 Źródło: Cennik 2026")), [start]);
  assert.deepEqual(citedFragments(answer("Tak.\n\n**📎 Źródło:** FAQ, Cennik 2026")), [start, trial]);
});

test("źródła: odmowa i odpowiedź bez cytatu nie pokazują fragmentów", () => {
  assert.deepEqual(citedFragments(answer("Nie mam tej informacji w bazie wiedzy.")), []);
  assert.deepEqual(citedFragments(answer("Źródło: Cennik 2026", [])), []);
});

test("źródła: ten sam fragment z dwóch wyszukiwań jest pokazany raz", () => {
  const parts = [...answer("", [{ ...start, podobienstwo: 0.4 }]), ...answer("📎 Źródło: Cennik 2026", [start])];
  assert.deepEqual(citedFragments(parts), [start]);
});

test("wynik częściowy podaje fragment i dokument", () => {
  assert.deepEqual(partialFindings(answer("", [start])), ["Baza wiedzy: „Pakiet Start kosztuje 490 zł netto.” (Cennik 2026)"]);
});

test("instrukcja: źródło, odmowa i brak internetu przy pytaniach o firmę", () => {
  const prompt = buildSystemPrompt("sobota");
  assert.match(prompt, /„📎 Źródło: \[tytuł dokumentu\]”/);
  assert.match(prompt, /„Nie mam tej informacji w bazie wiedzy”/);
  assert.match(prompt, /ani z internetu/);
});
