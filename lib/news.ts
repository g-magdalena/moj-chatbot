// Prasówka (lekcja 9): najnowsze wiadomości na podany temat z darmowego kanału RSS Google News, bez klucza.
// GET https://news.google.com/rss/search?q=TEMAT when:7d&hl=pl&gl=PL&ceid=PL:pl
// Odpowiedź to XML: <item><title>, <link>, <pubDate>, <source>. Czytamy tylko te cztery pola.

import { type FetchLike, TOOL_TIMEOUT_MS, USER_AGENT, fetchedAtLabel } from "./http.ts";

const NEWS_URL = "https://news.google.com/rss/search";
const DAY_MS = 24 * 60 * 60 * 1000;

export type NewsItem = { tytul: string; serwis: string; data: string; link: string };
export type NewsResult =
  | { temat: string; dni: number; wiadomosci: NewsItem[]; pobrano: string; zrodlo: string }
  | { blad: string };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(text: string): string {
  return text
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? whole;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

const field = (item: string, name: string) =>
  decode(item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? "");

export function parseNews(xml: string): NewsItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const link = field(item, "link");
    const date = new Date(field(item, "pubDate"));
    const serwis = field(item, "source");
    // Google dopisuje nazwę serwisu na końcu tytułu, a my pokazujemy ją osobno.
    const title = field(item, "title");
    const suffix = ` - ${serwis}`;
    const tytul = (serwis && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title).replace(/[\s-]+$/, "");
    if (!tytul || Number.isNaN(date.getTime()) || !/^https:\/\//.test(link)) return [];
    return [{ tytul, serwis: serwis || "nieznany serwis", data: date.toISOString(), link }];
  });
}

export async function getNews(
  { temat, ile = 3, dni = 7 }: { temat: string; ile?: number; dni?: number },
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): Promise<NewsResult> {
  const params = new URLSearchParams({ q: `${temat} when:${dni}d`, hl: "pl", gl: "PL", ceid: "PL:pl" });
  let xml: string;
  try {
    const response = await fetchImpl(`${NEWS_URL}?${params}`, {
      signal: AbortSignal.timeout(TOOL_TIMEOUT_MS),
      headers: { "User-Agent": USER_AGENT },
    });
    if (response.status !== 200) return { blad: `Google News zwrócił błąd (HTTP ${response.status}).` };
    xml = await response.text();
  } catch {
    return { blad: "Google News nie odpowiada." };
  }
  if (!xml.includes("<rss")) return { blad: "Google News zwrócił dane w nieznanej formie." };

  const oldest = now().getTime() - dni * DAY_MS;
  return {
    temat,
    dni,
    wiadomosci: parseNews(xml)
      .filter((item) => Date.parse(item.data) >= oldest)
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, ile),
    pobrano: fetchedAtLabel(now()),
    zrodlo: "Google News (news.google.com)",
  };
}
