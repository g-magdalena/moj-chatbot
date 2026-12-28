import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loginPath } from "./login";
import { publicSupabaseConfig } from "./supabase-config";

// Jedyne miejsce, które ustala na serwerze, kim jest użytkownik.
// Identyfikator pochodzi wyłącznie ze sprawdzonej sesji, nigdy z zapytania ani od modelu.

export type CurrentUser = { id: string; email: string };

// Klient działający jako zalogowana osoba (klucz publishable + jej sesja z ciasteczek).
// Nowy przy każdym zapytaniu, żeby sesje różnych osób nigdy się nie zmieszały.
export async function createUserClient() {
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

// getClaims sprawdza podpis i ważność sesji. Samo ciasteczko można podrobić.
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Poza try: Next.js zgłasza tędy własny sygnał, że strona zależy od ciasteczek.
  const client = await createUserClient();
  if (!client) return null;
  try {
    const claims = (await client.auth.getClaims()).data?.claims;
    if (!claims?.sub) return null;
    return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
  } catch (error) {
    // Wątpliwość oznacza brak dostępu.
    console.error(error);
    return null;
  }
}

// Dla stron: niezalogowana osoba trafia na /login, a po zalogowaniu wraca.
export async function requireUser(path: string): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect(loginPath(path));
}
