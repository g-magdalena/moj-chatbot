import { z } from "zod";
import type { Fragment } from "./knowledge-sources.ts";

// Triage maili (lekcja 8). Czyste funkcje i typy, bez modelu i bazy, więc działają też w przeglądarce.

export const TRIAGE_CATEGORIES = ["oferta i ceny", "problem techniczny", "płatności", "reklamacja", "inne"] as const;
export const TRIAGE_PRIORITIES = ["wysoki", "średni", "niski"] as const;
export const MAX_MAILS = 10;
export const MAX_MAIL_LENGTH = 4000;
export const SIGNATURE = "Zespół obsługi";

export type Priority = (typeof TRIAGE_PRIORITIES)[number];

// Pola, które wypełnia model. Bez limitów w schemacie, bo nie każdy dostawca je przyjmuje.
export const triageSchema = z.strictObject({
  nadawca: z.string().describe("Imię i nazwisko albo nazwa firmy nadawcy, bez adresu e-mail."),
  temat: z.string().describe("Temat maila."),
  kategoria: z.enum(TRIAGE_CATEGORIES),
  priorytet: z.enum(TRIAGE_PRIORITIES),
  uzasadnienie: z.string().describe("Jedno zdanie: dlaczego taki priorytet."),
  szkic: z.string().describe(`Szkic odpowiedzi po polsku, 3–5 zdań, z podpisem „${SIGNATURE}”.`),
  uzyteFragmenty: z
    .array(z.number())
    .describe("Numery fragmentów bazy wiedzy, z których pochodzi informacja w szkicu. Pusta lista, gdy żaden."),
});
export type TriageFields = z.infer<typeof triageSchema>;

export type Mail = { nadawca: string; temat: string; tekst: string };
export type TriageCard = { numer: number; nadawca: string; temat: string } & (
  | {
      ok: true;
      kategoria: TriageFields["kategoria"];
      priorytet: Priority;
      uzasadnienie: string;
      szkic: string;
      zrodla: string[];
      uwagi: string[];
    }
  | { ok: false; message: string }
);

// Maile oddziela linia z samymi trzema myślnikami.
export function splitMails(text: string): Mail[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/^[ \t]*---[ \t]*$/m)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((tekst) => ({
      tekst,
      nadawca: header(tekst, "Od").replace(/\s*<[^>]*>\s*$/, "").trim() || header(tekst, "Od"),
      temat: header(tekst, "Temat"),
    }));
}

const header = (text: string, name: "Od" | "Temat") =>
  text.match(new RegExp(`^${name}:[ \\t]*(.+)$`, "im"))?.[1].trim() ?? "";

export function readTriageRequest(body: unknown): { mails: Mail[] } | { message: string } {
  const raw = (body as { maile?: unknown } | null)?.maile;
  const mails = typeof raw === "string" ? splitMails(raw) : [];
  if (mails.length === 0) return { message: "Wklej co najmniej jeden mail." };
  if (mails.length > MAX_MAILS) {
    return { message: `Najwyżej ${MAX_MAILS} maili naraz. Teraz jest ich ${mails.length}.` };
  }
  return { mails };
}

export const amounts = (text: string) =>
  [...text.matchAll(/(\d[\d \u00a0]*(?:[.,]\d+)?)\s*(?:zł|pln)/giu)].map((match) =>
    Number(match[1].replace(/[ \u00a0]/g, "").replace(",", ".")),
  );

// Kontrola po odpowiedzi modelu. Źródła bierzemy z prawdziwych wyników wyszukiwania, a nie z tekstu modelu.
export function buildCard(numer: number, mail: Mail, fields: TriageFields, fragments: Fragment[]): TriageCard {
  // Nadawca i temat z nagłówków są pewniejsze niż przepisane przez model.
  const base = {
    numer,
    nadawca: mail.nadawca || fields.nadawca.trim() || "Nieznany nadawca",
    temat: mail.temat || fields.temat.trim() || "(bez tematu)",
  };
  const draft = fields.szkic.trim();
  if (!draft) return { ...base, ok: false, message: "Model nie napisał szkicu. Spróbuj ponownie." };

  const used = fragments.filter((_, index) => fields.uzyteFragmenty.includes(index + 1));
  const known = amounts([mail.tekst, ...used.map((fragment) => fragment.tresc)].join("\n"));
  const uwagi: string[] = [];
  if (amounts(draft).some((amount) => !known.includes(amount))) {
    uwagi.push("Szkic podaje kwotę, której nie ma w mailu ani w źródle. Sprawdź ją przed użyciem.");
  }
  return {
    ...base,
    ok: true,
    kategoria: fields.kategoria,
    priorytet: fields.priorytet,
    uzasadnienie: fields.uzasadnienie.trim(),
    szkic: draft.includes(SIGNATURE) ? draft : `${draft}\n\n${SIGNATURE}`,
    zrodla: [...new Set(used.map((fragment) => fragment.tytul))],
    uwagi,
  };
}

// Od najpilniejszego. Przy tym samym priorytecie zostaje kolejność maili, a karty z błędem są na końcu.
export function sortCards(cards: readonly TriageCard[]): TriageCard[] {
  const rank = (card: TriageCard) => (card.ok ? TRIAGE_PRIORITIES.indexOf(card.priorytet) : TRIAGE_PRIORITIES.length);
  return [...cards].sort((a, b) => rank(a) - rank(b) || a.numer - b.numer);
}

export function countPriorities(cards: readonly TriageCard[]): Record<Priority, number> & { bledy: number } {
  const counts = { wysoki: 0, średni: 0, niski: 0, bledy: 0 };
  for (const card of cards) counts[card.ok ? card.priorytet : "bledy"] += 1;
  return counts;
}

export const MARKER = /(\[DO UZUPEŁNIENIA:[^\]]*\])/g;
