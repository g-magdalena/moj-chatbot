import type { SupabaseClient } from "@supabase/supabase-js";
import { type Profile, type ProfileChange, applyChange, profileFromRow } from "./profile.ts";

// Odczyt i zapis profilu w tabeli user_profiles. Tylko serwer, po sprawdzeniu sesji.
// Stały numer wiersza gwarantuje, że profil jest jeden: baza nie przyjmie drugiego z tym samym id.
const OWNER_ID = 1;

export async function loadProfile(db: SupabaseClient): Promise<Profile> {
  const { data, error } = await db.from("user_profiles").select("name, preferences").eq("id", OWNER_ID).maybeSingle();
  if (error) throw new Error(`Nie odczytano profilu: ${error.message}`);
  return profileFromRow(data);
}

export async function changeProfile(
  db: SupabaseClient,
  change: ProfileChange,
): Promise<{ profile: Profile } | { blad: string }> {
  const result = applyChange(await loadProfile(db), change);
  if ("blad" in result) return result;
  const { error } = await db.from("user_profiles").upsert({ id: OWNER_ID, ...result.profile });
  if (error) throw new Error(`Nie zapisano profilu: ${error.message}`);
  return result;
}

export async function clearProfile(db: SupabaseClient): Promise<void> {
  const { error } = await db.from("user_profiles").delete().eq("id", OWNER_ID);
  if (error) throw new Error(`Nie wyczyszczono profilu: ${error.message}`);
}
