import { APICallError, NoImageGeneratedError, RetryError } from "ai";

// Obrazy w czacie (lekcja 3, warsztat 2): zdjęcia od użytkownika (Vision)
// i generowanie obrazu. Funkcje są czyste, żeby dało się je przetestować bez modelu.

export const IMAGE_MODEL_ID = "google/gemini-3.1-flash-image-preview"; // Nano Banana 2
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_IMAGE_PROMPT = 500;

// Podpowiedzi opisów obrazu pod polem wiadomości, dopasowane do Studio Nova
// (konsultacje online). Kliknięcie wpisuje opis do pola, nie wysyła go od razu.
export const IMAGE_PROMPT_SUGGESTIONS = [
  "Grafika na post: konsultacja online przy laptopie, spokojne biuro, ciepłe kolory, napis „Studio Nova”",
  "Baner promocyjny: „Konsultacja online 45 minut”, minimalistyczny styl, granat i złoto",
  "Ikona do strony: dymek rozmowy i zegar, płaski styl, dwa kolory, białe tło",
] as const;

// Nazwa pliku do pobrania na podstawie typu obrazu, np. studio-nova-obraz.png.
export function downloadFilename(dataUrl: string, base = "studio-nova-obraz"): string {
  const type = /^data:image\/([a-z0-9.+-]+);/i.exec(dataUrl)?.[1]?.toLowerCase();
  const ext = type === "jpeg" ? "jpg" : type && /^(png|jpg|webp|gif)$/.test(type) ? type : "png";
  return `${base}.${ext}`;
}

// Sprawdzenie pliku po stronie przeglądarki, zanim cokolwiek zostanie wysłane.
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Ten format nie jest obsługiwany. Dodaj zdjęcie JPG, PNG albo WEBP.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Zdjęcie jest za duże. Maksymalny rozmiar to 4 MB.";
  }
  return null;
}

// Na serwer przepuszczamy tylko zdjęcia wklejone jako dane (data URL) w dozwolonym formacie.
// Adresy http(s) odrzucamy, żeby serwer nie pobierał plików z dowolnych stron.
const DATA_IMAGE_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

type PartLike = { type: string; url?: unknown; mediaType?: unknown };
type MessageLike = { role: string; parts?: PartLike[] };

export function onlySafeImageParts<T extends MessageLike>(messages: T[]): T[] {
  return messages.map((message) => {
    if (!Array.isArray(message.parts)) return message;
    const parts = message.parts.filter(
      (part) =>
        part.type !== "file" ||
        (message.role === "user" && typeof part.url === "string" && DATA_IMAGE_URL.test(part.url)),
    );
    return { ...message, parts };
  });
}

// Treść zapytania do /api/image: tylko opis obrazu, maksymalnie 500 znaków.
export function readImagePrompt(body: unknown): { prompt: string } | { error: string } {
  const raw = (body as { prompt?: unknown } | null)?.prompt;
  const prompt = typeof raw === "string" ? raw.trim() : "";
  if (!prompt) return { error: "Wpisz opis obrazu." };
  if (prompt.length > MAX_IMAGE_PROMPT) {
    return { error: `Opis obrazu jest za długi (maks. ${MAX_IMAGE_PROMPT} znaków).` };
  }
  return { prompt };
}

// Błąd generowania obrazu zamieniamy na zrozumiały komunikat po polsku.
export function describeImageError(error: unknown): { status: number; message: string } {
  if (NoImageGeneratedError.isInstance(error)) {
    return {
      status: 502,
      message: "Model nie zwrócił obrazu. Spróbuj innego opisu albo ponów za chwilę.",
    };
  }
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause)) {
    switch (cause.statusCode) {
      case 400:
      case 404:
        return {
          status: 503,
          message: "Model obrazów jest niedostępny dla tego klucza. Zgłoś to prowadzącemu.",
        };
      case 401:
      case 403:
        return { status: 503, message: "OpenRouter odrzucił klucz albo nie daje dostępu do modelu obrazów." };
      case 402:
        return { status: 503, message: "Brak środków na koncie OpenRouter, żeby wygenerować obraz." };
      case 429:
        return { status: 503, message: "Za dużo zleceń naraz. Spróbuj ponownie za chwilę." };
      default:
        return { status: 502, message: "Model obrazów chwilowo nie odpowiada. Spróbuj ponownie za chwilę." };
    }
  }
  return { status: 502, message: "Nie udało się wygenerować obrazu. Spróbuj ponownie za chwilę." };
}
