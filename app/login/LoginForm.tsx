"use client";

import { useState } from "react";
import { MIN_PASSWORD, authErrorMessage, checkCredentials } from "@/lib/login";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import ThemeToggle from "../ThemeToggle";

type Mode = "login" | "signup";

// `next` jest już sprawdzony na serwerze: to zawsze strona tej aplikacji.
export default function LoginForm({ next, isConfigured }: { next: string; isConfigured: boolean }) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  function changeMode(value: Mode) {
    setMode(value);
    setError("");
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
              <h1>Mój chatbot</h1>
              <p className="tagline">Asystent Studio Nova</p>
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
