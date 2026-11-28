// Testy agenta (lekcja 3, warsztat 3) na danych lokalnych. Nie wywołują modelu ani internetu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { APICallError } from "ai";
import { MAX_AGENT_STEPS, isStepLimitReached, readAgentMode } from "./agent-request.ts";
import { buildSystemPrompt } from "./studio-nova.ts";

test("limit kroków: 5 kroków zakończonych wywołaniem narzędzia to przerwanie", () => {
  assert.equal(MAX_AGENT_STEPS, 5);
  assert.equal(isStepLimitReached(5, "tool-calls"), true);
});

test("limit kroków: normalna odpowiedź albo mniej kroków to nie przerwanie", () => {
  assert.equal(isStepLimitReached(5, "stop"), false, "5. krok to odpowiedź tekstowa");
  assert.equal(isStepLimitReached(2, "tool-calls"), false, "za mało kroków");
  assert.equal(isStepLimitReached(1, "stop"), false);
});

test("instrukcja: przy zadaniu złożonym najpierw zbierz informacje, potem twórz", () => {
  assert.match(buildSystemPrompt("sobota"), /najpierw zbierz informacje, potem twórz/);
});
import { type GeneratedImageOutput, createImageTool, withoutGeneratedImageData } from "./image-tool.ts";

const IMAGE = "data:image/png;base64,iVBORw0KGgo=";
const CALL = { toolCallId: "call-1", messages: [], context: {} };

test("agent: tryby chat i analyze są rozpoznawane", () => {
  assert.equal(readAgentMode({ mode: "chat" }), "chat");
  assert.equal(readAgentMode({ mode: "analyze" }), "analyze");
});

test("agent: brak trybu, nieznany tryb i zły format dają null", () => {
  assert.equal(readAgentMode({}), null);
  assert.equal(readAgentMode({ mode: "admin" }), null);
  assert.equal(readAgentMode(null), null);
  assert.equal(readAgentMode("chat"), null);
});

test("obraz: narzędzie zwraca obraz i model dla przeglądarki", async () => {
  const imageTool = createImageTool(async () => ({ image: IMAGE, modelId: "google/gemini-3.1-flash-image-preview" }));

  const output = await imageTool.execute!({ opis: "logo kawiarni" }, CALL);

  assert.deepEqual(output, {
    ok: true,
    opis: "logo kawiarni",
    image: IMAGE,
    modelId: "google/gemini-3.1-flash-image-preview",
  });
});

test("obraz: do modelu wraca tylko krótki tekst, bez pliku", async () => {
  const imageTool = createImageTool(async () => ({ image: IMAGE, modelId: null }));
  const output: GeneratedImageOutput = { ok: true, opis: "logo", image: IMAGE, modelId: null };

  const forModel = await imageTool.toModelOutput!({ toolCallId: "call-1", input: { opis: "logo" }, output });

  assert.deepEqual(forModel, { type: "text", value: "obraz wygenerowany" });
});

test("obraz: niedostępny model daje komunikat zamiast awarii", async () => {
  const imageTool = createImageTool(async () => {
    throw new APICallError({ message: "No endpoints", url: "x", requestBodyValues: {}, statusCode: 404 });
  });

  const output = await imageTool.execute!({ opis: "logo" }, CALL);

  assert.deepEqual(output, {
    ok: false,
    opis: "logo",
    blad: "Model obrazów jest niedostępny dla tego klucza. Zgłoś to prowadzącemu.",
  });
});

test("historia: plik wygenerowanego obrazu nie jest wysyłany z powrotem na serwer", () => {
  const messages = [
    { role: "user", parts: [{ type: "text", text: "Wygeneruj obraz: logo" }] },
    {
      role: "assistant",
      parts: [
        { type: "tool-wygenerujObraz", state: "output-available", output: { ok: true, opis: "logo", image: IMAGE } },
        { type: "text", text: "Gotowe." },
      ],
    },
  ];

  const result = withoutGeneratedImageData(messages);

  assert.deepEqual(result[1].parts[0], {
    type: "tool-wygenerujObraz",
    state: "output-available",
    output: { ok: true, opis: "logo", image: undefined },
  });
  assert.deepEqual(result[1].parts[1], { type: "text", text: "Gotowe." });
  assert.equal(messages[1].parts[0].output?.image, IMAGE, "oryginał w przeglądarce zostaje bez zmian");
});
