"use client";

import { useEffect, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import Avatar from "./Avatar";

// Znika od razu z ekranu, a pełne przeładowanie czyści pamięć strony (rozmowę, historię, profil).
// `replace` usuwa bieżącą stronę z historii przeglądarki.
function leave(path: string) {
  document.body.hidden = true;
  window.location.replace(path);
}

// Kto jest zalogowany i przycisk „Wyloguj”. Pilnuje też, żeby na ekranie nie zostały cudze dane.
export default function UserMenu({ user }: { user: CurrentUser }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Przeglądarka może po „Wstecz” pokazać zapamiętany obraz strony. Wtedy pytamy serwer od nowa.
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      document.body.hidden = true;
      window.location.reload();
    };
    window.addEventListener("pageshow", onPageShow);

    // Wylogowanie albo zmiana konta w innej karcie.
    const { data } = getBrowserSupabase().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") leave("/login");
      else if (session && session.user.id !== user.id) leave("/");
    });
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      data.subscription.unsubscribe();
    };
  }, [user.id]);

  async function handleLogout() {
    setIsBusy(true);
    setError("");
    // "local": wylogowuje tę przeglądarkę, a nie wszystkie urządzenia tej osoby.
    const result = await getBrowserSupabase()
      .auth.signOut({ scope: "local" })
      .catch((problem: Error) => ({ error: problem }));
    if (!result.error) return leave("/login");
    setError("Nie udało się wylogować. Spróbuj ponownie.");
    setIsBusy(false);
  }

  return (
    <div className="user-menu">
      <Avatar url={user.avatarUrl} label={user.name ?? user.email} />
      <span className="user-email" title={user.email}>
        {user.name ?? user.email}
      </span>
      <button type="button" className="secondary" disabled={isBusy} onClick={handleLogout}>
        {isBusy ? "Chwileczkę…" : "Wyloguj"}
      </button>
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
