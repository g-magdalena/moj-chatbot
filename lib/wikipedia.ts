// Narzędzie „wikipedia” (lekcja 4): krótkie streszczenie hasła z polskiej Wikipedii i link.
// 1) GET https://pl.wikipedia.org/api/rest_v1/page/summary/{tytuł}
//    → { type, title, extract, content_urls: { desktop: { page } } }; brak hasła: HTTP 404.
// 2) Gdy tytuł nie pasuje dokładnie, wyszukiwarka:
//    GET https://pl.wikipedia.org/w/api.php?action=opensearch&search=…&limit=1&namespace=0&format=json
//    → [zapytanie, [tytuły], [opisy], [linki]]

import { type FetchLike, USER_AGENT, fetchedAtLabel, getJson } from "./http.ts";

const SUMMARY_URL = "https://pl.wikipedia.org/api/rest_v1/page/summary";
const SEARCH_URL = "https://pl.wikipedia.org/w/api.php";
const MAX_SUMMARY_CHARS = 700;

type Summary = { type?: string; title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } };

export type WikipediaResult =
  | { haslo: string; streszczenie: string; link: string; pobrano: string; zrodlo: string }
  | { blad: string };

// Skraca tekst do pełnych zdań, żeby nie przekazywać modelowi całego artykułu.
export function shortenSummary(text: string, maxChars = MAX_SUMMARY_CHARS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastDot = cut.lastIndexOf(". ");
  return lastDot > maxChars / 3 ? cut.slice(0, lastDot + 1) : `${cut.trimEnd()}…`;
}

const headers = { "User-Agent": USER_AGENT, "Api-User-Agent": USER_AGENT };

async function fetchSummary(title: string, fetchImpl: FetchLike) {
  const url = `${SUMMARY_URL}/${encodeURIComponent(title.replace(/ /g, "_"))}`;
  return getJson(url, fetchImpl, headers);
}

export async function getWikipediaSummary(
  { haslo }: { haslo: string },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<WikipediaResult> {
  const query = haslo.trim();
  if (!query) return { blad: "Podaj hasło do sprawdzenia w Wikipedii." };
  if (query.length > 200) return { blad: "Hasło jest za długie (maks. 200 znaków)." };

  let result = await fetchSummary(query, fetchImpl);
  if (!result.ok) return { blad: "Wikipedia nie odpowiada. Spróbuj ponownie za chwilę." };

  // Nie ma dokładnie takiego tytułu — szukamy najbliższego hasła.
  if (result.status === 404) {
    const params = new URLSearchParams({ action: "opensearch", search: query, limit: "1", namespace: "0", format: "json" });
    const search = await getJson(`${SEARCH_URL}?${params}`, fetchImpl, headers);
    if (!search.ok) return { blad: "Wikipedia nie odpowiada. Spróbuj ponownie za chwilę." };
    const found = Array.isArray(search.body) ? (search.body[1] as unknown[])?.[0] : undefined;
    if (typeof found !== "string") return { blad: `Nie znalazłem w polskiej Wikipedii hasła „${query}”.` };
    result = await fetchSummary(found, fetchImpl);
    if (!result.ok) return { blad: "Wikipedia nie odpowiada. Spróbuj ponownie za chwilę." };
  }

  if (result.status !== 200) return { blad: "Wikipedia zwróciła błąd. Spróbuj ponownie później." };
  const page = result.body as Summary;
  if (!page.extract || !page.title) return { blad: `Hasło „${query}” nie ma streszczenia w Wikipedii.` };
  if (page.type === "disambiguation") {
    return { blad: `„${page.title}” ma kilka znaczeń w Wikipedii. Doprecyzuj, o które chodzi.` };
  }

  return {
    haslo: page.title,
    streszczenie: shortenSummary(page.extract),
    link: page.content_urls?.desktop?.page ?? `https://pl.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    pobrano: fetchedAtLabel(now()),
    zrodlo: "Wikipedia (pl.wikipedia.org)",
  };
}
