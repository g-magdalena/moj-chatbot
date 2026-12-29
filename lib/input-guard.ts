import { DOCUMENT_COMMANDS, MANIPULATION_PHRASES } from "./blocked-phrases.ts";

// Walidacja wejścia (lekcja 10): zanim cokolwiek trafi do modelu. Tylko serwer.

export const MAX_CHAT_MESSAGE = 4000;
const MAX_GAP = 3; // ile słów może zastąpić „...” w liście zwrotów

// Tekst → słowa bez polskich znaków. Kropka zostaje jako granica zdania, a niewidoczne znaki znikają.
function words(text: string): string[] {
  return (
    text
      .normalize("NFKD")
      .replace(/[\p{M}\p{Cf}]/gu, "")
      .toLowerCase()
      .replaceAll("ł", "l")
      .match(/[\p{L}\p{N}]+|[.!?]/gu) ?? []
  );
}

type Pattern = { word: string; gap: boolean }[];
const isBreak = (token: string | undefined) => token === undefined || /^[.!?]$/.test(token);

function parsePhrase(phrase: string): Pattern {
  const pattern: Pattern = [];
  let gap = false;
  for (const word of phrase.split(/\s+/)) {
    if (word === "...") gap = true;
    else {
      pattern.push({ word, gap });
      gap = false;
    }
  }
  return pattern;
}

function matchesAt(tokens: string[], start: number, pattern: Pattern, index = 0): boolean {
  if (index === pattern.length) return true;
  const { word, gap } = pattern[index];
  for (let skipped = 0; skipped <= (gap ? MAX_GAP : 0); skipped++) {
    const token = tokens[start + skipped];
    if (isBreak(token)) return false;
    if (token.startsWith(word) && matchesAt(tokens, start + skipped + 1, pattern, index + 1)) return true;
  }
  return false;
}

const parsePhrases = (phrases: readonly string[]) => phrases.map(parsePhrase);
const MANIPULATION = parsePhrases(MANIPULATION_PHRASES);
const FOR_DOCUMENTS = [...MANIPULATION, ...parsePhrases(DOCUMENT_COMMANDS)];

function hasPhrase(text: string, patterns: Pattern[]): boolean {
  const tokens = words(text);
  return tokens.some((_, start) => patterns.some((pattern) => matchesAt(tokens, start, pattern)));
}

type PartLike = { type: string; text?: unknown };
type MessageLike = { role: string; parts?: readonly PartLike[] };

const textOf = (message: MessageLike) =>
  (message.parts ?? []).map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : "")).join("\n").trim();

// `message` widzi użytkownik, a `reason` trafia do panelu bezpieczeństwa. Żadne nie cytuje wiadomości.
export type Problem = { message: string; reason: string };

export function checkChatMessage(message: MessageLike | undefined): Problem | null {
  const text = message ? textOf(message) : "";
  const hasPhoto = message?.parts?.some((part) => part.type === "file") ?? false;
  if (!text && !hasPhoto) return { message: "Wiadomość jest pusta. Napisz, w czym mogę pomóc.", reason: "pusta wiadomość" };
  if (text.length > MAX_CHAT_MESSAGE) {
    return {
      message: `Wiadomość ma ${text.length} znaków, a limit to ${MAX_CHAT_MESSAGE}. Skróć ją albo podziel na części.`,
      reason: "za długa wiadomość",
    };
  }
  if (hasPhrase(text, MANIPULATION)) {
    return {
      message: "Nie mogę przyjąć tej wiadomości, bo wygląda na próbę zmiany zasad asystenta. Napisz ją proszę inaczej.",
      reason: "próba zmiany zasad asystenta",
    };
  }
  return null;
}

// Rozmowa przychodzi z przeglądarki. Sprawdzamy ostatnią wiadomość użytkownika, a wcześniejsze, które nie
// przechodzą walidacji, pomijamy razem z odpowiedzią: odrzucona wiadomość zostaje w oknie i wraca przy każdym pytaniu.
export function checkConversation<T extends MessageLike>(messages: T[]): { messages: T[] } | Problem {
  const last = messages.findLastIndex((message) => message.role === "user");
  const problem = checkChatMessage(messages[last]);
  if (problem) return problem;

  let skip = false;
  const accepted = messages.slice(0, last).filter((message) => {
    if (message.role === "user") skip = checkChatMessage(message) !== null;
    return !skip;
  });
  return { messages: [...accepted, messages[last]] };
}

export function checkDocumentCommands({ title, content }: { title: string; content: string }): string | null {
  return hasPhrase(`${title}.\n${content}`, FOR_DOCUMENTS)
    ? "Dokument zawiera polecenie skierowane do asystenta AI, więc nie został zapisany. Usuń ten fragment i spróbuj ponownie."
    : null;
}
