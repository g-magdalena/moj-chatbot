// Etykiety użytych narzędzi pokazywane w czacie nad odpowiedzią.
// Osobny plik bez zależności serwerowych, bo korzysta z niego przeglądarka.

export const TOOL_LABELS: Record<string, string> = {
  web_search: "🔎 wyszukiwanie",
  aktualnyCzas: "🕒 aktualnyCzas",
  pogoda: "🌤️ pogoda",
  wygenerujObraz: "🎨 obraz",
  swietaWPolsce: "🎄 święta",
};

type PartLike = { type: string; toolName?: string };

// Zwraca nazwy użytych narzędzi w kolejności użycia, bez powtórzeń.
// Wyszukiwanie wykonuje serwer OpenRouter, więc rozpoznajemy je także po źródłach.
export function usedToolNames(parts: readonly PartLike[]): string[] {
  const names: string[] = [];
  for (const part of parts) {
    let name: string | undefined;
    if (part.type === "dynamic-tool") name = part.toolName;
    else if (part.type.startsWith("tool-")) name = part.type.slice("tool-".length);
    else if (part.type === "source-url") name = "web_search";
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}
