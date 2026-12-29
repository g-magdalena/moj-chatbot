import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAdminEmail } from "./admin";
import { accountDetails, loginPath } from "./login";
import { createUserDb } from "./supabase";
import { publicSupabaseConfig } from "./supabase-config";

// Jedyne miejsce, które ustala na serwerze, kim jest użytkownik.
// Identyfikator pochodzi wyłącznie ze sprawdzonej sesji, nigdy z zapytania ani od modelu.

// Imię i zdjęcie ma tylko konto połączone z Google.
// `isAdmin`: adres ze sprawdzonej sesji jest w ADMIN_EMAILS. Strona używa tego do pokazywania linków,
// a o dostępie i tak decyduje serwer.
export type CurrentUser = { id: string; email: string; name: string | null; avatarUrl: string | null; isAdmin: boolean };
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
    return await verifiedSession(client, token);
  } catch (error) {
    // Wątpliwość oznacza brak dostępu.
    console.error(error);
    return null;
  }
}

async function verifiedSession(client: SupabaseClient, token: string): Promise<UserSession | null> {
  const claims = (await client.auth.getClaims(token)).data?.claims;
  if (!claims?.sub) return null;
  const email = typeof claims.email === "string" ? claims.email : "";
  const isAdmin = isAdminEmail(email, process.env.ADMIN_EMAILS);
  return { user: { id: claims.sub, email, ...accountDetails(claims.user_metadata), isAdmin }, db: createUserDb(token) };
}

// Logowanie przez Google: jednorazowy kod z adresu → sesja w ciasteczkach.
// Kod działa tylko w przeglądarce, która zaczęła logowanie (PKCE).
export async function signInWithCode(code: string): Promise<UserSession | null> {
  const client = await createAuthClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return await verifiedSession(client, data.session.access_token);
  } catch (error) {
    console.error(error);
    return null;
  }
}

// Dla stron: niezalogowana osoba trafia na /login, a po zalogowaniu wraca.
export async function requireSession(path: string): Promise<UserSession> {
  return (await getUserSession()) ?? redirect(loginPath(path));
}
