import { tool } from "ai";
import { z } from "zod";
import { MAX_YEAR, MIN_YEAR, getHolidays } from "./holidays.ts";
import { getWeather } from "./weather.ts";

// Własne narzędzia modelu (lekcja 3, warsztat 1, poziom standard).
// Wykonują się na naszym serwerze, nie u dostawcy modelu.

const TIME_ZONE = "Europe/Warsaw";

// Czysta funkcja, żeby dało się ją przetestować bez modelu.
export function getCurrentTime(now: Date = new Date()) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pl-PL", { timeZone: TIME_ZONE, ...options }).format(now);

  return {
    data: new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(now), // RRRR-MM-DD
    dzienTygodnia: part({ weekday: "long" }),
    godzina: part({ hour: "2-digit", minute: "2-digit" }),
    strefaCzasowa: TIME_ZONE,
  };
}

export const aktualnyCzas = tool({
  description:
    "Zwraca dzisiejszą datę (RRRR-MM-DD), dzień tygodnia i aktualną godzinę w Polsce (Europe/Warsaw). " +
    "Użyj, gdy pytanie dotyczy dnia dzisiejszego, jutra, wczoraj, konkretnego dnia tygodnia, " +
    "godziny albo liczenia dni („za ile dni”, „ile zostało do…”, „jaki dzień będzie…”).",
  inputSchema: z.object({}),
  execute: async () => getCurrentTime(),
});

export const pogoda = tool({
  description:
    "Sprawdza aktualną pogodę i prognozę (do 7 dni) dla podanej miejscowości. Dane z Open-Meteo. " +
    "Użyj, gdy pytanie dotyczy pogody, temperatury, opadów lub tego, czy np. warto wyjść, jechać, ubrać się cieplej. " +
    "Zwraca też datę pobrania danych. Gdy zwróci pole „blad”, przekaż ten komunikat użytkownikowi.",
  inputSchema: z.object({
    miasto: z.string().describe("Nazwa miejscowości, np. „Kraków” albo „Gdańsk”."),
    dni: z
      .number()
      .int()
      .min(1)
      .max(7)
      .optional()
      .describe("Ile dni prognozy, licząc od dziś (1–7). Domyślnie 3."),
  }),
  execute: async ({ miasto, dni }) => getWeather({ miasto, dni }),
});

export const swietaWPolsce = tool({
  description:
    "Zwraca dni ustawowo wolne od pracy w Polsce (data, polska nazwa święta, dzień tygodnia) " +
    "dla podanego roku i opcjonalnie miesiąca. Dane z Nager.Date. W te dni Studio Nova nie prowadzi konsultacji. " +
    "Użyj, gdy pytanie dotyczy świąt, dni wolnych, długich weekendów albo dostępności konsultacji w danym okresie. " +
    "Gdy zwróci pole „blad”, przekaż ten komunikat użytkownikowi.",
  inputSchema: z.object({
    rok: z.number().int().min(MIN_YEAR).max(MAX_YEAR).describe("Rok, np. 2026."),
    miesiac: z.number().int().min(1).max(12).optional().describe("Miesiąc 1–12. Pomiń, aby dostać cały rok."),
  }),
  execute: async ({ rok, miesiac }) => getHolidays({ rok, miesiac }),
});
