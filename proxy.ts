import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { isLandingRequest, loginPath, oauthProblem } from "@/lib/login";
import { publicSupabaseConfig } from "@/lib/supabase-config";

// Odświeża sesję Supabase i przenosi niezalogowanych na /login. Wyjątek: strona powitalna pod „/”.
// To pierwsza linia: każda strona i każdy endpoint i tak sprawdzają użytkownika same.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let isLoggedIn = false;

  const config = publicSupabaseConfig();
  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          const previous = response.headers;
          response = NextResponse.next({ request });
          // Biblioteka podaje te nagłówki tylko raz, więc przenosimy je z poprzedniej odpowiedzi.
          for (const name of ["cache-control", "expires", "pragma"]) {
            const value = previous.get(name);
            if (value) response.headers.set(name, value);
          }
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        },
      },
    });
    // Nic nie wstawiaj między utworzeniem klienta a getClaims (zalecenie Supabase).
    const { data } = await supabase.auth.getClaims().catch(() => ({ data: null }));
    isLoggedIn = Boolean(data?.claims.sub);
  }

  const { pathname, searchParams } = request.nextUrl;
  // Endpointy same odpowiadają 401. Przekierowanie zepsułoby odpowiedź w JSON.
  if (isLoggedIn || pathname === "/login" || pathname.startsWith("/api/")) return response;
  // Strona powitalna: sama sprawdza sesję i nie pokazuje żadnych danych.
  if (isLandingRequest(pathname, searchParams)) return response;

  // Gdy Supabase nie zna adresu powrotu, odsyła z błędem na stronę główną.
  const problem = pathname === "/" ? oauthProblem(searchParams) : null;
  const params = new URLSearchParams(problem ? undefined : searchParams);
  params.delete("_rsc");
  const query = params.toString();
  const redirect = NextResponse.redirect(new URL(loginPath(query ? `${pathname}?${query}` : pathname, problem ?? undefined), request.url));
  // Usunięte ciasteczka wygasłej sesji muszą dotrzeć do przeglądarki także przy przekierowaniu.
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Cache-Control", "no-store");
  return redirect;
}

export const config = {
  // Ikony, podgląd linku i manifest są publiczne: pobierają je przeglądarki i komunikatory bez logowania.
  // /auth/callback samo zakłada sesję i nie może stracić ciasteczka rozpoczętego logowania.
  matcher: ["/((?!_next/|auth/callback$|favicon.ico$|icon/[a-z0-9]+$|apple-icon$|opengraph-image$|manifest.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
