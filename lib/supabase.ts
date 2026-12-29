import { type SupabaseClient, createClient } from "@supabase/supabase-js";
import { publicSupabaseConfig } from "./supabase-config";

// Jedyne miejsce, które łączy się z tabelami w Supabase. Tylko dla serwera.
// Baza widzi zapytanie jako zalogowaną osobę, więc RLS przepuszcza wyłącznie jej wiersze.
// Wyjątki to tabele briefings, api_usage i security_events: patrz tableWithSecretKey niżej.

const DB_TIMEOUT_MS = 10_000;

// Zawsze świeże dane i limit czasu, żeby awaria bazy nie zawiesiła aplikacji.
const freshFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(DB_TIMEOUT_MS) });

// Nowy klient dla każdego zapytania i dla jednej osoby. Token jest już sprawdzony (lib/auth.ts).
export function createUserDb(accessToken: string): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("Baza jest dostępna tylko na serwerze.");
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Brak konfiguracji bazy: uzupełnij NEXT_PUBLIC_SUPABASE_URL i klucz publishable.");
  return createClient(config.url, config.key, { accessToken: async () => accessToken, global: { fetch: freshFetch } });
}

// Klucz secret omija RLS. Funkcja oddaje tylko jedną z wymienionych tabel, a nie całe połączenie,
// żeby tym kluczem nie dało się przypadkiem czytać rozmów, profili, notatek ani dokumentów.
function tableWithSecretKey(name: "briefings" | "api_usage" | "security_events") {
  if (typeof window !== "undefined") throw new Error("Baza jest dostępna tylko na serwerze.");
  const url = publicSupabaseConfig()?.url;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) throw new Error("Brak konfiguracji bazy: uzupełnij NEXT_PUBLIC_SUPABASE_URL i SUPABASE_SECRET_KEY.");
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: freshFetch },
  }).from(name);
}

// Raporty agenta (lekcja 9). Harmonogram i webhook nie mają zalogowanej osoby.
export const briefingsTable = () => tableWithSecretKey("briefings");

// Licznik wywołań modelu (lekcja 10). Nikt nie ma do niego dostępu z przeglądarki,
// więc nikt nie skasuje własnego licznika. Używać dopiero po sprawdzeniu logowania.
export const usageTable = () => tableWithSecretKey("api_usage");

// Dziennik blokad (lekcja 10). Zapisuje go serwer, a czyta tylko panel administratora.
export const securityEventsTable = () => tableWithSecretKey("security_events");
