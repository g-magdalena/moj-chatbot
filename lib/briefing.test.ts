import assert from "node:assert/strict";
import { test } from "node:test";
import { hasAutomationSecret, missingEnv } from "./automation-auth.ts";
import { type BriefingRow, createBriefing, cronEventId } from "./briefing.ts";
import type { FetchLike } from "./http.ts";
import { getNews, parseNews } from "./news.ts";

const now = () => new Date("2026-12-29T05:30:00Z");
const item = (title: string, date: string, link = "https://news.google.com/a?x=1&amp;y=2") =>
  `<item><title>${title} - Onet</title><link>${link}</link><pubDate>${date}</pubDate><source url="https://onet.pl">Onet</source></item>`;
const RSS = `<rss><channel>${[
  item("Starsza", "Mon, 28 Dec 2026 08:00:00 GMT"),
  item("AI &amp; firmy &#8211; &quot;test&quot;", "Tue, 29 Dec 2026 04:00:00 GMT"),
  item("Za stara", "Tue, 01 Dec 2026 04:00:00 GMT"),
  item("Zły link", "Tue, 29 Dec 2026 04:00:00 GMT", "javascript:alert(1)"),
].join("")}</channel></rss>`;

// `down`: fragmenty adresów, które nie odpowiadają.
const web = (...down: string[]): FetchLike => async (url) => {
  if (down.some((part) => url.includes(part))) throw new Error("brak sieci");
  if (url.includes("news.google")) return new Response(RSS);
  if (url.includes("geocoding")) return Response.json({ results: [{ name: "Warszawa", latitude: 52, longitude: 21 }] });
  if (url.includes("open-meteo")) {
    return Response.json({
      daily: { time: ["2026-12-29"], weather_code: [71], temperature_2m_max: [1.5], temperature_2m_min: [-3], precipitation_probability_max: [60] },
    });
  }
  const code = url.includes("/eur/") ? "EUR" : "USD";
  return Response.json({ currency: code, code, rates: [{ no: "1", effectiveDate: "2026-12-28", mid: 4.25 }] });
};

async function run(fetchImpl: FetchLike, write: () => Promise<string> = async () => "Krótkie podsumowanie.") {
  const saved: BriefingRow[] = [];
  let calls = 0;
  const result = await createBriefing("cron", {
    write: () => {
      calls += 1;
      return write();
    },
    save: async (row) => ({ id: saved.push(row) }),
    fetchImpl,
    now,
  });
  assert.equal(saved.length, 1);
  assert.ok(result);
  return { row: saved[0], calls, result };
}

test("prasówka: najnowsze najpierw, bez starych wiadomości i dziwnych linków", async () => {
  const news = await getNews({ temat: "AI" }, web(), now);
  assert.ok("wiadomosci" in news);
  assert.deepEqual(news.wiadomosci.map((n) => n.tytul), ['AI & firmy – "test"', "Starsza"]);
  assert.deepEqual([news.wiadomosci[0].serwis, news.wiadomosci[0].link], ["Onet", "https://news.google.com/a?x=1&y=2"]);
  assert.deepEqual(parseNews("<rss></rss>"), []);
  assert.ok("blad" in (await getNews({ temat: "AI" }, async () => new Response("<html>", { status: 200 }), now)));
  assert.ok("blad" in (await getNews({ temat: "AI" }, async () => new Response("", { status: 503 }), now)));
});

test("briefing: komplet danych, daty i linki ze źródeł", async () => {
  const { row, result } = await run(web());
  assert.deepEqual([row.status, row.trigger_type, result.id], ["ok", "cron", 1]);
  for (const part of ["29 grudnia 2026 06:30 (czas polski)", "Krótkie podsumowanie.", "-3 do 1,5°C", "1 EUR = 4,25 zł (kurs z 28 grudnia 2026)", "https://news.google.com/a?x=1&y=2"]) {
    assert.ok(row.content.includes(part), part);
  }
  assert.ok(!row.content.includes("Czego brakuje"));
});

test("briefing: awaria kursów daje status częściowy", async () => {
  const { row, calls } = await run(web("nbp.pl"));
  assert.deepEqual([row.status, calls], ["częściowy", 1]);
  assert.match(row.content, /Czego brakuje\n- Kurs EUR: .*\n- Kurs USD:/);
  assert.ok(row.content.includes("Pogoda — Warszawa"));
});

test("briefing: bez żadnego źródła zapisuje błąd i nie wywołuje modelu", async () => {
  const { row, calls } = await run(web("http"));
  assert.deepEqual([row.status, calls], ["błąd", 0]);
  assert.match(row.content, /nie odpowiedziało żadne źródło/);
});

test("briefing: awaria modelu nie kasuje danych", async () => {
  for (const write of [async () => Promise.reject(new Error("model")), async () => " "]) {
    const { row } = await run(web(), write);
    assert.equal(row.status, "częściowy");
    assert.ok(row.content.includes("model nie odpowiedział") && row.content.includes("4,25"));
  }
});

test("harmonogram: jeden numer na polski dzień, błąd go nie zajmuje", async () => {
  // 23:30 UTC to w Polsce już następny dzień.
  assert.equal(cronEventId(new Date("2026-12-29T23:30:00Z")), "cron-2026-12-30");
  assert.equal(cronEventId(new Date("2026-07-01T05:00:00Z")), "cron-2026-07-01");
  const ids: (string | undefined)[] = [];
  const save = async (row: BriefingRow) => {
    ids.push(row.event_id);
    return ids.length === 3 ? null : { id: ids.length };
  };
  const write = async () => "Podsumowanie.";
  await createBriefing("cron", { write, save, fetchImpl: web(), now }, "cron-x");
  await createBriefing("cron", { write, save, fetchImpl: web("http"), now }, "cron-x");
  assert.equal(await createBriefing("cron", { write, save, fetchImpl: web(), now }, "cron-x"), null);
  await createBriefing("ręcznie", { write, save, fetchImpl: web(), now });
  assert.deepEqual(ids, ["cron-x", undefined, "cron-x", undefined]);
});

test("sekret automatu: tylko dokładny nagłówek", () => {
  const req = (authorization?: string) => new Request("http://x", { headers: authorization ? { authorization } : {} });
  assert.equal(hasAutomationSecret(req("Bearer abc"), "abc"), true);
  for (const bad of [undefined, "abc", "Bearer ab", "Bearer abcd", "bearer abc", "Bearer "]) assert.equal(hasAutomationSecret(req(bad), "abc"), false);
  for (const empty of [undefined, ""]) assert.equal(hasAutomationSecret(req("Bearer "), empty), false);
  assert.equal(hasAutomationSecret(req("Bearer undefined"), undefined), false);
  assert.deepEqual(missingEnv(["A", "B"], { A: "1", B: "" }), ["B"]);
});
