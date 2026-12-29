import { type Limits, numberLabel } from "./rate-limit.ts";

// Dane panelu bezpieczeństwa (lekcja 10). Czysta logika: z wierszy bazy na to, co widać na stronie.

export type EventRow = {
  id: number;
  created_at: string;
  user_id: string | null;
  user_email: string | null;
  kind: string;
  reason: string;
};
type UsageLike = { user_id: string; user_email: string | null; input_tokens: number; output_tokens: number };

export type UserUsage = { id: string; email: string; calls: number; input: number; output: number; total: number; percent: number };
export type Alert = { id: string; email: string; level: "przekroczony" | "80%"; text: string };

export const TOP_USERS = 10;
const WARNING_PERCENT = 80;
const NO_EMAIL = "konto bez adresu";

// Zużycie z dzisiaj na osobę, od największego. Procent w dół, żeby 100% znaczyło naprawdę cały limit.
export function usageByUser(rows: readonly UsageLike[], tokensPerDay: number): UserUsage[] {
  const users = new Map<string, UserUsage>();
  for (const row of rows) {
    const user = users.get(row.user_id) ?? {
      id: row.user_id,
      email: row.user_email ?? NO_EMAIL,
      calls: 0,
      input: 0,
      output: 0,
      total: 0,
      percent: 0,
    };
    user.calls += 1;
    user.input += row.input_tokens;
    user.output += row.output_tokens;
    user.total = user.input + user.output;
    user.percent = Math.floor((user.total / tokensPerDay) * 100);
    users.set(row.user_id, user);
  }
  return [...users.values()].sort((a, b) => b.total - a.total || b.calls - a.calls);
}

// Kto dziś przekroczył limit i kto zbliża się do limitu dziennego. `events`: dzisiejsze zdarzenia obu limitów.
export function buildAlerts(users: readonly UserUsage[], events: readonly EventRow[], { tokensPerDay }: Limits): Alert[] {
  const exceeded = new Map<string, Alert>();
  for (const event of events) {
    const id = `${event.user_id ?? event.user_email}|${event.kind}`;
    if (!exceeded.has(id)) {
      exceeded.set(id, { id, email: event.user_email ?? NO_EMAIL, level: "przekroczony", text: `${event.kind}: ${event.reason}` });
    }
  }
  const warnings: Alert[] = [];
  for (const user of users) {
    const id = `${user.id}|limit dzienny`;
    if (user.percent < WARNING_PERCENT || exceeded.has(id)) continue;
    const used = `${numberLabel(user.total)} z ${numberLabel(tokensPerDay)} tokenów (${user.percent}%)`;
    if (user.total >= tokensPerDay) {
      exceeded.set(id, { id, email: user.email, level: "przekroczony", text: `limit dzienny: zużyto ${used}` });
    } else {
      warnings.push({ id, email: user.email, level: "80%", text: `blisko limitu dziennego: ${used}` });
    }
  }
  return [...exceeded.values(), ...warnings];
}
