// Kształt misji i jej wyniku (lekcja 8). Same typy, więc działają też w przeglądarce.

export type MissionField = { nazwa: string; etykieta: string; podpowiedz: string; maks: number };
export type MissionInfo = { id: string; nazwa: string; opis: string; pola: MissionField[] };

// Tekst z numerami źródeł z listy pod wynikiem.
export type Cited = { tekst: string; zrodla: number[] };
export type Source = { numer: number; url: string; tytul: string };

export type MissionSection =
  | { typ: "tekst"; tytul: string; tekst: string }
  | { typ: "lista"; tytul: string; punkty: Cited[] }
  | { typ: "tabela"; tytul: string; kolumny: string[]; wiersze: { nazwa: string; komorki: Cited[] }[] };

export type MissionResult = { sekcje: MissionSection[]; zrodla: Source[]; uwagi: string[]; wykonano: string };
