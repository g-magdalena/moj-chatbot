"use client";

import { useEffect } from "react";
import ThemeToggle from "./ThemeToggle";

// Nieoczekiwany błąd strony. Szczegóły trafiają do konsoli, a nie na ekran.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="login">
      <div className="login-card">
        <h1>Coś poszło nie tak</h1>
        <p className="login-hint">Strona się nie wczytała. Spróbuj ponownie, a jeśli to nie pomoże, wróć za kilka minut.</p>
        <div className="composer-actions">
          <button type="button" className="secondary" onClick={() => retry()}>
            Spróbuj ponownie
          </button>
          {/* Zwykły link, a nie Link: po błędzie chcemy wczytać aplikację od nowa. */}
          <a className="secondary" href="/">
            Strona główna
          </a>
          <ThemeToggle />
        </div>
      </div>
    </main>
  );
}
