import { createBrowserClient } from "@supabase/ssr";
import { publicSupabaseConfig } from "./supabase-config";

// Klient dla przeglądarki: tylko logowanie, rejestracja i wylogowanie. Sesję trzyma w ciasteczkach.
export function getBrowserSupabase() {
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Brak konfiguracji logowania.");
  return createBrowserClient(config.url, config.key);
}
