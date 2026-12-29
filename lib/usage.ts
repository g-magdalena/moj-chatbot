import { type CallStore, type Caller, type Refusal, readLimit, takeCall } from "./rate-limit";
import { usageTable } from "./supabase";

// Wspólny licznik wszystkich miejsc, w których człowiek wywołuje model albo płatną usługę.
// Osoba (`user`) musi pochodzić ze sprawdzonej sesji (lib/auth.ts).

const databaseStore: CallStore = {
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
  async remove(id) {
    const { error } = await usageTable().delete().eq("id", id);
    if (error) throw new Error(`Nie usunięto wywołania ponad limit: ${error.message}`);
  },
};

export type Endpoint = "czat" | "analiza" | "misje" | "triage" | "obraz" | "dokumenty" | "podróże";

// Wołamy zaraz po sprawdzeniu logowania, przed walidacją. null = wolno działać dalej.
export function limitCall(user: Caller, endpoint: Endpoint, model: string | undefined): Promise<Refusal | null> {
  return takeCall(
    databaseStore,
    { userId: user.id, email: user.email, endpoint, model: model ?? null },
    readLimit(process.env.RATE_LIMIT_PER_HOUR),
  );
}
