// Narzędzie „notatki” (lekcja 4). Na razie notatki są w pamięci serwera:
// znikną po restarcie albo gdy Vercel uruchomi nową instancję funkcji.

import { fetchedAtLabel } from "./http.ts";

export const MAX_NOTE_LENGTH = 500;
export const MAX_NOTES = 50;

export type Note = { id: number; tresc: string; zapisano: string };

export type NotesResult =
  | { zapisano: Note; liczbaNotatek: number; uwaga: string; pobrano: string }
  | { notatki: Note[]; liczbaNotatek: number; uwaga: string; pobrano: string }
  | { blad: string };

const MEMORY_NOTE = "Notatki są w pamięci serwera i mogą zniknąć po restarcie aplikacji.";

// Magazyn tworzony funkcją, żeby testy miały własny, czysty stan.
export function createNotesStore(now: () => Date = () => new Date()) {
  const notes: Note[] = [];
  let nextId = 1;

  return function handle({ akcja, tresc }: { akcja: "zapisz" | "pokaz"; tresc?: string }): NotesResult {
    if (akcja === "pokaz") {
      return { notatki: [...notes], liczbaNotatek: notes.length, uwaga: MEMORY_NOTE, pobrano: fetchedAtLabel(now()) };
    }
    if (akcja !== "zapisz") return { blad: "Nieznana akcja. Dozwolone: zapisz, pokaz." };

    const text = (tresc ?? "").trim();
    if (!text) return { blad: "Podaj treść notatki do zapisania." };
    if (text.length > MAX_NOTE_LENGTH) return { blad: `Notatka jest za długa (maks. ${MAX_NOTE_LENGTH} znaków).` };

    // Najstarsze notatki usuwamy, żeby pamięć serwera nie rosła bez końca.
    if (notes.length >= MAX_NOTES) notes.shift();
    const note: Note = { id: nextId++, tresc: text, zapisano: fetchedAtLabel(now()) };
    notes.push(note);
    return { zapisano: note, liczbaNotatek: notes.length, uwaga: MEMORY_NOTE, pobrano: note.zapisano };
  };
}

export type NotesStore = ReturnType<typeof createNotesStore>;

// Każda osoba ma własną listę. Klucz to identyfikator ze sprawdzonej sesji.
const stores = new Map<string, NotesStore>();

export function notesFor(userId: string): NotesStore {
  let store = stores.get(userId);
  if (!store) stores.set(userId, (store = createNotesStore()));
  return store;
}
