import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "./supabase-config";

// Jedyne miejsce, które łączy się z tabelami w Supabase. Tylko dla serwera.
// Baza widzi zapytanie jako zalogowaną osobę, więc RLS przepuszcza wyłącznie jej wiersze.
// Klucza secret, który omija RLS, aplikacja nie używa.

const DB_TIMEOUT_MS = 10_000;

// Nowy klient dla każdego zapytania i dla jednej osoby. Token jest już sprawdzony (lib/auth.ts).
export function createUserDb(accessToken: string): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("Baza jest dostępna tylko na serwerze.");
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Brak konfiguracji bazy: uzupełnij NEXT_PUBLIC_SUPABASE_URL i klucz publishable.");
  return createClient(config.url, config.key, {
    accessToken: async () => accessToken,
    global: {
      // Zawsze świeże dane i limit czasu, żeby awaria bazy nie zawiesiła czatu.
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(DB_TIMEOUT_MS) }),
    },
  });
}
