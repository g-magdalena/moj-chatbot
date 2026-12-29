import assert from "node:assert/strict";
import { test } from "node:test";
import type { BriefingRow } from "./briefing.ts";
import { MAX_EVENT_CHARS, type WebhookEvent, createReaction, parseEvent } from "./webhook.ts";

const event: WebhookEvent = { event_id: "evt-1", type: "nowa_opinia", data: { klient: "Irena Sowa", ocena: 2, tagi: ["a"] } };
const parse = (value: unknown) => parseEvent(JSON.stringify(value));

test("zdarzenie: poprawny kształt przechodzi, każdy zły ma czytelny powód", () => {
  assert.deepEqual(parse(event), { ok: true, event });
  const { type, ...noType } = event;
  const message = (value: unknown) => {
    const result = parse(value);
    assert.equal(result.ok, false);
    return result.ok ? "" : result.message;
  };
  assert.match(message(noType), /: type \(niepusty tekst\)\.$/);
  assert.match(message({ ...event, event_id: " " }), /event_id/);
  assert.match(message({ ...event, event_id: "cron-2026-12-30" }), /event_id/);
  for (const data of [undefined, null, "tekst", [1]]) assert.match(message({ ...event, data }), /data \(obiekt\)/);
  for (const value of [null, [], "x"]) assert.match(message(value), /event_id.*type.*data/);
  assert.ok(!parseEvent("{").ok && !parseEvent("").ok && !parseEvent("x".repeat(MAX_EVENT_CHARS + 1)).ok);
});

async function react(write: () => Promise<string>, saved: { id: number } | null = { id: 7 }) {
  const rows: BriefingRow[] = [];
  const prompts: { instructions: string; prompt: string }[] = [];
  const result = await createReaction(event, {
    write: (prompt) => {
      prompts.push(prompt);
      return write();
    },
    save: async (row) => {
      rows.push(row);
      return saved;
    },
    now: () => new Date("2026-12-29T12:00:00Z"),
  });
  return { result, row: rows[0], prompts };
}

test("reakcja: notatka, dane zdarzenia i numer, a treść tylko jako dane", async () => {
  const { result, row, prompts } = await react(async () => " Co się stało: opinia. ");
  assert.equal(result?.id, 7);
  assert.deepEqual([row.status, row.trigger_type, row.event_id, row.sources], ["ok", "webhook", "evt-1", event]);
  assert.match(row.content, /„nowa_opinia” z 29 grudnia 2026 13:00 \(czas polski\)\n\nCo się stało: opinia\.\n\nDane zdarzenia evt-1\nklient: Irena Sowa\nocena: 2\ntagi: \["a"\]$/);
  assert.ok(!prompts[0].instructions.includes("Irena") && prompts[0].prompt.includes("Irena"));
});

test("reakcja: błąd modelu nie zajmuje numeru, a powtórka nie daje wpisu", async () => {
  for (const write of [async () => Promise.reject(new Error("model")), async () => " "]) {
    const { row } = await react(write);
    assert.deepEqual([row.status, row.event_id], ["błąd", undefined]);
  }
  assert.equal((await react(async () => "x", null)).result, null);
});
