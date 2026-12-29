import type { Metadata } from "next";
import AdminPage, { loadForAdmin } from "@/app/admin/AdminPage";
import { requireSession } from "@/lib/auth";
import { fetchedAtLabel } from "@/lib/http";
import { numberLabel, timeLeftLabel } from "@/lib/rate-limit";
import { TOP_USERS } from "@/lib/security-panel";
import { type SecurityPanel, loadSecurityPanel } from "@/lib/security-store";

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
  const { user } = await requireSession("/admin/security");
  const panel = await loadForAdmin(user, "wejście na panel bezpieczeństwa", () => loadSecurityPanel(user));
  return (
    <AdminPage
      user={user}
      path="/admin/security"
      title="Bezpieczeństwo"
      tagline="Zablokowane próby i zużycie tokenów, bez treści rozmów"
    >
      {panel && <Panel panel={panel} />}
    </AdminPage>
  );
}
