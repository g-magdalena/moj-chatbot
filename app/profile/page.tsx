import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import type { Profile } from "@/lib/profile";
import { loadProfile } from "@/lib/profile-store";
import PageHeader from "../PageHeader";
import ProfileEditor from "./ProfileEditor";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const { user, db } = await requireSession("/profile");

  let profile: Profile | null = null;
  try {
    profile = await loadProfile(db);
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat profile">
      <PageHeader user={user} path="/profile" title="Profil" tagline="To agent o Tobie pamięta" />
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
