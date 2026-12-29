import Link from "next/link";
import type { CurrentUser } from "@/lib/auth";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";

const PAGES = [
  { href: "/", label: "Czat" },
  { href: "/history", label: "Historia" },
  { href: "/email-triage", label: "Maile" },
  { href: "/misje", label: "Misje" },
  { href: "/briefings", label: "Briefingi" },
  { href: "/dashboard", label: "Podróże" },
  { href: "/profile", label: "Profil" },
  { href: "/upload", label: "Baza wiedzy", adminOnly: true },
  { href: "/admin/dashboard", label: "Panel", adminOnly: true },
];

// Jeden nagłówek i jedno menu na wszystkich stronach po zalogowaniu.
// Ukrycie pozycji to tylko wygoda. Dostępu pilnuje każda strona na serwerze.
export default function PageHeader({ user, path, title, tagline }: { user: CurrentUser; path: string; title: string; tagline: string }) {
  return (
    <header className="page-top">
      <div className="top">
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
          <UserMenu user={user} />
        </div>
      </div>
      <nav className="page-nav" aria-label="Menu">
        {PAGES.filter((page) => !page.adminOnly || user.isAdmin).map(({ href, label }) =>
          href === path ? (
            <span key={href} aria-current="page">
              {label}
            </span>
          ) : (
            <Link key={href} href={href}>
              {label}
            </Link>
          ),
        )}
      </nav>
    </header>
  );
}
