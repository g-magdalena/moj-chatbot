// Testy pętli ReAct (lekcja 4, warsztat 2): lista kroków, wynik częściowy i limit.
// Zamiast OpenRoutera odpowiada udawany serwer, więc test nic nie kosztuje. Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { handleChat } from "./agent-chat.ts";
import { agentSteps, partialFindings } from "./agent-steps.ts";
import { buildSystemPrompt } from "./studio-nova.ts";

const START = { type: "step-start" };

test("kroki: narzędzia są numerowane po kolei, krok z odpowiedzią nie jest liczony", () => {
  const parts = [START, { type: "tool-waluty" }, START, { type: "tool-kalkulator" }, START, { type: "text" }];

  assert.deepEqual(agentSteps(parts), [
    { number: 1, tools: [{ name: "waluty", count: 1 }] },
    { number: 2, tools: [{ name: "kalkulator", count: 1 }] },
  ]);
});

test("kroki: kilka wywołań w jednym kroku ma licznik, a źródła to jedno wyszukiwanie", () => {
  const parallel = [START, { type: "tool-pogoda" }, { type: "tool-pogoda" }, { type: "tool-czas" }];
  const search = [START, { type: "source-url" }, { type: "source-url" }, { type: "text" }];

  assert.deepEqual(agentSteps(parallel)[0].tools, [
    { name: "pogoda", count: 2 },
    { name: "czas", count: 1 },
  ]);
  assert.deepEqual(agentSteps(search)[0].tools, [{ name: "web_search", count: 1 }]);
  assert.deepEqual(agentSteps([START, { type: "text" }]), []);
});

test("wynik częściowy: dane z narzędzi i jawna informacja, czego nie udało się sprawdzić", () => {
  const parts = [
    {
      type: "tool-pogoda",
      state: "output-available",
      output: {
        miejsce: "Rzym, Włochy",
        prognoza: [{ data: "2026-12-29", opis: "pochmurno", temp_min_C: 6, temp_max_C: 14 }],
      },
    },
    { type: "tool-kalkulator", state: "output-available", output: { dzialanie: "1500 ÷ 4,5 = 333,33" } },
    { type: "tool-waluty", state: "output-available", output: { blad: "Serwis kursów NBP nie odpowiada." } },
    { type: "tool-czas", state: "input-available" },
  ];

  assert.deepEqual(partialFindings(parts), [
    "Pogoda, Rzym, Włochy — 2026-12-29: pochmurno, od 6 do 14°C",
    "Obliczenie: 1500 ÷ 4,5 = 333,33",
    "Nie udało się sprawdzić: Serwis kursów NBP nie odpowiada.",
  ]);
});

test("instrukcja: praca krok po kroku i bez zgadywania", () => {
  const prompt = buildSystemPrompt("sobota");

  assert.match(prompt, /pracuj krok po kroku/);
  assert.match(prompt, /Nie zgaduj danych, które możesz sprawdzić/);
});

// Udawany OpenRouter: przez `toolSteps` kroków prosi o kalkulator, potem odpowiada tekstem.
async function runAgent(toolSteps: number) {
  const requests: { messages: { role: string; content: unknown }[] }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    requests.push(JSON.parse(String(init?.body)));
    const n = requests.length;
    const useTool = n <= toolSteps;
    const delta = useTool
      ? {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: `call-${n}`,
              type: "function",
              function: { name: "kalkulator", arguments: JSON.stringify({ operacja: "dodaj", liczby: [n, 1] }) },
            },
          ],
        }
      : { role: "assistant", content: "Gotowe." };
    const base = { id: `gen-${n}`, model: "test/model", object: "chat.completion.chunk", created: 1 };
    const chunks = [
      { ...base, choices: [{ index: 0, delta, finish_reason: null }] },
      { ...base, choices: [{ index: 0, delta: {}, finish_reason: useTool ? "tool_calls" : "stop" }] },
    ];
    const sse = `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`;
    return new Response(sse, { headers: { "Content-Type": "text/event-stream" } });
  }) as typeof fetch;
  try {
    const messages = [{ id: "1", role: "user", parts: [{ type: "text", text: "Policz" }] }];
    const response = await handleChat({ messages }, { apiKey: "test", modelId: "test/model" });
    return { stream: await response.text(), requests };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("pętla: agent zatrzymuje się po 6 krokach i zgłasza limit", async () => {
  const { stream, requests } = await runAgent(100);

  assert.equal(requests.length, 6, "model wywołany najwyżej 6 razy");
  assert.match(stream, /"stepLimitReached":true/);
  assert.match(stream, /"stepCount":6/, "liczba kroków w komunikacie pochodzi z serwera");
});

test("pętla: odpowiedź w 6. kroku to normalne zakończenie, bez komunikatu o limicie", async () => {
  const { stream, requests } = await runAgent(5);

  assert.equal(requests.length, 6);
  assert.match(stream, /"stepLimitReached":false/);
  assert.match(stream, /Gotowe\./);
});

test("pętla: wynik poprzedniego kroku wraca do modelu", async () => {
  const { requests } = await runAgent(1);

  const toolMessage = requests[1].messages.find((message) => message.role === "tool");
  assert.ok(JSON.stringify(toolMessage).includes("1 + 1 = 2"));
});
