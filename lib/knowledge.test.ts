import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { MAX_CHUNK, checkDocument, chunksLabel, splitIntoChunks } from "./chunks.ts";
import { EMBEDDING_SIZE, EmbeddingSizeError, assertEmbeddings } from "./embeddings.ts";
import { importDocument, listDocuments } from "./knowledge.ts";
import type { ImportEvent } from "./knowledge-types.ts";

test("jeden akapit to jeden fragment, także krótki i z końcami linii Windows", () => {
  assert.deepEqual(splitIntoChunks("Start: 490 zł.\r\n\r\nZespół.\n  \n\nPierwsza linia\ndruga linia\n"), [
    "Start: 490 zł.",
    "Zespół.",
    "Pierwsza linia\ndruga linia",
  ]);
});

test("długi akapit jest cięty na granicy zdania, bez utraty tekstu", () => {
  const text = Array.from({ length: 40 }, (_, i) => `To jest zdanie numer ${i} o pakiecie Start.`).join(" ");
  const chunks = splitIntoChunks(text);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= MAX_CHUNK && chunk.endsWith(".")));
  assert.equal(chunks.join(" "), text);
});

test("zdanie dłuższe niż limit i tekst bez spacji też się mieszczą", () => {
  assert.ok(splitIntoChunks("słowo ".repeat(400)).every((chunk) => chunk.length <= MAX_CHUNK));
  assert.deepEqual(splitIntoChunks("x".repeat(MAX_CHUNK * 2 + 1)).map((chunk) => chunk.length), [MAX_CHUNK, MAX_CHUNK, 1]);
});

test("formularz: braki i limity dają komunikat, tytuł jest czyszczony", () => {
  const message = (body: unknown) => (checkDocument(body) as { message?: string }).message ?? "";
  assert.match(message(null), /tytuł/);
  assert.match(message({ title: "  ", content: "a" }), /tytuł/);
  assert.match(message({ title: "FAQ", content: " \n" }), /treść/);
  assert.match(message({ title: "FAQ", content: "x".repeat(20_001) }), /limit to 20000/);
  assert.match(message({ title: "FAQ", content: "a\n\n".repeat(300) }), /300 akapitów/);
  assert.deepEqual(checkDocument({ title: " Cennik  2026 ", content: "a" }), { document: { title: "Cennik 2026", content: "a" } });
});

test("odmiana słowa fragment", () => {
  assert.deepEqual([1, 3, 5, 22].map(chunksLabel), ["1 fragment", "3 fragmenty", "5 fragmentów", "22 fragmenty"]);
});

test("zła długość albo liczba embeddingów jest wykrywana", () => {
  assert.doesNotThrow(() => assertEmbeddings([new Array(EMBEDDING_SIZE).fill(0)], 1));
  assert.throws(() => assertEmbeddings([[1, 2, 3]], 1), EmbeddingSizeError);
  assert.throws(() => assertEmbeddings([], 1), /zamiast 1/);
});

// Prawdziwa biblioteka Supabase z tabelami w pamięci. `failOn` psuje wybrany zapis.
type Row = Record<string, unknown> & { id: number };
function fakeDb(failOn?: (method: string, table: string, call: number) => boolean) {
  const tables: Record<string, Row[]> = { documents: [], chunks: [] };
  let nextId = 0;
  let calls = 0;
  const db = createClient("https://test.supabase.co", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split("/").pop()!;
        const method = init?.method ?? "GET";
        if (failOn?.(method, table, ++calls)) return new Response(JSON.stringify({ message: "awaria" }), { status: 400 });
        if (method === "POST") {
          const rows = [JSON.parse(String(init?.body))].flat().map((row) => ({ id: ++nextId, created_at: "2026-12-28", ...row }));
          tables[table].push(...rows);
          return new Response(JSON.stringify(rows[0]), { status: 201 });
        }
        if (method === "DELETE") {
          const ids = url.searchParams.get("id")!.replace(/^in\.\(|\)$/g, "").split(",").map(Number);
          tables.documents = tables.documents.filter((row) => !ids.includes(row.id));
          tables.chunks = tables.chunks.filter((row) => !ids.includes(row.document_id as number));
          return new Response(JSON.stringify(ids.map((id) => ({ id }))));
        }
        return new Response(
          JSON.stringify(
            tables.documents.map((row) => ({ ...row, chunks: [{ count: tables.chunks.filter((c) => c.document_id === row.id).length }] })),
          ),
        );
      },
    },
  });
  return { db, tables };
}

const embed = async (texts: string[]) => texts.map((_, i) => new Array(EMBEDDING_SIZE).fill(i));
const events = async (db: ReturnType<typeof fakeDb>["db"], input: Parameters<typeof importDocument>[2], embedder = embed) => {
  const seen: ImportEvent[] = [];
  await importDocument(db, embedder, input, (event) => seen.push(event));
  return seen;
};
const cennik = { title: "Cennik 2026", content: "Start: 490 zł.\n\nZespół: 1290 zł.", replace: false };

test("import zapisuje dokument i fragmenty z embeddingami, a etapy idą po kolei", async () => {
  const { db, tables } = fakeDb();
  assert.deepEqual(await events(db, cennik), [
    { type: "etap", stage: "dziele" },
    { type: "etap", stage: "embeddingi" },
    { type: "etap", stage: "zapisuje" },
    { type: "zapisano", title: "Cennik 2026", chunkCount: 2 },
  ]);
  assert.deepEqual(tables.chunks.map((c) => [c.document_id, c.chunk_index, c.content]), [
    [1, 0, "Start: 490 zł."],
    [1, 1, "Zespół: 1290 zł."],
  ]);
  assert.equal(JSON.parse(tables.chunks[1].embedding as string).length, EMBEDDING_SIZE);
  assert.equal((await listDocuments(db))[0].chunkCount, 2);
});

test("ten sam tytuł: bez zgody nic się nie zmienia, ze zgodą zostaje tylko nowa wersja", async () => {
  const { db, tables } = fakeDb();
  await events(db, cennik);
  const changed = { ...cennik, title: "cennik 2026", content: "Start: 540 zł." };

  assert.equal((await events(db, changed)).at(-1)?.type, "istnieje");
  assert.equal(tables.chunks.length, 2);

  assert.equal((await events(db, { ...changed, replace: true })).at(-1)?.type, "zapisano");
  assert.equal(tables.documents.length, 1);
  assert.deepEqual(tables.chunks.map((c) => c.content), ["Start: 540 zł."]);
});

test("awaria embeddingów: nic nie trafia do bazy, a stara wersja zostaje", async () => {
  const { db, tables } = fakeDb();
  await events(db, cennik);
  const last = (
    await events(db, { ...cennik, content: "Nowa.", replace: true }, async () => {
      throw new Error("model");
    })
  ).at(-1);
  assert.ok(last?.type === "blad" && last.stage === "embeddingi" && /Nic nie zostało zapisane/.test(last.message));
  assert.deepEqual([tables.documents.length, tables.chunks.length], [1, 2]);
});

test("awaria zapisu fragmentów: niedokończony dokument znika", async () => {
  const { db, tables } = fakeDb((method, table) => method === "POST" && table === "chunks");
  const last = (await events(db, cennik)).at(-1);
  assert.ok(last?.type === "blad" && last.stage === "zapisuje");
  assert.equal(tables.documents.length, 0);
});
