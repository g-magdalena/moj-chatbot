"use client";

import { useEffect, useState } from "react";

// Przełącznik trybu jasnego i ciemnego (lekcja 4, warsztat 0, poziom standard).
// Bez wyboru obowiązuje ustawienie systemu. Kliknięcie zapisuje wybór w przeglądarce
// (localStorage) i ustawia data-theme na <html>, z którego korzysta CSS.

export const THEME_STORAGE_KEY = "theme";
type Theme = "light" | "dark";

function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null; // np. tryb prywatny z zablokowanym localStorage
  }
}

export default function ThemeToggle() {
  // null do czasu pierwszego renderu w przeglądarce (na serwerze nie znamy motywu).
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(savedTheme() ?? systemTheme());

    // Bez zapisanego wyboru przełącznik podąża za zmianą motywu w systemie.
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (!savedTheme()) setTheme(systemTheme());
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const next: Theme = (theme ?? systemTheme()) === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Bez zapisu wybór działa do odświeżenia strony.
    }
    setTheme(next);
  }

  const isDark = theme === "dark";
  const label = isDark ? "Włącz tryb jasny" : "Włącz tryb ciemny";

  return (
    <button
      type="button"
      className="secondary theme-toggle"
      onClick={toggle}
      aria-label={label}
      title={label}
      suppressHydrationWarning
    >
      <span aria-hidden="true">{theme === null ? "◐" : isDark ? "☀️" : "🌙"}</span>
    </button>
  );
}
