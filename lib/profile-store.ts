import type { SupabaseClient } from "@supabase/supabase-js";
import { type Profile, type ProfileChange, applyChange, profileFromRow } from "./profile.ts";

// Odczyt i zapis profilu w tabeli user_profiles. Tylko serwer, po sprawdzeniu sesji.
// Każda osoba ma jeden wiersz: pilnuje tego unikalny user_id, a RLS pokazuje tylko własny.
// Kolumnę user_id wypełnia sama baza na podstawie sesji.

export async function loadProfile(db: SupabaseClient): Promise<Profile> {
  const { data, error } = await db.from("user_profiles").select("name, preferences").maybeSingle();
  if (error) throw new Error(`Nie odczytano profilu: ${error.message}`);
  return profileFromRow(data);
}

export async function changeProfile(
  db: SupabaseClient,
  change: ProfileChange,
): Promise<{ profile: Profile } | { blad: string }> {
  const result = applyChange(await loadProfile(db), change);
  if ("blad" in result) return result;
  const { error } = await db.from("user_profiles").upsert(result.profile, { onConflict: "user_id" });
  if (error) throw new Error(`Nie zapisano profilu: ${error.message}`);
  return result;
}

export async function clearProfile(db: SupabaseClient, userId: string): Promise<void> {
  const { error } = await db.from("user_profiles").delete().eq("user_id", userId);
  if (error) throw new Error(`Nie wyczyszczono profilu: ${error.message}`);
}
