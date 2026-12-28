// Typy i nazwy kart dashboardu, wspólne dla serwera i przeglądarki.

export const SOURCES = [
  { id: "pogoda", nazwa: "Pogoda", ikona: "🌤️", zrodlo: "Open-Meteo" },
  { id: "waluty", nazwa: "Waluty", ikona: "💱", zrodlo: "NBP" },
  { id: "swieta", nazwa: "Święta", ikona: "🎄", zrodlo: "Nager.Date" },
  { id: "wikipedia", nazwa: "Wikipedia", ikona: "📖", zrodlo: "pl.wikipedia.org" },
  { id: "czas", nazwa: "Czas", ikona: "🕒", zrodlo: "baza stref czasowych IANA" },
] as const;

export type SourceId = (typeof SOURCES)[number]["id"];

export const isSourceId = (value: unknown): value is SourceId => SOURCES.some((source) => source.id === value);

export type TravelCard =
  | { id: SourceId; stan: "ok"; wartosc: string; szczegoly: string[]; link?: string; pobrano: string }
  | { id: SourceId; stan: "brak"; powod: string; nieznaneMiejsce?: boolean };
