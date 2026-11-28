// Testy obsługi obrazów na danych lokalnych. Nie wywołują modelu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { APICallError, NoImageGeneratedError } from "ai";
import {
  IMAGE_PROMPT_SUGGESTIONS,
  MAX_IMAGE_PROMPT,
  describeImageError,
  downloadFilename,
  onlySafeImageParts,
  readImagePrompt,
  validateImageFile,
} from "./images.ts";

test("podpowiedzi: są trzy i każda mieści się w limicie opisu obrazu", () => {
  assert.equal(IMAGE_PROMPT_SUGGESTIONS.length, 3);
  for (const suggestion of IMAGE_PROMPT_SUGGESTIONS) {
    assert.ok(suggestion.length <= MAX_IMAGE_PROMPT, suggestion);
  }
});

test("pobieranie: nazwa pliku ma rozszerzenie zgodne z typem obrazu", () => {
  assert.equal(downloadFilename("data:image/png;base64,AAA"), "studio-nova-obraz.png");
  assert.equal(downloadFilename("data:image/jpeg;base64,AAA"), "studio-nova-obraz.jpg");
  assert.equal(downloadFilename("data:image/webp;base64,AAA"), "studio-nova-obraz.webp");
  assert.equal(downloadFilename("data:image/svg+xml;base64,AAA"), "studio-nova-obraz.png");
});

const MB = 1024 * 1024;
const JPEG_DATA = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

test("zdjęcie: JPG, PNG i WEBP do 4 MB są przyjmowane", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(validateImageFile({ type, size: 4 * MB }), null, type);
  }
});

test("zdjęcie: PDF jest odrzucany z czytelnym komunikatem", () => {
  const result = validateImageFile({ type: "application/pdf", size: 100_000 });

  assert.equal(result, "Ten format nie jest obsługiwany. Dodaj zdjęcie JPG, PNG albo WEBP.");
});

test("zdjęcie: plik większy niż 4 MB jest odrzucany", () => {
  const result = validateImageFile({ type: "image/png", size: 4 * MB + 1 });

  assert.equal(result, "Zdjęcie jest za duże. Maksymalny rozmiar to 4 MB.");
});

test("serwer przepuszcza zdjęcie użytkownika wysłane jako dane JPG", () => {
  const messages = [
    { role: "user", parts: [{ type: "text" }, { type: "file", mediaType: "image/jpeg", url: JPEG_DATA }] },
  ];

  const result = onlySafeImageParts(messages);

  assert.equal(result[0].parts.length, 2);
});

test("serwer odrzuca pliki spoza listy, adresy http i pliki od asystenta", () => {
  const messages = [
    {
      role: "user",
      parts: [
        { type: "text" },
        { type: "file", mediaType: "application/pdf", url: "data:application/pdf;base64,JVBERi0=" },
        { type: "file", mediaType: "image/png", url: "https://example.com/obraz.png" },
        { type: "file", mediaType: "image/svg+xml", url: "data:image/svg+xml;base64,PHN2Zz4=" },
      ],
    },
    { role: "assistant", parts: [{ type: "file", mediaType: "image/jpeg", url: JPEG_DATA }] },
  ];

  const result = onlySafeImageParts(messages);

  assert.deepEqual(result[0].parts, [{ type: "text" }]);
  assert.deepEqual(result[1].parts, []);
});

test("opis obrazu: pusty opis i ponad 500 znaków są odrzucane", () => {
  assert.deepEqual(readImagePrompt({ prompt: "   " }), { error: "Wpisz opis obrazu." });
  assert.deepEqual(readImagePrompt({ prompt: "a".repeat(501) }), {
    error: "Opis obrazu jest za długi (maks. 500 znaków).",
  });
  assert.deepEqual(readImagePrompt(null), { error: "Wpisz opis obrazu." });
});

test("opis obrazu: poprawny opis jest przycinany ze spacji", () => {
  assert.deepEqual(readImagePrompt({ prompt: "  logo kawiarni  " }), { prompt: "logo kawiarni" });
});

test("błąd: niedostępny model obrazów daje komunikat po polsku", () => {
  const error = new APICallError({
    message: "No endpoints found",
    url: "https://openrouter.ai/api/v1/images",
    requestBodyValues: {},
    statusCode: 404,
  });

  const result = describeImageError(error);

  assert.deepEqual(result, {
    status: 503,
    message: "Model obrazów jest niedostępny dla tego klucza. Zgłoś to prowadzącemu.",
  });
});

test("błąd: brak obrazu w odpowiedzi daje komunikat zamiast awarii", () => {
  const result = describeImageError(new NoImageGeneratedError({ responses: [] }));

  assert.equal(result.status, 502);
  assert.match(result.message, /nie zwrócił obrazu/);
});
