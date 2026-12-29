import { TIME_ZONE_PL } from "./http.ts";
import type { EventKind } from "./security-events.ts";
import { utcOffsetMinutes } from "./time.ts";

// Dwa niezależne limity na osobę (lekcja 10): wywołania na godzinę i tokeny na dzień.
// Czysta logika, bez połączenia z bazą.

export const DEFAULT_CALLS_PER_HOUR = 50;
export const DEFAULT_TOKENS_PER_DAY = 10_000;
// Baza zwraca najwyżej 1000 wierszy naraz, więc wyższego progu nie dałoby się policzyć.
const MAX_CALLS_PER_HOUR = 900;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type Caller = { id: string; email: string };
export type CallRow = { id: number; createdAt: string };
export type NewCall = { userId: string; email: string; endpoint: string; model: string | null };
export type CallStore = {
  add: (call: NewCall) => Promise<number>;
  // Wiersze tej osoby od podanej chwili, do numeru `upTo` włącznie, od najnowszego.
  recent: (query: { userId: string; since: Date; upTo: number; max: number }) => Promise<CallRow[]>;
  // Suma tokenów wejściowych i wyjściowych tej osoby od podanej chwili.
  tokensSince: (query: { userId: string; since: Date }) => Promise<number>;
  remove: (id: number) => Promise<void>;
};
export type Limits = { callsPerHour: number; tokensPerDay: number };
export type LimitEvent = { kind: Extract<EventKind, "limit godzinowy" | "limit dzienny">; reason: string };
// `event` jest tylko przy przekroczonym limicie. Awaria licznika to nie próba nadużycia.
export type Refusal = { ok: false; status: 403 | 429 | 503; message: string; event?: LimitEvent };
export type TakenCall = { ok: true; id: number } | Refusal;

// Zła wartość zmiennej nie wyłącza limitu, tylko przywraca domyślny.
function readPositive(value: string | undefined, fallback: number): number {
  const number = Number(value?.trim() || Number.NaN);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

export function readLimits(env: { RATE_LIMIT_PER_HOUR?: string; DAILY_TOKEN_LIMIT?: string }): Limits {
  return {
    callsPerHour: Math.min(readPositive(env.RATE_LIMIT_PER_HOUR, DEFAULT_CALLS_PER_HOUR), MAX_CALLS_PER_HOUR),
    tokensPerDay: readPositive(env.DAILY_TOKEN_LIMIT, DEFAULT_TOKENS_PER_DAY),
  };
}

// Bieżący dzień w Polsce: od północy do północy. W dniu zmiany czasu ma 23 albo 25 godzin.
export function polishDay(now: Date): { start: Date; end: Date } {
  const midnight = (utcDay: number) => new Date(utcDay - utcOffsetMinutes(TIME_ZONE_PL, new Date(utcDay)) * 60_000);
  const local = now.getTime() + utcOffsetMinutes(TIME_ZONE_PL, now) * 60_000;
  const today = Math.floor(local / DAY_MS) * DAY_MS;
  return { start: midnight(today), end: midnight(today + DAY_MS) };
}

function minutesLabel(count: number): string {
  if (count === 1) return "minutę";
  return `${count} ${new Intl.PluralRules("pl").select(count) === "few" ? "minuty" : "minut"}`;
}

// Np. „5 godz. 12 min”.
export function timeLeftLabel(until: Date, now: Date): string {
  const minutes = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours} godz.`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(" ");
}

// Np. „10 000”. „always”, bo po polsku liczby czterocyfrowe domyślnie nie mają odstępu.
export const numberLabel = (value: number) => new Intl.NumberFormat("pl-PL", { useGrouping: "always" }).format(value);

// ok = wolno wywołać model. Najpierw zapisujemy wywołanie, a potem liczymy. W odwrotnej kolejności
// wiele zapytań wysłanych naraz zobaczyłoby ten sam, jeszcze niepełny licznik.
export async function takeCall(
  store: CallStore,
  call: NewCall,
  { callsPerHour, tokensPerDay }: Limits,
  now: () => Date = () => new Date(),
): Promise<TakenCall> {
  try {
    const id = await store.add(call);
    const time = now();
    const day = polishDay(time);
    const { userId } = call;
    const [rows, tokens] = await Promise.all([
      store.recent({ userId, since: new Date(time.getTime() - HOUR_MS), upTo: id, max: callsPerHour + 1 }),
      store.tokensSince({ userId, since: day.start }),
    ]);
    if (!rows.some((row) => row.id === id)) throw new Error("Licznik nie widzi zapisanego wywołania.");

    if (tokens >= tokensPerDay) {
      await store.remove(id); // odrzucone wywołanie nie zużywa limitu godzinowego
      return {
        ok: false,
        status: 429,
        message:
          `Wykorzystano dzienny limit ${numberLabel(tokensPerDay)} tokenów. ` +
          `Odnowi się o północy czasu polskiego, za ${timeLeftLabel(day.end, time)}.`,
        event: { kind: "limit dzienny", reason: `zużyto ${numberLabel(tokens)} z ${numberLabel(tokensPerDay)} tokenów` },
      };
    }
    if (rows.length > callsPerHour) {
      // Miejsce zwolni się, gdy najstarsze z ostatnich `callsPerHour` wywołań skończy godzinę.
      const freeAt = new Date(rows[callsPerHour].createdAt).getTime() + HOUR_MS;
      const minutes = Math.max(1, Math.ceil((freeAt - time.getTime()) / 60_000));
      await store.remove(id);
      return {
        ok: false,
        status: 429,
        message: `Wykorzystano limit ${callsPerHour} wywołań na godzinę. Spróbuj ponownie za ${minutesLabel(minutes)}.`,
        event: { kind: "limit godzinowy", reason: `ponad ${callsPerHour} wywołań w ciągu godziny` },
      };
    }
    return { ok: true, id };
  } catch (error) {
    console.error(error);
    return {
      ok: false,
      status: 503,
      message: "Nie udało się sprawdzić limitów, więc niczego nie uruchomiono. Spróbuj ponownie za chwilę.",
    };
  }
}

// ---------- zużycie tokenów ----------

// Liczby zwraca AI SDK po każdym kroku. Brak liczby to 0: niczego nie szacujemy.
export type OnUsage = (usage: { inputTokens?: number; outputTokens?: number }, model?: string) => Promise<void>;
export type UsageTotals = { inputTokens: number; outputTokens: number; model?: string };

// Sumuje kolejne kroki jednego wywołania i po każdym zapisuje nową sumę, więc przerwana odpowiedź też się liczy.
// Zapisy idą po kolei, żeby starsza suma nie nadpisała nowszej.
export function createUsageMeter(save: (totals: UsageTotals) => Promise<void>): OnUsage {
  const totals: UsageTotals = { inputTokens: 0, outputTokens: 0 };
  let queue = Promise.resolve();
  return (usage, model) => {
    totals.inputTokens += usage.inputTokens ?? 0;
    totals.outputTokens += usage.outputTokens ?? 0;
    if (model) totals.model = model;
    // Błąd zapisu nie zabiera odpowiedzi. Następny krok zapisze pełną sumę.
    queue = queue.then(() => save({ ...totals })).catch((error) => console.error(error));
    return queue;
  };
}
