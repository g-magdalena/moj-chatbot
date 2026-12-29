import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/app/ThemeToggle";
import UserMenu from "@/app/UserMenu";
import { requireSession } from "@/lib/auth";
import { fetchedAtLabel } from "@/lib/http";
import { numberLabel, timeLeftLabel } from "@/lib/rate-limit";
import { TOP_USERS } from "@/lib/security-panel";
import { type SecurityPanel, loadSecurityPanel } from "@/lib/security-store";
import { reportEvent } from "@/lib/usage";

export const metadata: Metadata = { title: "Bezpieczeństwo" };

function Panel({ panel: { now, day, limits, events, alerts, users } }: { panel: SecurityPanel }) {
  return (
    <>
      <p className="security-day">
        Bieżący dzień liczony jest od: <b>{fetchedAtLabel(day.start)}</b>. Limit dzienny odnowi się za{" "}
        <b>{timeLeftLabel(day.end, now)}</b>.
        <br />
        Limity na osobę: {numberLabel(limits.tokensPerDay)} tokenów dziennie i {limits.callsPerHour} wywołań na godzinę.
      </p>

      <section>
        <h2>Alerty z dzisiaj</h2>
        {alerts.length === 0 ? (
          <p>Nikt nie przekroczył dziś limitu ani się do niego nie zbliżył.</p>
        ) : (
          <ul className="security-alerts">
            {alerts.map(({ id, email, level, text }) => (
              <li key={id}>
                <span className={`priority ${level === "80%" ? "średni" : "wysoki"}`}>{level}</span>
                <span>
                  <b>{email}</b>: {text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Top użytkowników według tokenów zużytych dziś</h2>
        {users.length === 0 ? (
          <p>Dziś nikt jeszcze nie wywołał modelu.</p>
        ) : (
          <div className="mission-table">
            <table className="wide">
              <thead>
                <tr>
                  <th>Użytkownik</th>
                  <th>Wywołania</th>
                  <th>Wejście</th>
                  <th>Wyjście</th>
                  <th>Razem</th>
                  <th>Limit</th>
                </tr>
              </thead>
              <tbody>
                {users.slice(0, TOP_USERS).map((user) => (
                  <tr key={user.id}>
                    <td>{user.email}</td>
                    <td>{numberLabel(user.calls)}</td>
                    <td>{numberLabel(user.input)}</td>
                    <td>{numberLabel(user.output)}</td>
                    <td>
                      <b>{numberLabel(user.total)}</b>
                    </td>
                    <td>{user.percent}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Logi: 50 ostatnich zdarzeń</h2>
        {events.length === 0 ? (
          <p>Nie ma jeszcze żadnych zablokowanych prób.</p>
        ) : (
          <div className="mission-table">
            <table className="wide">
              <thead>
                <tr>
                  <th>Czas polski</th>
                  <th>Użytkownik</th>
                  <th>Rodzaj</th>
                  <th>Powód</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td>
                      <time dateTime={event.created_at}>{fetchedAtLabel(new Date(event.created_at))}</time>
                    </td>
                    <td>{event.user_email ?? "konto bez adresu"}</td>
                    <td>{event.kind}</td>
                    <td>{event.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default async function SecurityPage() {
  // Najpierw sesja, potem rola. Dopiero wtedy serwer czyta dane kluczem secret.
  const { user } = await requireSession("/admin/security");

  let panel: SecurityPanel | null = null;
  if (user.isAdmin) {
    try {
      panel = await loadSecurityPanel(user);
    } catch (error) {
      console.error(error);
    }
  } else {
    await reportEvent(user, "brak dostępu", "wejście na panel bezpieczeństwa");
  }

  return (
    <main className="chat security">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Bezpieczeństwo</h1>
            <p className="tagline">Zablokowane próby i zużycie tokenów, bez treści rozmów</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <UserMenu user={user} />
        </div>
      </header>

      {panel ? (
        <Panel panel={panel} />
      ) : (
        <p className="error" role="alert">
          {user.isAdmin
            ? "Nie udało się wczytać danych panelu. Odśwież stronę za chwilę."
            : "Brak dostępu. Ten panel jest tylko dla administratora."}
        </p>
      )}
    </main>
  );
}
