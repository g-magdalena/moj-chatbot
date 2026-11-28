"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ThemeToggle from "./ThemeToggle";

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || isBusy) return;
    setIsBusy(true);
    setError("");

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Nie udało się zalogować.");
    } catch {
      setError("Brak połączenia z serwerem.");
    } finally {
      setIsBusy(false);
      setPassword("");
    }
  }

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
      <p className="login-hint">Wpisz hasło, żeby rozpocząć rozmowę.</p>
      <form className="composer" onSubmit={handleSubmit}>
        <input
          type="password"
          placeholder="Wpisz hasło"
          aria-label="Wpisz hasło"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" disabled={!password || isBusy}>
          {isBusy ? "Sprawdzam…" : "Wejdź"}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      </div>
    </main>
  );
}
