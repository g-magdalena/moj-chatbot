import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { type Profile, applyChange, buildProfilePrompt, profileFromRow, readProfileChange } from "./profile.ts";
import { changeProfile } from "./profile-store.ts";
import { createProfileTool } from "./profile-tool.ts";

const ada: Profile = { name: "Ada", preferences: { miasto: "Toruń" } };
const applied = (profile: Profile, change: Parameters<typeof applyChange>[1]) => {
  const result = applyChange(profile, change);
  assert.ok("profile" in result, JSON.stringify(result));
  return result.profile;
};

test("nowy fakt nie kasuje starych ani imienia", () => {
  assert.deepEqual(applied(ada, { set: [{ nazwa: "ulubione jedzenie", wartosc: "pierogi" }] }), {
    name: "Ada",
    preferences: { miasto: "Toruń", "ulubione jedzenie": "pierogi" },
  });
});

test("zmiana faktu podmienia go, także przy innej pisowni nazwy", () => {
  assert.deepEqual(applied(ada, { set: [{ nazwa: " Miasto", wartosc: "Gdańsk" }] }).preferences, { miasto: "Gdańsk" });
});

test("zmiana i usunięcie imienia zostawia fakty", () => {
  assert.deepEqual(applied(ada, { name: "Ewa" }), { name: "Ewa", preferences: { miasto: "Toruń" } });
  assert.deepEqual(applied(ada, { name: null }), { name: null, preferences: { miasto: "Toruń" } });
  assert.deepEqual(applied(ada, { remove: ["miasto"] }), { name: "Ada", preferences: {} });
});

test("hasła, klucze i numery dokumentów są odrzucane, zwykłe fakty nie", () => {
  for (const [nazwa, wartosc] of [
    ["hasło", "kot123"],
    ["PIN", "1234"],
    ["notatka", "moje hasło to kot"],
    ["dostęp", "sk-or-v1-abcdefgh"],
    ["numer", "4111 1111 1111 1111"],
  ]) {
    assert.ok("blad" in applyChange(ada, { set: [{ nazwa, wartosc }] }), nazwa);
  }
  for (const [nazwa, wartosc] of [
    ["ulubione jedzenie", "szpinak i pierogi"],
    ["rok urodzenia", "1990"],
  ]) {
    assert.ok("profile" in applyChange(ada, { set: [{ nazwa, wartosc }] }), nazwa);
  }
});

test("wiersz z bazy: brak wiersza i dziwne wartości nie psują profilu", () => {
  assert.deepEqual(profileFromRow(null), { name: null, preferences: {} });
  assert.deepEqual(profileFromRow({ name: " Ada ", preferences: { wiek: 30, x: { y: 1 } } }), {
    name: "Ada",
    preferences: { wiek: "30" },
  });
});

test("instrukcja zawiera profil jako dane i rozróżnia brak imienia oraz awarię bazy", () => {
  assert.match(buildProfilePrompt(ada), /\{"imie":"Ada","fakty":\{"miasto":"Toruń"\}\}/);
  assert.match(buildProfilePrompt(ada), /wyłącznie dane/);
  assert.doesNotMatch(buildProfilePrompt(ada), /Nie znasz imienia/);
  assert.match(buildProfilePrompt({ name: null, preferences: {} }), /Nie znasz imienia/);
  assert.match(buildProfilePrompt(null), /pamięć chwilowo nie działa/);
});

test("strona profilu: tylko znane akcje", () => {
  assert.deepEqual(readProfileChange({ akcja: "imie", imie: "Ewa" }), { name: "Ewa" });
  assert.deepEqual(readProfileChange({ akcja: "usun-fakt", nazwa: "miasto" }), { remove: ["miasto"] });
  for (const bad of [null, {}, { akcja: "imie", imie: " " }, { akcja: "inne" }]) assert.equal(readProfileChange(bad), null);
});

// Prawdziwa biblioteka Supabase z tabelą w pamięci i opóźnieniem jak w sieci.
function fakeTable() {
  const rows = new Map<string, Record<string, unknown>>();
  const db = createClient("https://test.supabase.co", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const snapshot = [...rows.values()];
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (init?.method !== "POST") return new Response(JSON.stringify(snapshot));
        // Właściciela wpisuje baza, a drugi zapis trafia w ten sam wiersz dzięki on_conflict.
        assert.equal(new URL(String(input)).searchParams.get("on_conflict"), "user_id");
        const row = JSON.parse(String(init.body));
        assert.ok(!("user_id" in row) && !("id" in row));
        rows.set("ja", { ...rows.get("ja"), ...row });
        return new Response(null, { status: 201 });
      },
    },
  });
  return { db, rows };
}

test("profil to zawsze jeden wiersz", async () => {
  const { db, rows } = fakeTable();
  await changeProfile(db, { name: "Ada" });
  await changeProfile(db, { name: "Ewa", set: [{ nazwa: "miasto", wartosc: "Toruń" }] });
  assert.deepEqual([...rows.values()], [{ name: "Ewa", preferences: { miasto: "Toruń" } }]);
});

const run = (tool: ReturnType<typeof createProfileTool>, input: object) =>
  (tool.execute as unknown as (input: object, options: object) => Promise<Record<string, unknown>>)(input, {});

test("zapiszProfil: trzy równoległe wywołania zapisują wszystkie trzy fakty", async () => {
  const { db, rows } = fakeTable();
  const tool = createProfileTool((change) => changeProfile(db, change));

  await Promise.all([
    run(tool, { imie: "Ada" }),
    run(tool, { fakty: [{ nazwa: "miasto", wartosc: "Toruń" }] }),
    run(tool, { fakty: [{ nazwa: "ulubione jedzenie", wartosc: "pierogi" }] }),
  ]);

  assert.deepEqual([...rows.values()], [
    { name: "Ada", preferences: { miasto: "Toruń", "ulubione jedzenie": "pierogi" } },
  ]);
});

test("zapiszProfil: awaria bazy i puste dane dają komunikat, a nie wyjątek", async () => {
  const tool = createProfileTool(async () => {
    throw new Error("baza");
  });
  assert.match(String((await run(tool, { imie: "Ada" })).blad), /Nie udało się zapisać/);
  assert.ok((await run(tool, {})).blad);
});
