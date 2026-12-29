import type { CurrentUser } from "./auth";
import { type Limits, polishDay } from "./rate-limit";
import { type Alert, type EventRow, type UserUsage, buildAlerts, usageByUser } from "./security-panel";
import { securityEventsTable } from "./supabase";
import { currentLimits, usageSince } from "./usage";

const LOG_SIZE = 50;
const COLUMNS = "id, created_at, user_id, user_email, kind, reason";

export type SecurityPanel = {
  now: Date;
  day: { start: Date; end: Date };
  limits: Limits;
  events: EventRow[];
  alerts: Alert[];
  users: UserUsage[];
};

// Dane wszystkich osób, więc funkcja sama jeszcze raz sprawdza rolę, zanim dotknie bazy.
export async function loadSecurityPanel(user: CurrentUser): Promise<SecurityPanel> {
  if (!user.isAdmin) throw new Error("Panel bezpieczeństwa jest tylko dla administratora.");
  const now = new Date();
  const day = polishDay(now);
  const limits = currentLimits();

  const [usage, latest, today] = await Promise.all([
    usageSince(day.start),
    securityEventsTable().select(COLUMNS).order("id", { ascending: false }).limit(LOG_SIZE),
    securityEventsTable()
      .select(COLUMNS)
      .in("kind", ["limit godzinowy", "limit dzienny"])
      .gte("created_at", day.start.toISOString())
      .order("id", { ascending: false })
      .limit(1000),
  ]);
  const error = latest.error ?? today.error;
  if (error) throw new Error(`Nie odczytano zdarzeń: ${error.message}`);

  const users = usageByUser(usage, limits.tokensPerDay);
  return { now, day, limits, events: latest.data ?? [], alerts: buildAlerts(users, today.data ?? [], limits), users };
}
