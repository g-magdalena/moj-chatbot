// Testy narzędzia „sprawdzFirme” na udawanym API Białej listy VAT. Nie wywołują internetu.
// Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCompany, isValidNip, normalizeNip } from "./company.ts";

const NOW = () => new Date("2026-11-28T17:20:00Z"); // 18:20 w Polsce

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function fakeApi(body: unknown, status = 200, calls: string[] = []) {
  return async (url: string) => {
    calls.push(url);
    return json(body, status);
  };
}

// Fragment prawdziwej odpowiedzi wykazu VAT (dane publiczne dużej spółki).
const ORANGE = {
  result: {
    subject: {
      name: "ORANGE POLSKA SPÓŁKA AKCYJNA",
      nip: "5260250995",
      statusVat: "Czynny",
      regon: "012100784",
      pesel: null,
      krs: "0000010681",
      residenceAddress: "ALEJE JEROZOLIMSKIE 160, 02-326 WARSZAWA",
      workingAddress: null,
      registrationLegalDate: "1996-01-01",
      accountNumbers: ["58103015080000000503131332"],
      representatives: [{ firstName: "Jan", lastName: "Kowalski" }],
    },
    requestId: "abc",
  },
};

test("NIP: kreski, spacje i przedrostek PL są usuwane, suma kontrolna sprawdzana", () => {
  assert.equal(normalizeNip("PL 526-025-09-95"), "5260250995");
  assert.equal(normalizeNip("123"), null);
  assert.equal(isValidNip("5260250995"), true);
  assert.equal(isValidNip("5260250994"), false);
});

test("firma: dane z wykazu bez numerów kont i reprezentantów", async () => {
  const calls: string[] = [];

  const result = await checkCompany({ nip: "526-025-09-95" }, fakeApi(ORANGE, 200, calls), NOW);

  assert.deepEqual(result, {
    nip: "5260250995",
    wWykazie: true,
    nazwa: "ORANGE POLSKA SPÓŁKA AKCYJNA",
    statusVat: "Czynny",
    regon: "012100784",
    krs: "0000010681",
    adres: "ALEJE JEROZOLIMSKIE 160, 02-326 WARSZAWA",
    dataRejestracjiVat: "1996-01-01",
    pobrano: "28 listopada 2026 18:20",
    zrodlo: "Biała lista podatników VAT, Ministerstwo Finansów (wl-api.mf.gov.pl)",
  });
  const text = JSON.stringify(result);
  assert.ok(!text.includes("5810301508") && !text.includes("Kowalski"), "bez kont i nazwisk");
  assert.equal(calls[0], "https://wl-api.mf.gov.pl/api/search/nip/5260250995?date=2026-11-28");
});

test("firma: NIP spoza wykazu to informacja, a nie błąd", async () => {
  const result = await checkCompany({ nip: "1234563218" }, fakeApi({ result: { subject: null } }), NOW);

  assert.ok("wWykazie" in result && result.wWykazie === false);
});

test("firma: zły NIP nie wywołuje API", async () => {
  const calls: string[] = [];

  const tooShort = await checkCompany({ nip: "123" }, fakeApi(ORANGE, 200, calls), NOW);
  const badChecksum = await checkCompany({ nip: "5260250994" }, fakeApi(ORANGE, 200, calls), NOW);

  assert.ok("blad" in tooShort && tooShort.blad.includes("10 cyfr"));
  assert.ok("blad" in badChecksum && badChecksum.blad.includes("sumę kontrolną"));
  assert.equal(calls.length, 0);
});

test("firma: limit zapytań, błąd API i brak połączenia dają komunikat", async () => {
  const limited = await checkCompany({ nip: "5260250995" }, fakeApi({}, 429), NOW);
  const rejected = await checkCompany({ nip: "5260250995" }, fakeApi({ message: "Data nie może być datą przyszłą." }, 400), NOW);
  const offline = await checkCompany(
    { nip: "5260250995" },
    async () => {
      throw new TypeError("fetch failed");
    },
    NOW,
  );

  assert.ok("blad" in limited && limited.blad.includes("limit"));
  assert.deepEqual(rejected, { blad: "Wykaz VAT odrzucił zapytanie: Data nie może być datą przyszłą." });
  assert.ok("blad" in offline && offline.blad.includes("nie odpowiada"));
});
