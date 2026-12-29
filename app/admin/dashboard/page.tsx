import type { Metadata } from "next";
import Link from "next/link";
import AdminPage, { loadForAdmin } from "@/app/admin/AdminPage";
import { type Dashboard, PERIODS, type Period, readPeriod } from "@/lib/admin-stats";
import { loadDashboard } from "@/lib/admin-store";
import { requireSession } from "@/lib/auth";
import { TIME_ZONE_PL } from "@/lib/http";
import { costLabel } from "@/lib/pricing";
import { numberLabel } from "@/lib/rate-limit";
import Charts from "./Charts";

export const metadata: Metadata = { title: "Użycie" };

const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeZone: TIME_ZONE_PL });

function Tile({ label, value, detail, source }: { label: string; value: string; detail?: string; source: string }) {
  return (
    <div className="tile">
      <h2>{label}</h2>
      <strong>{value}</strong>
      {detail && <p>{detail}</p>}
      <p className="source">{source}</p>
    </div>
  );
}

function Numbers({ dashboard: { since, days, totals }, period }: { dashboard: Dashboard; period: Period }) {
  const range = `ostatnie ${period} dni`;
  return (
    <>
      <div className="admin-bar">
        <p>Od {dateFormat.format(since)} do teraz, razem z dzisiejszym dniem. Dni liczone są według czasu polskiego.</p>
        <nav className="tabs" aria-label="Okres">
          {PERIODS.map((item) => (
            <Link
              key={item}
              className={item === period ? "tab active" : "tab"}
              aria-current={item === period ? "true" : undefined}
              href={`/admin/dashboard?okres=${item}`}
            >
              {item} dni
            </Link>
          ))}
        </nav>
      </div>

      <div className="tiles">
        <Tile
          label="Użytkownicy"
          value={numberLabel(totals.users)}
          detail="Różne osoby, które użyły agenta"
          source={`Tabela api_usage, ${range}`}
        />
        <Tile
          label="Rozmowy"
          value={numberLabel(totals.conversations)}
          detail="Rozpoczęte i nieusunięte"
          source={`Tabela conversations, ${range}`}
        />
        <Tile
          label="Tokeny"
          value={numberLabel(totals.input + totals.output)}
          detail={`Wejściowe:\u00a0${numberLabel(totals.input)}, wyjściowe:\u00a0${numberLabel(totals.output)}`}
          source={`Tabela api_usage, ${range}`}
        />
        <Tile
          label="Koszt (szacunek)"
          value={costLabel(totals.cost)}
          detail={
            totals.unknownCost > 0
              ? `Bez znanego kosztu: ${numberLabel(totals.unknownCost)} z ${numberLabel(totals.calls)} wywołań`
              : "Znamy koszt wszystkich wywołań"
          }
          source={`Tokeny z tabeli api_usage razy cena modelu z pliku lib/pricing.ts, ${range}`}
        />
      </div>

      <Charts days={days} />

      <details>
        <summary>Pokaż te same dane w tabeli</summary>
        <div className="mission-table">
          <table className="wide">
            <thead>
              <tr>
                <th>Dzień</th>
                <th className="number">Użytkownicy</th>
                <th className="number">Rozmowy</th>
                <th className="number">Wejście</th>
                <th className="number">Wyjście</th>
                <th className="number">Koszt (szacunek)</th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map((item) => (
                <tr key={item.day}>
                  <td>{item.day}</td>
                  <td className="number">{numberLabel(item.users)}</td>
                  <td className="number">{numberLabel(item.conversations)}</td>
                  <td className="number">{numberLabel(item.input)}</td>
                  <td className="number">{numberLabel(item.output)}</td>
                  <td className="number">{costLabel(item.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <p>
        Koszt nieznany oznacza, że wywołanie nie ma zapisanych tokenów (na przykład zatrzymaliśmy je przed modelem) albo
        model nie ma ceny w pliku. Takie wywołania nie są doliczone. Porannych raportów i webhooka nie ma w tabeli
        api_usage, więc nie ma ich też tutaj.
      </p>
    </>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ okres?: string | string[] }> }) {
  const { user } = await requireSession("/admin/dashboard");
  const period = readPeriod((await searchParams).okres);
  const dashboard = await loadForAdmin(user, "wejście na panel użycia", () => loadDashboard(user, period));
  return (
    <AdminPage user={user} path="/admin/dashboard" title="Użycie" tagline="Ile osób korzysta z agenta i ile to kosztuje">
      {dashboard && <Numbers dashboard={dashboard} period={period} />}
    </AdminPage>
  );
}
