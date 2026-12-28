// Wspólne pobieranie JSON dla narzędzi agenta: limit czasu i rozróżnienie
// „brak odpowiedzi” od „odpowiedź z błędem”. Każde narzędzie zamienia to na komunikat po polsku.

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<Response>;

export const TOOL_TIMEOUT_MS = 10_000;
export const TIME_ZONE_PL = "Europe/Warsaw";

// Wikipedia i inne publiczne API proszą o rozpoznawalny User-Agent (bez danych osobowych).
export const USER_AGENT = "MojChatbot-KursLaba/1.0 (projekt kursowy)";

export type JsonResult = { ok: true; status: number; body: unknown } | { ok: false; reason: "network" };

export async function getJson(url: string, fetchImpl: FetchLike, headers?: Record<string, string>): Promise<JsonResult> {
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(TOOL_TIMEOUT_MS), headers });
    const body = await response.json().catch(() => null);
    return { ok: true, status: response.status, body };
  } catch {
    return { ok: false, reason: "network" };
  }
}

// Godzina pobrania w czasie polskim, np. „28 listopada 2026 17:40”.
export function fetchedAtLabel(date: Date): string {
  return new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeStyle: "short", timeZone: TIME_ZONE_PL }).format(date);
}
