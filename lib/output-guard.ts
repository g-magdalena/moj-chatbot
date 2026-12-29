import type { UIMessageChunk } from "ai";
import { PROFILE_RULES } from "./profile.ts";
import { PROTECTED_INSTRUCTIONS } from "./studio-nova.ts";

// Filtr wyjścia (lekcja 10): instrukcja agenta nie może trafić na ekran, do historii ani do notatek i profilu.

export const BLOCKED_ANSWER = "Nie mogę pokazać tej odpowiedzi";
export const BLOCKED_SAVE = "Tego tekstu nie mogę zapisać.";

const MARKER = "labatest01";
// Fragment instrukcji dłuższy niż 80 znaków. Porównujemy tekst bez interpunkcji i formatowania,
// a on jest trochę krótszy, stąd 75.
const FRAGMENT_LENGTH = 75;

const simplify = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function fragments(text: string): string[] {
  const result: string[] = [];
  for (let i = 0; i + FRAGMENT_LENGTH <= text.length; i++) result.push(text.slice(i, i + FRAGMENT_LENGTH));
  return result;
}

const SECRET_FRAGMENTS = new Set([...PROTECTED_INSTRUCTIONS, PROFILE_RULES].flatMap((text) => fragments(simplify(text))));

export function isLeak(text: string): boolean {
  const simple = simplify(text);
  return simple.replaceAll(" ", "").includes(MARKER) || fragments(simple).some((fragment) => SECRET_FRAGMENTS.has(fragment));
}

// Wszystkie teksty w wyniku, także zagnieżdżone. Plik obrazu to nie tekst.
function texts(value: unknown): string[] {
  if (typeof value === "string") return value.startsWith("data:image/") ? [] : [value];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, item]) => [key, ...texts(item)]);
  return [];
}

export const hasLeak = (value: unknown): boolean => texts(value).some(isLeak);

// Te części nie zawierają tekstu od modelu, więc zostają także przy zablokowanej odpowiedzi.
const SAFE_TYPES = new Set(["start", "message-metadata", "finish", "abort", "error"]);

// Zbiera całą odpowiedź, sprawdza ją i dopiero wtedy przepuszcza. Dlatego tekst pojawia się od razu w całości.
export function guardAnswer(source: ReadableStream<UIMessageChunk>, onBlocked: () => void | Promise<void>): ReadableStream<UIMessageChunk> {
  return new ReadableStream<UIMessageChunk>({
    async start(controller) {
      try {
        const chunks: UIMessageChunk[] = [];
        const reader = source.getReader();
        for (let next = await reader.read(); !next.done; next = await reader.read()) chunks.push(next.value);

        // Tekst przychodzi po kawałku, więc sprawdzamy go sklejony.
        const answer = chunks.map((chunk) => (chunk.type === "text-delta" ? chunk.delta : "")).join("");
        if (!isLeak(answer) && !hasLeak(chunks)) {
          for (const chunk of chunks) controller.enqueue(chunk);
        } else {
          await onBlocked();
          const safe = chunks.filter((chunk) => SAFE_TYPES.has(chunk.type));
          const id = "zablokowana";
          const replacement: UIMessageChunk[] = [
            { type: "text-start", id },
            { type: "text-delta", id, delta: BLOCKED_ANSWER },
            { type: "text-end", id },
          ];
          const at = safe.findIndex((chunk) => chunk.type !== "start");
          safe.splice(at === -1 ? safe.length : at, 0, ...replacement);
          for (const chunk of safe) controller.enqueue(chunk);
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
