import { MAX_TASK_MS, type RunMetadata } from "./agent-limits.ts";
import { partialFindings } from "./agent-steps.ts";

// Zamiana wiadomości na tekst do bazy (lekcja 5). Czyste funkcje, bez połączenia z bazą.

export const IMAGE_NOTE = "[obraz]";
const MAX_TITLE = 60;

type PartLike = { type: string; text?: unknown; output?: unknown };

// Zapisujemy sam tekst. Zdjęcia i wygenerowane obrazy zastępuje krótki dopisek.
export function textForStorage(parts: readonly PartLike[]): string {
  const lines: string[] = [];
  for (const part of parts) {
    if (part.type === "text" && typeof part.text === "string" && part.text.trim()) lines.push(part.text.trim());
    if (part.type === "file") lines.push(IMAGE_NOTE);
    if (part.type === "tool-wygenerujObraz" && (part.output as { ok?: unknown } | undefined)?.ok === true) {
      lines.push(IMAGE_NOTE);
    }
  }
  return lines.join("\n\n");
}

// Odpowiedź agenta razem z informacją o przerwaniu, żeby po F5 było wiadomo, co się stało.
export function answerForStorage(parts: readonly PartLike[], metadata?: RunMetadata): string {
  const text = textForStorage(parts);
  if (metadata?.stopReason !== "steps" && metadata?.stopReason !== "time") return text;
  const reason =
    metadata.stopReason === "time"
      ? `Zatrzymałem się po ${MAX_TASK_MS / 1000} sekundach.`
      : `Zatrzymałem się po ${metadata.stepCount} krokach.`;
  const findings = partialFindings(parts as Parameters<typeof partialFindings>[0]).map((line) => `- ${line}`);
  return [text, reason, findings.join("\n")].filter(Boolean).join("\n\n");
}

// Tytuł rozmowy: początek pierwszej wiadomości, w jednej linii.
export function titleFrom(text: string): string {
  const line = text.replaceAll(IMAGE_NOTE, " ").replace(/\s+/g, " ").trim();
  if (!line) return "Rozmowa o obrazie";
  return line.length > MAX_TITLE ? `${line.slice(0, MAX_TITLE - 1).trimEnd()}…` : line;
}

// Numer rozmowy z adresu albo z zapytania. Wszystko inne niż dodatnia liczba całkowita to brak numeru.
export function readConversationId(value: unknown): number | null {
  const id = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value;
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
}
