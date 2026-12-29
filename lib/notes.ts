import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchedAtLabel } from "./http.ts";

// Narzędzie „notatki” (lekcja 4, od lekcji 10 w tabeli notes).
// `db` to połączenie zalogowanej osoby: RLS pokazuje tylko jej wiersze, a user_id wpisuje baza.

export const MAX_NOTE_LENGTH = 500;
export const MAX_NOTES = 50; // tyle najnowszych notatek pokazuje agent

export type Note = { id: number; tresc: string; zapisano: string };
export type NotesResult =
  | { zapisano: Note; pobrano: string }
  | { notatki: Note[]; liczbaNotatek: number; pobrano: string }
  | { blad: string };
export type NotesStore = (input: { akcja: "zapisz" | "pokaz"; tresc?: string }) => Promise<NotesResult>;

const toNote = (row: { id: number; content: string; created_at: string }): Note => ({
  id: row.id,
  tresc: row.content,
  zapisano: fetchedAtLabel(new Date(row.created_at)),
});

export function createNotesStore(db: SupabaseClient, now: () => Date = () => new Date()): NotesStore {
  return async ({ akcja, tresc }) => {
    if (akcja === "pokaz") {
      const { data, error } = await db
        .from("notes")
        .select("id, content, created_at")
        .order("id", { ascending: false })
        .limit(MAX_NOTES);
      if (error) {
        console.error(`Nie odczytano notatek: ${error.message}`);
        return { blad: "Nie udało się odczytać notatek, bo baza nie odpowiada." };
      }
      const notatki = data.map(toNote).reverse();
      return { notatki, liczbaNotatek: notatki.length, pobrano: fetchedAtLabel(now()) };
    }

    const text = (tresc ?? "").trim();
    if (!text) return { blad: "Podaj treść notatki do zapisania." };
    if (text.length > MAX_NOTE_LENGTH) return { blad: `Notatka jest za długa (maks. ${MAX_NOTE_LENGTH} znaków).` };
    const { data, error } = await db.from("notes").insert({ content: text }).select("id, content, created_at").single();
    if (error) {
      console.error(`Nie zapisano notatki: ${error.message}`);
      return { blad: "Nie udało się zapisać notatki, bo baza nie odpowiada." };
    }
    const note = toNote(data);
    return { zapisano: note, pobrano: note.zapisano };
  };
}
