import { type SupabaseClient, createClient } from "@supabase/supabase-js";

// Jedyne miejsce, które łączy się z bazą Supabase. Tylko dla serwera: klucz secret omija RLS,
// więc nie wolno importować tego pliku w komponentach "use client" ani używać NEXT_PUBLIC_.

const DB_TIMEOUT_MS = 10_000;
let client: SupabaseClient | null = null;

export function getDb(): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("Baza jest dostępna tylko na serwerze.");
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Brak konfiguracji bazy: uzupełnij SUPABASE_URL i SUPABASE_SECRET_KEY.");
  client = createClient(url, key, {
    // Serwer nie loguje się jako użytkownik, więc nie trzyma sesji Supabase.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      // Zawsze świeże dane i limit czasu, żeby awaria bazy nie zawiesiła czatu.
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(DB_TIMEOUT_MS) }),
    },
  });
  return client;
}
