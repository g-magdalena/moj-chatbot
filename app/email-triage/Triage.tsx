"use client";

import { useState } from "react";
import { MARKER, MAX_MAILS, type TriageCard, countPriorities } from "@/lib/triage";
import CopyButton from "../CopyButton";

export default function Triage() {
  const [text, setText] = useState("");
  const [cards, setCards] = useState<TriageCard[]>([]);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy || !text.trim()) return;
    setIsBusy(true);
    setError("");
    setCards([]);
    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maile: text }),
      });
      const data = (await res.json().catch(() => null)) as { karty?: TriageCard[]; message?: string } | null;
      if (res.ok && data?.karty) setCards(data.karty);
      else setError(data?.message ?? `Serwer przerwał odpowiedź (HTTP ${res.status}). Spróbuj ponownie.`);
    } catch {
      setError("Brak połączenia z serwerem.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="analysis" aria-label="Triage maili">
      <form className="analysis-form" onSubmit={handleSubmit}>
        <label htmlFor="mails">Maile do posortowania</label>
        <p className="note">
          Oddziel maile linią z samymi trzema myślnikami (---). Najwyżej {MAX_MAILS} naraz. Nie wklejaj prawdziwych danych
          klientów.
        </p>
        <textarea
          id="mails"
          rows={12}
          placeholder={"Od: Jan Kowalski <jan@example.com>\nTemat: Pytanie o ofertę\nDzień dobry, …\n---\nOd: …"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={isBusy || !text.trim()}>
          {isBusy ? "Agent sortuje…" : "Posortuj"}
        </button>
      </form>

      {isBusy && (
        <p className="status" role="status">
          Agent sortuje… To może potrwać do minuty.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {cards.length > 0 && <Summary cards={cards} />}
      {cards.map((card) => (
        <Card key={card.numer} card={card} />
      ))}
      {cards.length > 0 && <p className="note">To tylko szkice. Aplikacja niczego nie wysyła.</p>}
    </section>
  );
}

function Summary({ cards }: { cards: TriageCard[] }) {
  const counts = countPriorities(cards);
  return (
    <p className="triage-summary" role="status">
      <span className="priority wysoki">wysoki: {counts.wysoki}</span>
      <span className="priority średni">średni: {counts.średni}</span>
      <span className="priority niski">niski: {counts.niski}</span>
      {counts.bledy > 0 && <span className="priority">z błędem: {counts.bledy}</span>}
    </p>
  );
}

function Card({ card }: { card: TriageCard }) {
  return (
    <article className="result">
      <header className="triage-head">
        <div>
          <h2>{card.nadawca}</h2>
          <p>{card.temat}</p>
        </div>
        {card.ok && <span className={`priority ${card.priorytet}`}>{card.priorytet}</span>}
      </header>
      {card.ok ? (
        <>
          <dl>
            <dt>Kategoria</dt>
            <dd>{card.kategoria}</dd>
            <dt>Dlaczego</dt>
            <dd>{card.uzasadnienie}</dd>
          </dl>
          <h3>Szkic odpowiedzi</h3>
          <p className="draft">
            {/* Miejsca do uzupełnienia są wyróżnione, żeby nikt ich nie przeoczył. */}
            {card.szkic.split(MARKER).map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part))}
          </p>
          {card.zrodla.length > 0 && <p className="note">📎 Źródło: {card.zrodla.join(", ")}</p>}
          {card.uwagi.map((uwaga) => (
            <p key={uwaga} className="triage-warning">
              ⚠️ {uwaga}
            </p>
          ))}
          <div className="triage-actions">
            <CopyButton text={card.szkic} label="Kopiuj szkic" />
          </div>
        </>
      ) : (
        <p className="error" role="alert">
          {card.message}
        </p>
      )}
    </article>
  );
}
