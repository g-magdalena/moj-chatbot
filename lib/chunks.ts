// Dzielenie dokumentu na fragmenty (lekcja 6, warsztat 2). Czyste funkcje bez zależności,
// używane na serwerze i w formularzu /upload.

export const MAX_TITLE = 120;
export const MAX_CONTENT = 20_000;
export const MAX_CHUNK = 800;
export const MAX_CHUNKS = 200;

export type DocumentInput = { title: string; content: string };

export const cleanTitle = (title: string) => title.replace(/\s+/g, " ").trim();

// Jeden akapit (tekst oddzielony pustą linią) to jeden fragment. Długie akapity tniemy na granicy zdania.
export function splitIntoChunks(content: string): string[] {
  return content
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap((paragraph) => (paragraph.length <= MAX_CHUNK ? [paragraph] : splitLongParagraph(paragraph)));
}

function splitLongParagraph(paragraph: string): string[] {
  const pieces = paragraph.split(/(?<=[.!?…])\s+/).flatMap(splitLongSentence);
  const chunks: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (current && current.length + 1 + piece.length > MAX_CHUNK) {
      chunks.push(current);
      current = piece;
    } else {
      current = current ? `${current} ${piece}` : piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Zdanie dłuższe niż limit: tniemy na spacji, a gdy jej nie ma, równo co MAX_CHUNK znaków.
function splitLongSentence(sentence: string): string[] {
  const parts: string[] = [];
  let rest = sentence;
  while (rest.length > MAX_CHUNK) {
    const space = rest.lastIndexOf(" ", MAX_CHUNK);
    const end = space > 0 ? space : MAX_CHUNK;
    parts.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

// Sprawdza formularz. Ten sam kod działa w przeglądarce i na serwerze.
export function checkDocument(body: unknown): { document: DocumentInput } | { message: string } {
  const { title, content } = (body ?? {}) as Record<string, unknown>;
  if (typeof title !== "string" || !cleanTitle(title)) return { message: "Wpisz tytuł dokumentu." };
  if (typeof content !== "string" || !content.trim()) return { message: "Wklej treść dokumentu." };
  if (cleanTitle(title).length > MAX_TITLE) return { message: `Tytuł może mieć najwyżej ${MAX_TITLE} znaków.` };
  if (content.length > MAX_CONTENT) {
    return { message: `Treść ma ${content.length} znaków, a limit to ${MAX_CONTENT}. Podziel dokument na części.` };
  }
  const count = splitIntoChunks(content).length;
  if (count > MAX_CHUNKS) {
    return { message: `Tekst ma ${count} akapitów, a limit to ${MAX_CHUNKS}. Połącz krótkie akapity albo podziel dokument.` };
  }
  return { document: { title: cleanTitle(title), content } };
}

export function chunksLabel(count: number): string {
  const form = new Intl.PluralRules("pl").select(count);
  return `${count} ${form === "one" ? "fragment" : form === "few" ? "fragmenty" : "fragmentów"}`;
}
