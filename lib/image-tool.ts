import { tool } from "ai";
import { z } from "zod";
import { MAX_IMAGE_PROMPT, describeImageError } from "./images.ts";
import type { OnUsage } from "./rate-limit.ts";

// Narzędzie agenta „wygenerujObraz” (lekcja 3, warsztat 3).
// Pełny obraz trafia do przeglądarki, a model dostaje tylko krótki tekst (toModelOutput),
// żeby nie przesyłać mu całego pliku przy każdym kolejnym kroku i wiadomości.

export type GeneratedImageOutput =
  | { ok: true; opis: string; image: string; modelId: string | null }
  | { ok: false; opis: string; blad: string };

// Funkcja, która faktycznie generuje obraz. W aplikacji to generateImage z OpenRouter,
// w testach — udawana wersja bez sieci.
export type ImageGenerator = (opis: string, onUsage: OnUsage) => Promise<{ image: string; modelId: string | null }>;

// Zgoda na płatne wywołanie: odmowa (np. wyczerpany limit) albo licznik, do którego trafi zużycie.
export type AllowImage = () => Promise<{ ok: true; onUsage: OnUsage } | { ok: false; message: string }>;

export function createImageTool(
  generate: ImageGenerator,
  allow: AllowImage = async () => ({ ok: true, onUsage: async () => {} }),
) {
  return tool({
    description:
      "Generuje obraz (grafikę, logo, plakat, baner, ilustrację) na podstawie opisu po polsku. " +
      "Użyj, gdy użytkownik prosi o obraz lub grafikę. W opisie podaj, co ma być na obrazie, styl, kolory i format.",
    inputSchema: z.object({
      opis: z.string().min(1).max(MAX_IMAGE_PROMPT).describe("Dokładny opis obrazu, do 500 znaków."),
    }),
    execute: async ({ opis }): Promise<GeneratedImageOutput> => {
      const allowed = await allow();
      if (!allowed.ok) return { ok: false, opis, blad: allowed.message };
      try {
        const { image, modelId } = await generate(opis, allowed.onUsage);
        return { ok: true, opis, image, modelId };
      } catch (error) {
        console.error(error);
        return { ok: false, opis, blad: describeImageError(error).message };
      }
    },
    // Do modelu wraca tylko krótka informacja, bez pliku obrazu.
    toModelOutput: ({ output }) => ({
      type: "text",
      value: output.ok ? "obraz wygenerowany" : `nie udało się wygenerować obrazu: ${output.blad}`,
    }),
  });
}

type PartLike = { type: string; output?: unknown };
type MessageLike = { parts?: PartLike[] };

// Przed wysłaniem historii na serwer usuwamy z niej pliki wygenerowanych obrazów.
// Model i tak ich nie dostaje, a bez tego zapytanie szybko przekroczyłoby limit 4,5 MB.
export function withoutGeneratedImageData<T extends MessageLike>(messages: T[]): T[] {
  return messages.map((message) => {
    if (!Array.isArray(message.parts)) return message;
    const parts = message.parts.map((part) => {
      const output = part.output as { image?: unknown } | undefined;
      if (part.type !== "tool-wygenerujObraz" || !output?.image) return part;
      return { ...part, output: { ...output, image: undefined } };
    });
    return { ...message, parts };
  });
}
