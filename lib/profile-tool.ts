import { tool } from "ai";
import { z } from "zod";
import { MAX_FACT_KEY, MAX_FACT_VALUE, MAX_NAME, type Profile, type ProfileChange } from "./profile.ts";

export type SaveProfile = (change: ProfileChange) => Promise<{ profile: Profile } | { blad: string }>;

// Narzędzie zapiszProfil: agent zapamiętuje to, co użytkownik powiedział o sobie wprost.
export function createProfileTool(save: SaveProfile) {
  // Zapisy idą po kolei. Dwa równoległe wywołania nadpisałyby sobie nawzajem fakty.
  let queue: Promise<unknown> = Promise.resolve();

  return tool({
    description:
      "Zapamiętuje na stałe imię użytkownika i trwałe fakty, które powiedział o sobie wprost (miasto, ulubione jedzenie, " +
      "styl odpowiedzi). Nowy fakt nie kasuje starych. Nie używaj dla domysłów, planów, żartów, danych klientów, " +
      "haseł, kluczy ani danych wrażliwych. Gdy zwróci pole „blad”, przekaż je i nie potwierdzaj zapisu.",
    inputSchema: z.object({
      imie: z.string().min(1).max(MAX_NAME).optional().describe("Imię użytkownika w mianowniku, np. „Ada”."),
      fakty: z
        .array(
          z.object({
            nazwa: z.string().min(1).max(MAX_FACT_KEY).describe("Krótka nazwa, np. „miasto”, „ulubione jedzenie”, „styl odpowiedzi”."),
            wartosc: z.string().min(1).max(MAX_FACT_VALUE).describe("Wartość w mianowniku, np. „Toruń”, „pierogi”, „krótkie”."),
          }),
        )
        .max(10)
        .optional()
        .describe("Pozostałe fakty jako pary nazwa–wartość."),
    }),
    execute: async ({ imie, fakty }) => {
      if (!imie && !fakty?.length) return { blad: "Nie podano niczego do zapamiętania." };
      const work = queue.then(async () => {
        try {
          const result = await save({ name: imie, set: fakty });
          if ("blad" in result) return result;
          return { zapisano: { ...(imie && { imie }), ...(fakty?.length && { fakty }) }, profil: result.profile };
        } catch (error) {
          console.error(error);
          return { blad: "Nie udało się zapisać w profilu, bo baza nie odpowiada." };
        }
      });
      queue = work;
      return work;
    },
  });
}
