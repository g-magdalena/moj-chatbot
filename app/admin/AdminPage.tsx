import Link from "next/link";
import type { ReactNode } from "react";
import ThemeToggle from "@/app/ThemeToggle";
import UserMenu from "@/app/UserMenu";
import type { CurrentUser } from "@/lib/auth";
import { reportEvent } from "@/lib/usage";

const TABS = [
  { href: "/admin/dashboard", label: "Użycie" },
  { href: "/admin/users", label: "Użytkownicy" },
  { href: "/admin/security", label: "Bezpieczeństwo" },
];

// Najpierw rola, potem dane. Konto spoza ADMIN_EMAILS: serwer niczego nie czyta i zapisuje próbę wejścia.
// null = brak dostępu albo awaria. Komunikat dobiera AdminPage.
export async function loadForAdmin<T>(user: CurrentUser, attempt: string, load: () => Promise<T>): Promise<T | null> {
  if (!user.isAdmin) {
    await reportEvent(user, "brak dostępu", attempt);
    return null;
  }
  try {
    return await load();
  } catch (error) {
    console.error(error);
    return null;
  }
}

// Wspólny wygląd stron panelu. `children` równe null oznacza, że danych nie ma.
export default function AdminPage({
  user,
  path,
  title,
  tagline,
  children,
}: {
  user: CurrentUser;
  path: string;
  title: string;
  tagline: string;
  children: ReactNode;
}) {
  return (
    <main className="chat admin">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>{title}</h1>
            <p className="tagline">{tagline}</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <UserMenu user={user} />
        </div>
      </header>

      {user.isAdmin && (
        <nav className="tabs" aria-label="Panel administratora">
          {TABS.map(({ href, label }) => (
            <Link key={href} className={href === path ? "tab active" : "tab"} aria-current={href === path ? "page" : undefined} href={href}>
              {label}
            </Link>
          ))}
        </nav>
      )}

      {children ?? (
        <p className="error" role="alert">
          {user.isAdmin
            ? "Nie udało się wczytać danych panelu. Odśwież stronę za chwilę."
            : "Brak dostępu. Ten panel jest tylko dla administratora."}
        </p>
      )}
    </main>
  );
}
