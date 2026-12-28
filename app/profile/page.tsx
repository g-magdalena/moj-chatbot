import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import type { Profile } from "@/lib/profile";
import { loadProfile } from "@/lib/profile-store";
import { getDb } from "@/lib/supabase";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import ProfileEditor from "./ProfileEditor";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const user = await requireUser("/profile");

  let profile: Profile | null = null;
  try {
    profile = await loadProfile(getDb());
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat profile">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Profil</h1>
            <p className="tagline">To agent o Tobie pamięta</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <Link className="secondary" href="/history">
            Historia
          </Link>
          <UserMenu user={user} />
        </div>
      </header>
      {profile ? (
        <ProfileEditor initial={profile} />
      ) : (
        <p className="error" role="alert">
          Nie udało się wczytać profilu z bazy. Odśwież stronę za chwilę.
        </p>
      )}
    </main>
  );
}
