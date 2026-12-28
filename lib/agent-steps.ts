// Kroki agenta w czacie (lekcja 4, warsztat 2). Czyste funkcje bez zależności serwerowych:
// z części wiadomości odczytują, jakich narzędzi agent użył w kolejnych krokach
// i co udało się ustalić, gdy zatrzymał go limit.

type PartLike = { type: string; toolName?: string; state?: string; output?: unknown };

export type AgentStep = { number: number; tools: { name: string; count: number }[] };

function toolNameOf(part: PartLike): string | undefined {
  if (part.type === "dynamic-tool") return part.toolName;
  if (part.type.startsWith("tool-")) return part.type.slice("tool-".length);
  // Wyszukiwanie wykonuje serwer OpenRouter, więc rozpoznajemy je po źródłach.
  if (part.type === "source-url") return "web_search";
  return undefined;
}

// Kolejne kroki, w których agent użył narzędzi. Krok z samą odpowiedzią nie jest pokazywany.
// Kilka wywołań tego samego narzędzia w jednym kroku to jeden wpis z licznikiem.
export function agentSteps(parts: readonly PartLike[]): AgentStep[] {
  const groups: Map<string, number>[] = [new Map()];
  for (const part of parts) {
    if (part.type === "step-start") {
      groups.push(new Map());
      continue;
    }
    const name = toolNameOf(part);
    if (!name) continue;
    const current = groups[groups.length - 1];
    // Trzy źródła z jednego wyszukiwania to nadal jedno użycie narzędzia.
    current.set(name, part.type === "source-url" ? 1 : (current.get(name) ?? 0) + 1);
  }
  return groups
    .filter((group) => group.size > 0)
    .map((group, i) => ({ number: i + 1, tools: [...group].map(([name, count]) => ({ name, count })) }));
}

type Data = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");
const list = (value: unknown): Data[] => (Array.isArray(value) ? (value as Data[]) : []);

// Jedno zdanie z wyniku narzędzia. Tylko dane, które narzędzie naprawdę zwróciło.
function describeOutput(name: string, output: Data): string {
  if (typeof output.blad === "string") return `Nie udało się sprawdzić: ${output.blad}`;
  switch (name) {
    case "pogoda": {
      const days = list(output.prognoza).map(
        (d) => `${text(d.data)}: ${text(d.opis)}, od ${text(d.temp_min_C)} do ${text(d.temp_max_C)}°C`,
      );
      return `Pogoda, ${text(output.miejsce)} — ${days.join("; ")}`;
    }
    case "waluty": {
      const exchange = output.przeliczenie as Data | null;
      const converted = exchange
        ? `; ${text(exchange.kwota)} ${text(exchange.z)} = ${text(exchange.wynik)} ${text(exchange.na)}`
        : "";
      return `${text(output.opis)}, kurs z ${text(output.dataKursu)}${converted}`;
    }
    case "swieta": {
      const days = list(output.swieta).map((d) => `${text(d.data)} ${text(d.nazwa)}`);
      return `Dni wolne (${text(output.kraj)}): ${days.join(", ") || "brak"}`;
    }
    case "wikipedia":
      return `${text(output.haslo)}: ${text(output.streszczenie)}`;
    case "kalkulator":
      return `Obliczenie: ${text(output.dzialanie)}`;
    case "czas":
      return `Czas (${text(output.strefaCzasowa)}): ${text(output.data)}, ${text(output.godzina)}`;
    case "notatki": {
      const saved = output.zapisano as Data | undefined;
      return saved ? `Zapisana notatka: ${text(saved.tresc)}` : `Liczba notatek: ${text(output.liczbaNotatek)}`;
    }
    case "zapiszProfil": {
      const saved = output.zapisano as Data | undefined;
      const facts = list(saved?.fakty).map((fact) => `${text(fact.nazwa)}: ${text(fact.wartosc)}`);
      return `Zapamiętane: ${[saved?.imie ? `imię: ${text(saved.imie)}` : "", ...facts].filter(Boolean).join(", ")}`;
    }
    case "searchKnowledge": {
      const found = list(output.fragmenty).map((fragment) => `„${text(fragment.tresc)}” (${text(fragment.tytul)})`);
      return `Baza wiedzy: ${found.join("; ") || "brak pasujących fragmentów"}`;
    }
    case "sprawdzFirme":
      return output.wWykazie
        ? `Firma: ${text(output.nazwa)}, status VAT: ${text(output.statusVat)}`
        : `NIP ${text(output.nip)}: ${text(output.komunikat)}`;
    case "diagnostyka":
      return `Diagnostyka: ${text(output.podsumowanie)}`;
    case "wygenerujObraz":
      return "Obraz został wygenerowany.";
    default:
      return "";
  }
}

// Co udało się ustalić przed zatrzymaniem: wyniki narzędzi po kolei, bez powtórzeń.
export function partialFindings(parts: readonly PartLike[]): string[] {
  const findings: string[] = [];
  for (const part of parts) {
    const name = toolNameOf(part);
    if (!name || part.type === "source-url") continue;
    let line = "";
    if (part.state === "output-error") line = `Narzędzie „${name}” zakończyło się błędem.`;
    else if (part.output && typeof part.output === "object") line = describeOutput(name, part.output as Data);
    if (line && !findings.includes(line)) findings.push(line);
  }
  return findings;
}
