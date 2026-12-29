// Limit wywołań modelu na godzinę (lekcja 10). Czysta logika, bez połączenia z bazą.

export const DEFAULT_LIMIT_PER_HOUR = 50;
// Baza zwraca najwyżej 1000 wierszy naraz, więc wyższego progu nie dałoby się policzyć.
const MAX_LIMIT_PER_HOUR = 900;
const HOUR_MS = 60 * 60 * 1000;

export type Caller = { id: string; email: string };
export type CallRow = { id: number; createdAt: string };
export type NewCall = { userId: string; email: string; endpoint: string; model: string | null };
export type CallStore = {
  add: (call: NewCall) => Promise<number>;
  // Wiersze tej osoby od podanej chwili, do numeru `upTo` włącznie, od najnowszego.
  recent: (query: { userId: string; since: Date; upTo: number; max: number }) => Promise<CallRow[]>;
  remove: (id: number) => Promise<void>;
};
export type Refusal = { status: 429 | 503; message: string };

// Zła wartość zmiennej nie wyłącza limitu, tylko przywraca domyślny.
export function readLimit(value: string | undefined): number {
  const limit = Number(value?.trim() || Number.NaN);
  return Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT_PER_HOUR) : DEFAULT_LIMIT_PER_HOUR;
}

function minutesLabel(count: number): string {
  if (count === 1) return "minutę";
  return `${count} ${new Intl.PluralRules("pl").select(count) === "few" ? "minuty" : "minut"}`;
}

// null = wolno wywołać model. Najpierw zapisujemy wywołanie, a potem liczymy. W odwrotnej kolejności
// wiele zapytań wysłanych naraz zobaczyłoby ten sam, jeszcze niepełny licznik.
export async function takeCall(
  store: CallStore,
  call: NewCall,
  limit: number,
  now: () => Date = () => new Date(),
): Promise<Refusal | null> {
  try {
    const id = await store.add(call);
    const since = new Date(now().getTime() - HOUR_MS);
    const rows = await store.recent({ userId: call.userId, since, upTo: id, max: limit + 1 });
    if (!rows.some((row) => row.id === id)) throw new Error("Licznik nie widzi zapisanego wywołania.");
    if (rows.length <= limit) return null;

    // Miejsce zwolni się, gdy najstarsze z ostatnich `limit` wywołań skończy godzinę.
    const freeAt = new Date(rows[limit].createdAt).getTime() + HOUR_MS;
    const minutes = Math.max(1, Math.ceil((freeAt - now().getTime()) / 60_000));
    // Odrzucone wywołanie nie zużywa limitu.
    await store.remove(id);
    return {
      status: 429,
      message: `Wykorzystano limit ${limit} wywołań na godzinę. Spróbuj ponownie za ${minutesLabel(minutes)}.`,
    };
  } catch (error) {
    console.error(error);
    return { status: 503, message: "Nie udało się sprawdzić limitu wywołań, więc niczego nie uruchomiono. Spróbuj ponownie za chwilę." };
  }
}
