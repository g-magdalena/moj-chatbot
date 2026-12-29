import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { type SavedBriefing, listBriefings } from "@/lib/briefings-store";
import { fetchedAtLabel } from "@/lib/http";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";

export const metadata: Metadata = { title: "Briefingi" };

// Linki w briefingu wstawia nasz kod, więc można je kliknąć. Treść z webhooka pochodzi z zewnątrz i zostaje zwykłym tekstem.
function Content({ content, trigger }: { content: string; trigger: string }) {
  if (trigger === "webhook") return <div className="briefing-content">{content}</div>;
  return (
    <div className="briefing-content">
      {content.split("\n").map((line, index) => (
        <span key={index}>
          {/^https:\/\/news\.google\.com\/\S+$/.test(line) ? (
            <a href={line} target="_blank" rel="noopener noreferrer">
              Otwórz artykuł
            </a>
          ) : (
            line
          )}
          {"\n"}
        </span>
      ))}
    </div>
  );
}

export default async function BriefingsPage() {
  // Najpierw sesja. Dopiero potem serwer czyta wspólne raporty kluczem secret.
  const { user } = await requireSession("/briefings");

  let briefings: SavedBriefing[] | null = null;
  try {
    briefings = await listBriefings();
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Briefingi</h1>
            <p className="tagline">Raporty, które agent przygotował sam. 20 ostatnich, godziny w czasie polskim.</p>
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

      {briefings === null && (
        <p className="error" role="alert">
          Nie udało się wczytać briefingów z bazy. Odśwież stronę za chwilę.
        </p>
      )}
      {briefings?.length === 0 && <p>Nie ma jeszcze żadnych briefingów.</p>}
      {briefings && briefings.length > 0 && (
        <ul className="history-list">
          {briefings.map(({ id, created_at, content, status, trigger_type }) => (
            <li key={id}>
              <details className="mission-contract">
                <summary className="briefing-summary">
                  <b>
                    <time dateTime={created_at}>{fetchedAtLabel(new Date(created_at))}</time>
                  </b>
                  <span className="priority">{trigger_type}</span>
                  <span className={`priority status-${status}`}>{status}</span>
                </summary>
                <Content content={content} trigger={trigger_type} />
              </details>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
