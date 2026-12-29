import {
  type CallStore,
  type Caller,
  type Limits,
  type OnUsage,
  type Refusal,
  createUsageMeter,
  readLimits,
  takeCall,
} from "./rate-limit";
import { type EventKind, type EventStore, recordEvent } from "./security-events";
import { securityEventsTable, usageTable } from "./supabase";

// Wspólny licznik wszystkich miejsc, w których człowiek wywołuje model albo płatną usługę, oraz zapis blokad.
// Osoba (`user`) musi pochodzić ze sprawdzonej sesji (lib/auth.ts).

export type UsageRow = {
  id: number;
  user_id: string;
  user_email: string | null;
  input_tokens: number;
  output_tokens: number;
};

// Baza oddaje najwyżej 1000 wierszy naraz, więc czytamy porcjami.
const PAGE = 500;

// Zużycie od podanej chwili: jednej osoby albo, dla panelu administratora, wszystkich.
export async function usageSince(since: Date, userId?: string): Promise<UsageRow[]> {
  const rows: UsageRow[] = [];
  for (let last: number | null = null; ; ) {
    let query = usageTable()
      .select("id, user_id, user_email, input_tokens, output_tokens")
      .gte("created_at", since.toISOString())
      .order("id", { ascending: false })
      .limit(PAGE);
    if (userId) query = query.eq("user_id", userId);
    if (last !== null) query = query.lt("id", last);
    const { data, error } = await query;
    if (error) throw new Error(`Nie odczytano zużycia: ${error.message}`);
    rows.push(...(data as UsageRow[]));
    if (data.length < PAGE) return rows;
    last = rows[rows.length - 1].id;
  }
}

const callStore: CallStore = {
  async add({ userId, email, endpoint, model }) {
    const { data, error } = await usageTable()
      .insert({ user_id: userId, user_email: email || null, endpoint, model })
      .select("id")
      .single();
    if (error) throw new Error(`Nie zapisano wywołania: ${error.message}`);
    return data.id as number;
  },
  async recent({ userId, since, upTo, max }) {
    const { data, error } = await usageTable()
      .select("id, created_at")
      .eq("user_id", userId)
      .gt("created_at", since.toISOString())
      .lte("id", upTo)
      .order("id", { ascending: false })
      .limit(max);
    if (error) throw new Error(`Nie odczytano licznika: ${error.message}`);
    return data.map((row) => ({ id: row.id as number, createdAt: row.created_at as string }));
  },
  async tokensSince({ userId, since }) {
    return (await usageSince(since, userId)).reduce((sum, row) => sum + row.input_tokens + row.output_tokens, 0);
  },
  async remove(id) {
    const { error } = await usageTable().delete().eq("id", id);
    if (error) throw new Error(`Nie usunięto wywołania ponad limit: ${error.message}`);
  },
};

const eventStore: EventStore = {
  async add({ userId, email, kind, reason }) {
    const { data, error } = await securityEventsTable()
      .insert({ user_id: userId, user_email: email || null, kind, reason })
      .select("id")
      .single();
    if (error) throw new Error(`Nie zapisano zdarzenia: ${error.message}`);
    return data.id as number;
  },
  async hasEarlier({ userId, kind, since, before }) {
    const { data, error } = await securityEventsTable()
      .select("id")
      .eq("user_id", userId)
      .eq("kind", kind)
      .gte("created_at", since.toISOString())
      .lt("id", before)
      .limit(1);
    if (error) throw new Error(`Nie sprawdzono zdarzeń: ${error.message}`);
    return data.length > 0;
  },
  async remove(id) {
    const { error } = await securityEventsTable().delete().eq("id", id);
    if (error) throw new Error(`Nie usunięto powtórzonego zdarzenia: ${error.message}`);
  },
};

// `reason` to stały opis blokady, nigdy treść od użytkownika ani od modelu.
export const reportEvent = (user: Caller, kind: EventKind, reason: string): Promise<void> =>
  recordEvent(eventStore, { userId: user.id, email: user.email, kind, reason });

export const currentLimits = (): Limits =>
  readLimits({ RATE_LIMIT_PER_HOUR: process.env.RATE_LIMIT_PER_HOUR, DAILY_TOKEN_LIMIT: process.env.DAILY_TOKEN_LIMIT });

export type Endpoint = "czat" | "analiza" | "misje" | "triage" | "obraz" | "dokumenty" | "podróże";

// Zgoda na jedno wywołanie. `onUsage` dopisuje do niego tokeny, które zwróci model.
export type Allowance = { ok: true; onUsage: OnUsage } | Refusal;

// Wołamy zaraz po sprawdzeniu logowania, przed walidacją.
export async function limitCall(user: Caller, endpoint: Endpoint, model: string | undefined): Promise<Allowance> {
  const call = await takeCall(
    callStore,
    { userId: user.id, email: user.email, endpoint, model: model ?? null },
    currentLimits(),
  );
  if (!call.ok) {
    if (call.event) await reportEvent(user, call.event.kind, call.event.reason);
    return call;
  }
  const onUsage = createUsageMeter(async ({ inputTokens, outputTokens, model: usedModel }) => {
    const { error } = await usageTable()
      .update({ input_tokens: inputTokens, output_tokens: outputTokens, ...(usedModel && { model: usedModel }) })
      .eq("id", call.id);
    if (error) throw new Error(`Nie zapisano tokenów: ${error.message}`);
  });
  return { ok: true, onUsage };
}
