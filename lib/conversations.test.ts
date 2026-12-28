import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { readConversationId, textForStorage, titleFrom } from "./conversation-text.ts";
import { latestConversationId, listConversations, loadConversation, saveExchange } from "./conversations.ts";

type Call = { method: string; path: string; query: URLSearchParams; body: unknown };

// Prawdziwa biblioteka Supabase z podstawionym połączeniem: widać dokładnie, o co pyta bazę.
function fakeDb(answer: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  const db = createClient("https://test.supabase.co", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const call = {
          method: init?.method ?? "GET",
          path: url.pathname.replace("/rest/v1/", ""),
          query: url.searchParams,
          body: init?.body ? JSON.parse(String(init.body)) : null,
        };
        calls.push(call);
        const { status = 200, body } = answer(call);
        return new Response(body === null ? null : JSON.stringify(body), { status });
      },
    },
  });
  return { db, calls };
}

test("pierwsza wymiana tworzy rozmowę i zapisuje obie wiadomości naraz, w kolejności", async () => {
  const { db, calls } = fakeDb(({ path }) => ({ status: 201, body: path === "conversations" ? { id: 5 } : null }));

  const id = await saveExchange(db, { conversationId: null, question: "Cześć", answer: "Dzień dobry" });

  assert.equal(id, 5);
  assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), ["POST conversations", "POST messages"]);
  assert.deepEqual(calls[0].body, { title: "Cześć" });
  assert.deepEqual(calls[1].body, [
    { conversation_id: 5, role: "user", content: "Cześć" },
    { conversation_id: 5, role: "assistant", content: "Dzień dobry" },
  ]);
});

test("kolejna wymiana nie tworzy nowej rozmowy", async () => {
  const { db, calls } = fakeDb(() => ({ status: 201, body: null }));

  assert.equal(await saveExchange(db, { conversationId: 3, question: "a", answer: "b" }), 3);
  assert.deepEqual(calls.map((call) => call.path), ["messages"]);
});

test("nieudany zapis usuwa świeżo utworzoną, pustą rozmowę, ale nigdy istniejącej", async () => {
  const failing = () =>
    fakeDb(({ method, path }) => {
      if (method === "DELETE") return { status: 204, body: null };
      return path === "conversations" ? { status: 201, body: { id: 5 } } : { status: 400, body: { message: "zły wiersz" } };
    });
  const fresh = failing();
  await assert.rejects(saveExchange(fresh.db, { conversationId: null, question: "a", answer: "b" }));
  const removed = fresh.calls.filter((call) => call.method === "DELETE");
  assert.deepEqual(removed.map((call) => call.query.get("id")), ["eq.5"]);

  const existing = failing();
  await assert.rejects(saveExchange(existing.db, { conversationId: 3, question: "a", answer: "b" }));
  assert.ok(existing.calls.every((call) => call.method !== "DELETE"));
});

test("odczyt pyta tylko o wybraną rozmowę i zwraca wiadomości od najstarszej", async () => {
  const { db, calls } = fakeDb(({ path }) => ({
    body:
      path === "conversations"
        ? [{ id: 5, title: "Lizbona" }]
        : [
            { id: 12, role: "assistant", content: "B" },
            { id: 11, role: "user", content: "A" },
          ],
  }));

  const conversation = await loadConversation(db, 5);

  assert.deepEqual(conversation?.messages.map((message) => message.content), ["A", "B"]);
  assert.equal(calls[1].query.get("conversation_id"), "eq.5");
});

test("brak rozmów: ostatnia to null, lista jest pusta", async () => {
  const { db } = fakeDb(() => ({ body: [] }));
  assert.equal(await latestConversationId(db), null);
  assert.deepEqual(await listConversations(db), []);
});

test("lista: najnowsze na górze, z liczbą wiadomości", async () => {
  const { db, calls } = fakeDb(() => ({
    body: [{ id: 2, title: null, created_at: "2026-12-28T14:00:00Z", messages: [{ count: 4 }] }],
  }));

  const [first] = await listConversations(db);

  assert.equal(calls[0].query.get("order"), "id.desc");
  assert.deepEqual(first, { id: 2, title: "Rozmowa bez tytułu", createdAt: "2026-12-28T14:00:00Z", messageCount: 4 });
});

test("do bazy trafia tekst, a obraz zamienia się w dopisek", () => {
  const parts = [
    { type: "file", url: "data:image/png;base64,AAAA" },
    { type: "text", text: "Co to jest?" },
    { type: "tool-wygenerujObraz", output: { ok: true, image: "data:image/png;base64,BBBB" } },
    { type: "tool-wygenerujObraz", output: { ok: false, blad: "x" } },
  ];
  assert.equal(textForStorage(parts), "[obraz]\n\nCo to jest?\n\n[obraz]");
});

test("tytuł: jedna linia, skrócony, bez dopisku o obrazie", () => {
  assert.equal(titleFrom("[obraz]\n\nCo to\njest?"), "Co to jest?");
  assert.equal(titleFrom("[obraz]"), "Rozmowa o obrazie");
  assert.equal(titleFrom("a".repeat(200)).length, 60);
});

test("numer rozmowy: tylko dodatnia liczba całkowita", () => {
  assert.deepEqual(["5", 5].map(readConversationId), [5, 5]);
  for (const bad of ["nowa", "-1", "1.5", 0, 1.5, null, undefined, "1;drop", {}]) assert.equal(readConversationId(bad), null);
});
