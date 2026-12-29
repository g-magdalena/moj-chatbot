import {
  type Account,
  type AuthAccount,
  type BanChange,
  type ConversationEntry,
  type Dashboard,
  type Period,
  banProblem,
  buildAccounts,
  buildDashboard,
  isBanned,
  lastDays,
} from "./admin-stats";
import type { CurrentUser } from "./auth";
import { accountsAdmin, conversationDates, securityEventsTable } from "./supabase";
import { reportEvent, usageSince } from "./usage";

// Odczyt i zmiany dla panelu administratora (lekcja 11). To dane wszystkich osób,
// więc każda funkcja sama jeszcze raz sprawdza rolę, zanim dotknie bazy.
function requireAdmin(user: CurrentUser): void {
  if (!user.isAdmin) throw new Error("Panel jest tylko dla administratora.");
}

const PAGE = 500;
const ACCOUNTS_PAGE = 1000;

// Baza oddaje najwyżej 1000 wierszy naraz, więc czytamy porcjami od najnowszych.
async function readAll<T extends { id: number }>(
  page: (before: number | null) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.at(-1)?.id ?? null);
    if (error) throw new Error(`Nie odczytano danych panelu: ${error.message}`);
    const part = (data ?? []) as T[];
    rows.push(...part);
    if (part.length < PAGE) return rows;
  }
}

const loadConversations = (since?: Date) =>
  readAll<ConversationEntry & { id: number }>((before) => {
    let query = conversationDates();
    if (since) query = query.gte("created_at", since.toISOString());
    if (before !== null) query = query.lt("id", before);
    return query.order("id", { ascending: false }).limit(PAGE);
  });

const loadEventKinds = () =>
  readAll<{ id: number; user_id: string | null; kind: string }>((before) => {
    let query = securityEventsTable().select("id, user_id, kind");
    if (before !== null) query = query.lt("id", before);
    return query.order("id", { ascending: false }).limit(PAGE);
  });

async function loadAuthAccounts(): Promise<AuthAccount[]> {
  const accounts: AuthAccount[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await accountsAdmin().list(page, ACCOUNTS_PAGE);
    if (error) throw new Error(`Nie odczytano kont: ${error.message}`);
    accounts.push(...data.users);
    if (data.users.length < ACCOUNTS_PAGE) return accounts;
  }
}

export async function loadDashboard(user: CurrentUser, period: Period): Promise<Dashboard> {
  requireAdmin(user);
  const now = new Date();
  const since = lastDays(now, period)[0];
  const [usage, conversations] = await Promise.all([usageSince(since), loadConversations(since)]);
  return buildDashboard(usage, conversations, now, period);
}

export async function loadAccounts(user: CurrentUser): Promise<Account[]> {
  requireAdmin(user);
  const now = new Date();
  const [accounts, conversations, usage, events] = await Promise.all([
    loadAuthAccounts(),
    loadConversations(),
    usageSince(lastDays(now, 7)[0]),
    loadEventKinds(),
  ]);
  return buildAccounts(accounts, conversations, usage, events, now, process.env.ADMIN_EMAILS);
}

export type BanResult = { ok: true } | { ok: false; status: 400 | 404; message: string };

export async function changeBan(user: CurrentUser, { id, ban }: BanChange): Promise<BanResult> {
  requireAdmin(user);
  const accounts = accountsAdmin();
  const found = await accounts.get(id);
  if (found.error?.status === 404) return { ok: false, status: 404, message: "Nie ma takiego konta." };
  if (found.error) throw new Error(`Nie odczytano konta: ${found.error.message}`);

  const target: AuthAccount = found.data.user;
  const problem = ban ? banProblem(user.id, target, process.env.ADMIN_EMAILS) : null;
  if (problem) return { ok: false, status: 400, message: problem };
  if (isBanned(target, new Date()) === ban) return { ok: true }; // ktoś zrobił to przed chwilą, więc nie ma czego zapisywać

  const { error } = await accounts.setBan(id, ban);
  if (error) throw new Error(`Nie zmieniono blokady: ${error.message}`);
  // Kto: administrator w kolumnie osoby. Kogo: adres w powodzie. Kiedy: data wiersza.
  await reportEvent(user, ban ? "blokada konta" : "odblokowanie konta", `konto ${target.email || id}`);
  return { ok: true };
}
