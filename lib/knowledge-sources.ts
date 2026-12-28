// Źródła z bazy wiedzy pokazywane pod odpowiedzią. Czyste funkcje, używane w przeglądarce.

export type Fragment = { tytul: string; tresc: string; podobienstwo: number };
type PartLike = { type: string; text?: string; output?: unknown };

// Fragmenty z dokumentów, które agent zacytował w linii „📎 Źródło: …”.
// Bez tej linii (np. przy odmowie) nie ma źródeł, choć wyszukiwanie mogło coś zwrócić.
export function citedFragments(parts: readonly PartLike[]): Fragment[] {
  const text = parts.map((part) => (part.type === "text" ? (part.text ?? "") : "")).join("\n");
  const cited = [...text.matchAll(/📎[^\n]*?Źródł[oa][^\n:]*:([^\n]*)/gu)].map((match) => match[1]).join("\n");
  if (!cited) return [];

  const fragments = parts
    .filter((part) => part.type === "tool-searchKnowledge")
    .flatMap((part) => (part.output as { fragmenty?: Fragment[] } | undefined)?.fragmenty ?? [])
    .filter((fragment) => cited.toLocaleLowerCase("pl").includes(fragment.tytul.toLocaleLowerCase("pl")))
    .sort((a, b) => b.podobienstwo - a.podobienstwo);
  // Dwa wyszukiwania mogły znaleźć ten sam fragment. Zostaje ten z wyższym podobieństwem.
  return fragments.filter((f, i) => fragments.findIndex((o) => o.tytul === f.tytul && o.tresc === f.tresc) === i);
}
