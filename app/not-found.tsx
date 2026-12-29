import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "./ThemeToggle";

export const metadata: Metadata = { title: "Nie ma takiej strony" };

export default function NotFound() {
  return (
    <main className="login">
      <div className="login-card">
        <h1>Nie ma takiej strony</h1>
        <p className="login-hint">Adres jest nieaktualny albo ma literówkę.</p>
        <div className="composer-actions">
          <Link className="secondary" href="/">
            Strona główna
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </main>
  );
}
