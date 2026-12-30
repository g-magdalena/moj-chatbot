// Kształt misji i jej wyniku (lekcja 8). Same typy, więc działają też w przeglądarce.

// `wiersze` zamienia pole w duże pole na wklejony tekst, a `przyklad` dodaje przycisk z gotowym tekstem.
export type MissionField = { nazwa: string; etykieta: string; podpowiedz: string; maks: number; wiersze?: number; przyklad?: string };
// Kontrakt misji: pięć linijek pokazywanych pod jej nazwą.
export type MissionContract = { cel: string; wejscie: string; narzedzia: string; wynik: string; kontrola: string };
export type MissionInfo = { id: string; nazwa: string; opis: string; kontrakt: MissionContract; pola: MissionField[] };

// Tekst z numerami źródeł z listy pod wynikiem.
export type Cited = { tekst: string; zrodla: number[] };
// Strona z internetu ma adres, a dokument z bazy wiedzy i wynik narzędzia mają cytat.
export type Source = { numer: number; tytul: string; url?: string; cytat?: string };

export type MissionSection =
  | { typ: "tekst"; tytul: string; tekst: string }
  | { typ: "szkic"; tytul: string; tekst: string }
  | { typ: "lista"; tytul: string; punkty: Cited[] }
  | { typ: "tabela"; tytul: string; kolumny: string[]; wiersze: { nazwa: string; komorki: Cited[] }[] };

export type MissionResult = { sekcje: MissionSection[]; zrodla: Source[]; uwagi: string[]; wykonano: string };
