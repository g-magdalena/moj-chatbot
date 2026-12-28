import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loginPath } from "./login";
import { createUserDb } from "./supabase";
import { publicSupabaseConfig } from "./supabase-config";

// Jedyne miejsce, które ustala na serwerze, kim jest użytkownik.
// Identyfikator pochodzi wyłącznie ze sprawdzonej sesji, nigdy z zapytania ani od modelu.

export type CurrentUser = { id: string; email: string };
// `db` działa z uprawnieniami tej osoby: baza pokazuje i zmienia tylko jej wiersze.
export type UserSession = { user: CurrentUser; db: SupabaseClient };

// Klient logowania, który zna sesję z ciasteczek.
// Nowy przy każdym zapytaniu, żeby sesje różnych osób nigdy się nie zmieszały.
async function createAuthClient() {
  const config = publicSupabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Strony nie mogą zapisywać ciasteczek. Sesję odświeża proxy.ts.
        }
      },
    },
  });
}

// getSession tylko odczytuje ciasteczko, a to można podrobić. Dlatego getClaims sprawdza podpis
// i ważność dokładnie tego tokenu, z którym potem pytamy bazę.
export async function getUserSession(): Promise<UserSession | null> {
  // Poza try: Next.js zgłasza tędy własny sygnał, że strona zależy od ciasteczek.
  const client = await createAuthClient();
  if (!client) return null;
  try {
    const token = (await client.auth.getSession()).data.session?.access_token;
    if (!token) return null;
    const claims = (await client.auth.getClaims(token)).data?.claims;
    if (!claims?.sub) return null;
    const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
    return { user, db: createUserDb(token) };
  } catch (error) {
    // Wątpliwość oznacza brak dostępu.
    console.error(error);
    return null;
  }
}

// Dla stron: niezalogowana osoba trafia na /login, a po zalogowaniu wraca.
export async function requireSession(path: string): Promise<UserSession> {
  return (await getUserSession()) ?? redirect(loginPath(path));
}
