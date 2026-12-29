// Zasady logowania bez zależności od serwera i przeglądarki, więc można je testować osobno.

export const MIN_PASSWORD = 8;

// Adres powrotu po zalogowaniu. Przyjmujemy tylko strony tej aplikacji, bo ktoś mógłby
// wysłać link /login?next=https://zla-strona.pl i przejąć osobę tuż po zalogowaniu.
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value) || /[\\\u0000-\u001f]/.test(value)) return "/";
  try {
    const url = new URL(value, "http://aplikacja.invalid");
    if (url.origin !== "http://aplikacja.invalid") return "/";
    // „/a/..//zla-strona.pl” po uproszczeniu zaczyna się od „//”, a to już obcy adres.
    if (url.pathname.startsWith("//") || /^\/(login|api|auth)(\/|$)/.test(url.pathname)) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

export function loginPath(next: string, problem?: LoginProblem): string {
  const path = safeNextPath(next);
  const params = [path !== "/" && `next=${encodeURIComponent(path)}`, problem && `blad=${problem}`].filter(Boolean);
  return params.length > 0 ? `/login?${params.join("&")}` : "/login";
}

// Jedyna strona aplikacji bez logowania: powitalna pod „/”. Link do rozmowy (/?rozmowa=5) dalej wymaga konta.
export const isLandingRequest = (pathname: string, params: URLSearchParams): boolean =>
  pathname === "/" && !params.has("rozmowa") && oauthProblem(params) === null;

// Nieudane logowanie przez Google. W adresie jest tylko krótki kod, więc nikt nie podstawi własnego tekstu.
const LOGIN_PROBLEMS = {
  anulowano: "Logowanie przez Google zostało anulowane. Możesz spróbować ponownie albo użyć e-maila i hasła.",
  rejestracja: "Zakładanie nowych kont jest teraz wyłączone.",
  blokada: "To konto jest zablokowane. Skontaktuj się z administratorem.",
  google: "Nie udało się zalogować przez Google. Spróbuj ponownie.",
};
export type LoginProblem = keyof typeof LOGIN_PROBLEMS;

export function loginProblemMessage(value: unknown): string {
  return typeof value === "string" && Object.hasOwn(LOGIN_PROBLEMS, value) ? LOGIN_PROBLEMS[value as LoginProblem] : "";
}

// Błąd, z którym Supabase odsyła do aplikacji. „access_denied” oznacza rezygnację na ekranie Google.
export function oauthProblem(params: URLSearchParams): LoginProblem | null {
  const error = params.get("error");
  const code = params.get("error_code");
  if (!error && !code) return null;
  if (code === "signup_disabled") return "rejestracja";
  if (code === "user_banned") return "blokada";
  return error === "access_denied" ? "anulowano" : "google";
}

// Imię i zdjęcie z danych konta. Tylko do wyświetlania: użytkownik może te dane zmienić,
// więc nigdy nie decydują o dostępie.
export function accountDetails(metadata: unknown): { name: string | null; avatarUrl: string | null } {
  const data = (metadata ?? {}) as Record<string, unknown>;
  const text = (...keys: string[]) => {
    const found = keys.map((key) => data[key]).find((value) => typeof value === "string" && value.trim());
    return typeof found === "string" ? found.trim() : null;
  };
  const avatarUrl = text("avatar_url", "picture");
  return {
    // Google podaje imię razem z nazwiskiem, a agent wita samym imieniem.
    name: text("full_name", "name")?.split(/\s+/)[0].slice(0, 60) ?? null,
    avatarUrl: avatarUrl?.startsWith("https://") ? avatarUrl : null,
  };
}

export function checkCredentials(email: string, password: string, mode: "login" | "signup"): string | null {
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Wpisz poprawny adres e-mail.";
  if (!password) return "Wpisz hasło.";
  if (mode === "signup" && password.length < MIN_PASSWORD) return `Hasło musi mieć co najmniej ${MIN_PASSWORD} znaków.`;
  return null;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Nieprawidłowy e-mail lub hasło.",
  user_already_exists: "Konto z tym adresem już istnieje. Przejdź do zakładki „Zaloguj się”.",
  email_exists: "Konto z tym adresem już istnieje. Przejdź do zakładki „Zaloguj się”.",
  user_banned: "To konto jest zablokowane. Skontaktuj się z administratorem.",
  weak_password: `Hasło jest za słabe. Użyj co najmniej ${MIN_PASSWORD} znaków, najlepiej liter i cyfr.`,
  email_address_invalid: "Ten adres e-mail nie jest przyjmowany. Podaj inny.",
  validation_failed: "Sprawdź adres e-mail i hasło.",
  email_not_confirmed: "To konto czeka na potwierdzenie adresu e-mail.",
  signup_disabled: "Zakładanie nowych kont jest teraz wyłączone.",
  email_provider_disabled: "Logowanie e-mailem jest teraz wyłączone.",
  over_request_rate_limit: "Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.",
  over_email_send_rate_limit: "Za dużo prób. Odczekaj godzinę i spróbuj ponownie.",
};

export function authErrorMessage(error: { code?: string; status?: number; name?: string }): string {
  if (error.name === "AuthRetryableFetchError") return "Brak połączenia z serwerem logowania. Spróbuj ponownie.";
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  if (error.status === 429) return MESSAGES.over_request_rate_limit;
  return "Nie udało się zalogować. Spróbuj ponownie za chwilę.";
}
