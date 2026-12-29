import { isAdminEmail } from "./admin.ts";
import { TIME_ZONE_PL } from "./http.ts";
import { type PricedCall, estimateCost } from "./pricing.ts";
import { polishDay } from "./rate-limit.ts";
import type { EventKind } from "./security-events.ts";

// Dane panelu administratora (lekcja 11). Czysta logika: z wierszy bazy na liczby, wykresy i tabelę kont.

export const PERIODS = [7, 30] as const;
export type Period = (typeof PERIODS)[number];
export const readPeriod = (value: unknown): Period => (value === "30" ? 30 : 7);

export type UsageEntry = PricedCall & { user_id: string };
export type ConversationEntry = { user_id: string | null; created_at: string };

type Numbers = {
  users: number;
  conversations: number;
  input: number;
  output: number;
  // null = były wywołania, ale dla żadnego nie znamy kosztu. Zero = nie było wywołań.
  cost: number | null;
  calls: number;
  unknownCost: number;
};
export type DayNumbers = Numbers & { day: string };
export type Dashboard = { since: Date; days: DayNumbers[]; totals: Numbers };

const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE_PL }); // RRRR-MM-DD
const dayKey = (date: Date | string) => dayFormat.format(new Date(date));

// Początki ostatnich `count` polskich dni, razem z dzisiejszym. Cofamy się po północach, więc zmiana czasu nie psuje listy.
export function lastDays(now: Date, count: number): Date[] {
  const days = [polishDay(now).start];
  while (days.length < count) days.unshift(polishDay(new Date(days[0].getTime() - 1)).start);
  return days;
}

function summarize(usage: readonly UsageEntry[], conversations: number): Numbers {
  const costs = usage.map(estimateCost);
  const known = costs.filter((cost) => cost !== null);
  return {
    users: new Set(usage.map((row) => row.user_id)).size,
    conversations,
    input: usage.reduce((sum, row) => sum + row.input_tokens, 0),
    output: usage.reduce((sum, row) => sum + row.output_tokens, 0),
    cost: usage.length > 0 && known.length === 0 ? null : known.reduce((sum, cost) => sum + cost, 0),
    calls: usage.length,
    unknownCost: usage.length - known.length,
  };
}

function groupByDay<T extends { created_at: string }>(rows: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = dayKey(row.created_at);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

// Kafelki i wykresy z tych samych wierszy, więc zawsze do siebie pasują.
export function buildDashboard(
  usage: readonly UsageEntry[],
  conversations: readonly ConversationEntry[],
  now: Date,
  period: Period,
): Dashboard {
  const starts = lastDays(now, period);
  const usageByDay = groupByDay(usage);
  const conversationsByDay = groupByDay(conversations);
  const keys = starts.map(dayKey);
  return {
    since: starts[0],
    days: keys.map((day) => ({ day, ...summarize(usageByDay.get(day) ?? [], conversationsByDay.get(day)?.length ?? 0) })),
    totals: summarize(
      keys.flatMap((day) => usageByDay.get(day) ?? []),
      keys.reduce((sum, day) => sum + (conversationsByDay.get(day)?.length ?? 0), 0),
    ),
  };
}

// ---------- konta ----------

export type AuthAccount = {
  id: string;
  email?: string;
  created_at: string;
  last_sign_in_at?: string;
  banned_until?: string;
};
export type Account = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  conversations: number;
  tokens7Days: number;
  tokensToday: number;
  blockedAttempts: number;
  isBanned: boolean;
  // Własne konto i konta z ADMIN_EMAILS: nie da się ich zablokować.
  isAdmin: boolean;
};

export const isBanned = (account: Pick<AuthAccount, "banned_until">, now: Date): boolean =>
  account.banned_until !== undefined && new Date(account.banned_until).getTime() > now.getTime();

// Decyzje administratora są w tym samym dzienniku, ale nie są próbami zatrzymanymi przez aplikację.
export const ADMIN_DECISIONS: readonly EventKind[] = ["blokada konta", "odblokowanie konta"];

export function buildAccounts(
  accounts: readonly AuthAccount[],
  conversations: readonly ConversationEntry[],
  usage7Days: readonly UsageEntry[],
  events: readonly { user_id: string | null; kind: string }[],
  now: Date,
  adminList: string | undefined,
): Account[] {
  const count = (rows: readonly { user_id: string | null }[]) => {
    const counts = new Map<string | null, number>();
    for (const row of rows) counts.set(row.user_id, (counts.get(row.user_id) ?? 0) + 1);
    return counts;
  };
  const tokens = (rows: readonly UsageEntry[]) => {
    const sums = new Map<string, number>();
    for (const row of rows) sums.set(row.user_id, (sums.get(row.user_id) ?? 0) + row.input_tokens + row.output_tokens);
    return sums;
  };
  const today = polishDay(now).start.getTime();
  const conversationCounts = count(conversations);
  const attempts = count(events.filter((event) => !(ADMIN_DECISIONS as readonly string[]).includes(event.kind)));
  const tokens7Days = tokens(usage7Days);
  const tokensToday = tokens(usage7Days.filter((row) => new Date(row.created_at).getTime() >= today));

  return accounts.map((account) => ({
    id: account.id,
    email: account.email || "konto bez adresu",
    createdAt: account.created_at,
    lastSignInAt: account.last_sign_in_at ?? null,
    conversations: conversationCounts.get(account.id) ?? 0,
    tokens7Days: tokens7Days.get(account.id) ?? 0,
    tokensToday: tokensToday.get(account.id) ?? 0,
    blockedAttempts: attempts.get(account.id) ?? 0,
    isBanned: isBanned(account, now),
    isAdmin: isAdminEmail(account.email ?? "", adminList),
  }));
}

export type AccountSort = "tokens7Days" | "tokensToday";

export function showAccounts(accounts: readonly Account[], search: string, sort: AccountSort): Account[] {
  const wanted = search.trim().toLowerCase();
  return accounts
    .filter((account) => account.email.toLowerCase().includes(wanted))
    .sort((a, b) => b[sort] - a[sort] || a.email.localeCompare(b.email, "pl"));
}

// ---------- blokowanie ----------

export type BanChange = { id: string; ban: boolean };

// Przeglądarka podaje tylko numer konta i czynność. Wszystko inne serwer sprawdza sam.
export function readBanChange(body: unknown): BanChange | null {
  const { id, action } = (body ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  if (action !== "zablokuj" && action !== "odblokuj") return null;
  return { id: id.toLowerCase(), ban: action === "zablokuj" };
}

// Powód odmowy albo null. `target` to konto odczytane z Supabase, a nie dane z przeglądarki.
export function banProblem(adminId: string, target: Pick<AuthAccount, "id" | "email">, adminList: string | undefined): string | null {
  if (target.id === adminId) return "Nie możesz zablokować własnego konta.";
  if (isAdminEmail(target.email ?? "", adminList)) return "Nie można zablokować konta administratora.";
  return null;
}
