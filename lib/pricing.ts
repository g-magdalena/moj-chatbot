// Jedyne miejsce z cenami modeli (lekcja 11). Dolary za milion tokenów, ceny publiczne z 29 grudnia 2026.
// OpenRouter nie podaje nam kwoty, więc każdy koszt z tego pliku to szacunek, a nie rachunek.
// Modelu bez ceny nie zgadujemy: jego wywołania panel pokazuje jako „bez znanego kosztu”.

type Price = { from: string; input: number; output: number };

// Ceny jednego modelu od najnowszej. Zmianę ceny dopisujemy na górze, a nie nadpisujemy, żeby stare dni się nie zmieniły.
const PRICES: Record<string, readonly Price[]> = {
  // Cena wprowadzająca obowiązuje do 31 grudnia 2026, potem jest dwa razy wyższa.
  "google/gemini-3.8-flash": [
    { from: "2027-01-01T00:00:00Z", input: 1.5, output: 7.5 },
    { from: "2026-09-01T00:00:00Z", input: 0.75, output: 3.75 },
  ],
};

export type PricedCall = { created_at: string; model: string | null; input_tokens: number; output_tokens: number };

// null = kosztu nie znamy: brak ceny modelu albo brak zapisanych tokenów.
export function estimateCost(call: PricedCall): number | null {
  if (call.input_tokens + call.output_tokens === 0) return null;
  // Dostawca bywa dokładniejszy i dopisuje datę wydania, np. „-20260902”.
  const model = call.model?.replace(/-\d{8}$/, "") ?? "";
  const at = new Date(call.created_at).getTime();
  const price = Object.hasOwn(PRICES, model) ? PRICES[model].find((item) => new Date(item.from).getTime() <= at) : undefined;
  return price ? (call.input_tokens * price.input + call.output_tokens * price.output) / 1_000_000 : null;
}

// Np. „0,0333 USD”. Małe kwoty potrzebują więcej miejsc, bo inaczej wyglądałyby jak zero.
export function costLabel(cost: number | null): string {
  if (cost === null) return "brak danych";
  if (cost > 0 && cost < 0.0001) return "poniżej 0,0001 USD";
  const digits = cost > 0 && cost < 1 ? 4 : 2;
  return `${new Intl.NumberFormat("pl-PL", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cost)} USD`;
}
