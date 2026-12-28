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
    if (url.pathname.startsWith("//") || /^\/(login|api)(\/|$)/.test(url.pathname)) return "/";
    return url.pathname + url.search;
  } catch {
    return "/";
  }
}

export function loginPath(next: string): string {
  const path = safeNextPath(next);
  return path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`;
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
