import { tool } from "ai";
import { z } from "zod";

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
