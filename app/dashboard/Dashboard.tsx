"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { SOURCES, type SourceId, type TravelCard } from "@/lib/travel-types";
import type { CurrentUser } from "@/lib/auth";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";

type Trip = { miasto: string; data: string };
type Cards = Partial<Record<SourceId, TravelCard>>; // brak wpisu = „Ładuję…”
type Summary = { tekst?: string; blad?: string; brak?: string };

// Z sekundami, żeby po „Odśwież” było widać, że dane są nowe.
const timeFormat = new Intl.DateTimeFormat("pl-PL", { timeStyle: "medium", timeZone: "Europe/Warsaw" });

async function post(body: object) {
  const res = await fetch("/api/dashboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json() };
}

async function fetchCard(id: SourceId, trip: Trip, awaria: SourceId | null): Promise<TravelCard> {
  try {
    const { ok, data } = await post({ akcja: "karta", zrodlo: id, awaria, ...trip });
    return ok ? data : { id, stan: "brak", powod: data.blad };
  } catch {
    return { id, stan: "brak", powod: "Brak połączenia z serwerem." };
  }
}

type Props = { user: CurrentUser; defaultDate: string; awaria: SourceId | null };

export default function Dashboard({ user, defaultDate, awaria }: Props) {
  const [miasto, setMiasto] = useState("");
  const [data, setData] = useState(defaultDate);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [cards, setCards] = useState<Cards>({});
  const [summary, setSummary] = useState<Summary | null>(null);
  const [notFound, setNotFound] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const runRef = useRef(false);

  async function load(next: Trip) {
    if (runRef.current) return;
    runRef.current = true;
    setIsBusy(true);
    setTrip(next);
    setCards({});
    setSummary(null);
    setNotFound("");

    try {
      // Każde źródło ładuje się osobno i pokazuje od razu, gdy odpowie.
      const loaded = await Promise.all(
        SOURCES.map(async ({ id }) => {
          const card = await fetchCard(id, next, awaria);
          setCards((current) => ({ ...current, [id]: card }));
          return card;
        }),
      );
      const unknown = loaded.find((card) => card.stan === "brak" && card.nieznaneMiejsce);
      if (unknown?.stan === "brak") {
        setNotFound(unknown.powod);
        setTrip(null);
        return;
      }
      try {
        setSummary((await post({ akcja: "podsumowanie", karty: loaded, ...next })).data);
      } catch {
        setSummary({ blad: "Brak połączenia z serwerem." });
      }
    } finally {
      runRef.current = false;
      setIsBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (miasto.trim() && data) load({ miasto: miasto.trim(), data });
  }

  return (
    <main className="chat dashboard">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Asystent podróży</h1>
            <p className="tagline">Pogoda, waluty, święta, Wikipedia i czas na jednym ekranie</p>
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

      <form className="trip-form" onSubmit={handleSubmit}>
        <label>
          Dokąd jedziesz?
          <input
            type="text"
            placeholder="np. Lizbona"
            maxLength={100}
            value={miasto}
            onChange={(e) => setMiasto(e.target.value)}
          />
        </label>
        <label>
          Kiedy?
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <button type="submit" disabled={!miasto.trim() || !data || isBusy}>
          {isBusy ? "Sprawdzam…" : "Sprawdź"}
        </button>
      </form>

      {awaria && (
        <p className="step-limit">
          Tryb testowy: źródło „{SOURCES.find((s) => s.id === awaria)?.nazwa}” jest celowo wyłączone.{" "}
          <a href="/dashboard">Wróć do zwykłego trybu</a>
        </p>
      )}
      {notFound && (
        <p className="error" role="alert">
          {notFound}
        </p>
      )}

      {trip && (
        <>
          <div className="trip-head">
            <h2>
              {trip.miasto}, {trip.data}
            </h2>
            <button type="button" className="secondary" disabled={isBusy} onClick={() => load(trip)}>
              Odśwież
            </button>
          </div>

          <section className="cards" aria-label="Dane o podróży">
            {SOURCES.map(({ id, nazwa, ikona, zrodlo }) => {
              const card = cards[id];
              const state = !card ? "loading" : card.stan === "ok" ? "ok" : "missing";
              return (
                <article key={id} className={`card ${state}`}>
                  <header>
                    <h3>
                      <span aria-hidden="true">{ikona}</span> {nazwa}
                    </h3>
                    <span className="card-state">
                      {state === "loading" ? "Ładuję…" : state === "ok" ? "OK" : "Brak danych"}
                    </span>
                  </header>
                  {card?.stan === "ok" && (
                    <>
                      <p className="card-value">{card.wartosc}</p>
                      {card.szczegoly.map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                      {card.link && (
                        <a href={card.link} target="_blank" rel="noopener noreferrer">
                          Czytaj w Wikipedii
                        </a>
                      )}
                    </>
                  )}
                  {card?.stan === "brak" && (
                    <>
                      <p className="card-value">Brak danych — spróbuj odświeżyć</p>
                      <p>{card.powod}</p>
                    </>
                  )}
                  <footer>
                    źródło: {zrodlo}
                    {card?.stan === "ok" && <> · pobrano: {timeFormat.format(new Date(card.pobrano))}</>}
                  </footer>
                </article>
              );
            })}
          </section>

          <section className="result trip-summary" aria-label="Podsumowanie agenta" aria-live="polite">
            <h3>Podsumowanie agenta</h3>
            {!summary && <p className="status">Agent przygotuje podsumowanie, gdy pobierze dane…</p>}
            {summary?.tekst && <p>{summary.tekst}</p>}
            {summary?.blad && (
              <p className="error" role="alert">
                {summary.blad}
              </p>
            )}
            {summary?.brak && <p className="step-limit">{summary.brak}</p>}
          </section>
        </>
      )}
    </main>
  );
}
