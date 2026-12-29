// Testy panelu administratora (lekcja 11): okresy, koszty, konta i blokady.
// Bez bazy i bez modelu, więc nic nie kosztują. Uruchom: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type UsageEntry,
  banProblem,
  buildAccounts,
  buildDashboard,
  isBanned,
  lastDays,
  readBanChange,
  readPeriod,
  showAccounts,
} from "./admin-stats.ts";
import { costLabel, estimateCost } from "./pricing.ts";

const MODEL = "google/gemini-3.8-flash";
const NOW = new Date("2026-12-29T18:00:00Z");
const use = (user_id: string, created_at: string, input_tokens: number, output_tokens: number, model: string | null = MODEL): UsageEntry => ({
  user_id,
  created_at,
  model,
  input_tokens,
  output_tokens,
});
const talk = (user_id: string | null, created_at: string) => ({ user_id, created_at });

test("koszt: cena zależy od daty, a nieznany model i brak tokenów to brak danych, nie zero", () => {
  assert.equal(estimateCost(use("a", "2026-12-31T23:59:59Z", 1_000_000, 1_000_000)), 4.5);
  assert.equal(estimateCost(use("a", "2027-01-01T00:00:00Z", 1_000_000, 1_000_000)), 9);
  assert.equal(estimateCost(use("a", "2026-12-29T10:00:00Z", 1_000_000, 0, `${MODEL}-20260902`)), 0.75);
  assert.equal(estimateCost(use("a", "2026-12-29T10:00:00Z", 0, 0)), null);
  for (const model of [null, "", "inny/model", "constructor"]) assert.equal(estimateCost(use("a", "2026-12-29T10:00:00Z", 5, 5, model)), null);
  assert.deepEqual([null, 0, 0.0332847, 0.00001, 12.5].map(costLabel), ["brak danych", "0,00 USD", "0,0333 USD", "poniżej 0,0001 USD", "12,50 USD"]);
});

test("okres: polskie dni razem z dzisiejszym, także przy zmianie czasu", () => {
  assert.deepEqual(["30", "7", "365", undefined, ["30"]].map(readPeriod), [30, 7, 7, 7, 7]);
  const days = lastDays(NOW, 7);
  assert.equal(days.length, 7);
  assert.equal(days[0].toISOString(), "2026-12-22T23:00:00.000Z");
  const autumn = lastDays(new Date("2026-10-26T12:00:00Z"), 3).map((day) => day.toISOString());
  assert.deepEqual(autumn, ["2026-10-23T22:00:00.000Z", "2026-10-24T22:00:00.000Z", "2026-10-25T23:00:00.000Z"]);
});

test("panel: dzień bez danych to zero, osoby się nie dublują, suma zgadza się z dniami", () => {
  const usage = [
    use("a", "2026-12-29T10:00:00Z", 1000, 100),
    use("a", "2026-12-28T23:30:00Z", 2000, 200), // w Polsce to już 29 grudnia
    use("b", "2026-12-27T10:00:00Z", 0, 0),
    use("c", "2026-12-10T10:00:00Z", 4000, 400),
  ];
  const talks = [talk("a", "2026-12-29T10:00:00Z"), talk(null, "2026-12-28T10:00:00Z"), talk("c", "2026-12-10T10:00:00Z")];
  const week = buildDashboard(usage, talks, NOW, 7);
  const month = buildDashboard(usage, talks, NOW, 30);

  assert.deepEqual([week.days.length, month.days.length], [7, 30]);
  const { cost, ...rest } = week.totals;
  assert.deepEqual(rest, { users: 2, conversations: 2, input: 3000, output: 300, calls: 3, unknownCost: 1 });
  assert.ok(Math.abs(cost! - 0.003375) < 1e-9);
  assert.deepEqual(week.days.map((day) => day.users), [0, 0, 0, 0, 1, 0, 1]);
  assert.deepEqual(week.days.map((day) => day.input), [0, 0, 0, 0, 0, 0, 3000]);
  assert.equal(week.days[4].cost, null, "były wywołania, ale kosztu nie znamy");
  assert.equal(week.days[0].cost, 0, "nie było wywołań");
  for (const key of ["users", "conversations", "input", "output", "calls"] as const) assert.ok(month.totals[key] >= week.totals[key], key);
  assert.equal(month.totals.input, month.days.reduce((sum, day) => sum + day.input, 0));
});

test("konta: liczby na osobę, decyzje administratora nie są zablokowanymi próbami", () => {
  const accounts = buildAccounts(
    [
      { id: "a", email: "Ada@test.pl", created_at: "2026-12-01T10:00:00Z", banned_until: "2126-12-01T10:00:00Z" },
      { id: "b", email: "szef@test.pl", created_at: "2026-12-01T10:00:00Z", last_sign_in_at: "2026-12-29T10:00:00Z" },
      { id: "c", created_at: "2026-12-01T10:00:00Z", banned_until: "2026-12-01T10:00:00Z" },
    ],
    [talk("a", "2026-01-01T10:00:00Z"), talk("a", "2026-12-29T10:00:00Z"), talk(null, "2026-12-29T10:00:00Z")],
    [use("a", "2026-12-29T10:00:00Z", 10, 5), use("a", "2026-12-27T10:00:00Z", 100, 0), use("b", "2026-12-29T10:00:00Z", 40, 0)],
    [{ user_id: "a", kind: "brak dostępu" }, { user_id: "b", kind: "blokada konta" }, { user_id: "b", kind: "odblokowanie konta" }],
    NOW,
    "SZEF@test.pl",
  );
  assert.deepEqual(
    accounts.map((x) => [x.email, x.conversations, x.tokens7Days, x.tokensToday, x.blockedAttempts, x.isBanned, x.isAdmin]),
    [["Ada@test.pl", 2, 115, 15, 1, true, false], ["szef@test.pl", 0, 40, 40, 0, false, true], ["konto bez adresu", 0, 0, 0, 0, false, false]],
  );
  assert.deepEqual(showAccounts(accounts, "", "tokens7Days").map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(showAccounts(accounts, "", "tokensToday").map((x) => x.id), ["b", "a", "c"]);
  assert.deepEqual(showAccounts(accounts, " ADA ", "tokensToday").map((x) => x.id), ["a"]);
});

test("blokada: tylko poprawny numer i czynność, nigdy własne konto ani administrator", () => {
  const id = "0b9f7c1e-3a52-4d7e-9c1b-2f6a8d4e5b70";
  assert.deepEqual(readBanChange({ id: id.toUpperCase(), action: "zablokuj" }), { id, ban: true });
  assert.deepEqual(readBanChange({ id, action: "odblokuj" }), { id, ban: false });
  for (const body of [null, {}, "x", { id }, { id, action: "usuń" }, { id: `${id}/factors`, action: "zablokuj" }, { id: "../x", action: "zablokuj" }, { id: [id], action: "zablokuj" }]) {
    assert.equal(readBanChange(body), null);
  }
  const list = "szef@test.pl, druga@test.pl";
  assert.match(banProblem("a", { id: "a", email: "x@test.pl" }, list) ?? "", /własnego/);
  assert.match(banProblem("a", { id: "b", email: "Druga@test.pl" }, list) ?? "", /administratora/);
  assert.equal(banProblem("a", { id: "b", email: "x@test.pl" }, list), null);
  assert.ok(isBanned({ banned_until: "2026-12-29T18:00:01Z" }, NOW));
  assert.ok(!isBanned({ banned_until: "2026-12-29T17:59:59Z" }, NOW) && !isBanned({}, NOW));
});
