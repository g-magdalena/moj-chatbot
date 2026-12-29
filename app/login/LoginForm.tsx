"use client";

import { useEffect, useState } from "react";
import { MIN_PASSWORD, authErrorMessage, checkCredentials } from "@/lib/login";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import ThemeToggle from "../ThemeToggle";

type Mode = "login" | "signup";

// `next` jest już sprawdzony na serwerze: to zawsze strona tej aplikacji.
// `problem` to komunikat po nieudanym powrocie z Google.
type Props = { next: string; isConfigured: boolean; problem: string; startMode: Mode };

export default function LoginForm({ next, isConfigured, problem, startMode }: Props) {
  const [mode, setMode] = useState<Mode>(startMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(problem);
  const [isBusy, setIsBusy] = useState(false);

  // „Wstecz” na stronie Google przywraca zapamiętany formularz, więc odblokowujemy przyciski.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => event.persisted && setIsBusy(false);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function changeMode(value: Mode) {
    setMode(value);
    setError("");
  }

  async function handleGoogle() {
    setIsBusy(true);
    setError("");
    try {
      const { error } = await getBrowserSupabase().auth.signInWithOAuth({
        provider: "google",
        options: {
          // Adres, pod którym aplikacja właśnie działa: localhost albo Vercel.
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          // Po wylogowaniu Google pyta, które konto wybrać.
          queryParams: { prompt: "select_account" },
        },
      });
      if (!error) return; // przeglądarka przechodzi na stronę Google
      setError(authErrorMessage(error));
    } catch (problem) {
      console.error(problem);
      setError(authErrorMessage({}));
    }
    setIsBusy(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    const problem = checkCredentials(email, password, mode);
    if (problem) return setError(problem);

    setIsBusy(true);
    setError("");
    const credentials = { email: email.trim(), password };
    try {
      const { auth } = getBrowserSupabase();
      const result = mode === "login" ? await auth.signInWithPassword(credentials) : await auth.signUp(credentials);
      if (!result.error && result.data.session) {
        // Pełne przejście, więc nowa osoba zaczyna z czystą stroną. Przycisk zostaje zablokowany.
        window.location.replace(next);
        return;
      }
      setError(
        result.error
          ? authErrorMessage(result.error)
          : "Konto czeka na potwierdzenie e-mailem. W Supabase wyłącz „Confirm email” albo sprawdź skrzynkę.",
      );
    } catch (problem) {
      console.error(problem);
      setError(authErrorMessage({}));
    }
    setPassword("");
    setIsBusy(false);
  }

  const submitLabel = mode === "login" ? "Zaloguj się" : "Załóż konto";
  return (
    <main className="login">
      <div className="login-card">
        <div className="top login-top">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              SN
            </span>
            <div>
              <h1>{PRODUCT_NAME}</h1>
              <p className="tagline">{PRODUCT_TAGLINE}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {isConfigured ? (
          <>
            <nav className="tabs" aria-label="Logowanie albo rejestracja">
              {(["login", "signup"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={mode === value ? "tab active" : "tab"}
                  aria-pressed={mode === value}
                  disabled={isBusy}
                  onClick={() => changeMode(value)}
                >
                  {value === "login" ? "Zaloguj się" : "Załóż konto"}
                </button>
              ))}
            </nav>

            {/* noValidate: komunikaty pokazujemy sami, po polsku. */}
            <form className="login-form" onSubmit={handleSubmit} noValidate>
              <label>
                E-mail
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                {mode === "login" ? "Hasło" : `Hasło (minimum ${MIN_PASSWORD} znaków)`}
                <input
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button type="submit" disabled={isBusy}>
                {isBusy ? "Chwileczkę…" : submitLabel}
              </button>
            </form>

            <p className="login-or">albo</p>
            <button type="button" className="secondary google-button" disabled={isBusy} onClick={handleGoogle}>
              <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
                <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
                <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
                <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
                <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
              </svg>
              Zaloguj przez Google
            </button>
          </>
        ) : (
          <p className="error" role="alert">
            Logowanie jest niedostępne: na serwerze brakuje NEXT_PUBLIC_SUPABASE_URL lub
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
          </p>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
