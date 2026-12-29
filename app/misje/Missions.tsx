"use client";

import { useState } from "react";
import type { Cited, MissionInfo, MissionResult, MissionSection } from "@/lib/mission-types";

export default function Missions({ missions }: { missions: MissionInfo[] }) {
  const [selected, setSelected] = useState(missions[0]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<MissionResult | null>(null);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const key = (field: string) => `${selected.id}-${field}`;
  const isIncomplete = selected.pola.some((field) => !values[key(field.nazwa)]?.trim());

  function handleSelect(mission: MissionInfo) {
    setSelected(mission);
    setResult(null);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy || isIncomplete) return;
    setIsBusy(true);
    setError("");
    setResult(null);
    try {
      const pola = Object.fromEntries(selected.pola.map(({ nazwa }) => [nazwa, values[key(nazwa)]]));
      const res = await fetch("/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ misja: selected.id, pola }),
      });
      const data = (await res.json().catch(() => null)) as { wynik?: MissionResult; message?: string } | null;
      if (res.ok && data?.wynik) setResult(data.wynik);
      else setError(data?.message ?? `Serwer przerwał odpowiedź (HTTP ${res.status}). Spróbuj ponownie.`);
    } catch {
      setError("Brak połączenia z serwerem.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="analysis" aria-label="Misje">
      <div className="mission-list" role="group" aria-label="Wybierz misję">
        {missions.map((mission) => (
          <button
            key={mission.id}
            type="button"
            className="mission-card"
            aria-pressed={mission.id === selected.id}
            disabled={isBusy}
            onClick={() => handleSelect(mission)}
          >
            <strong>{mission.nazwa}</strong>
            <span>{mission.opis}</span>
          </button>
        ))}
      </div>

      <form className="analysis-form" onSubmit={handleSubmit}>
        {selected.pola.map((field) => (
          <label key={key(field.nazwa)} className="mission-field">
            {field.etykieta}
            <input
              type="text"
              maxLength={field.maks}
              placeholder={field.podpowiedz}
              value={values[key(field.nazwa)] ?? ""}
              onChange={(e) => setValues({ ...values, [key(field.nazwa)]: e.target.value })}
            />
          </label>
        ))}
        <button type="submit" disabled={isBusy || isIncomplete}>
          {isBusy ? "Agent pracuje…" : "Uruchom misję"}
        </button>
      </form>

      {isBusy && (
        <p className="status" role="status">
          Agent pracuje… To może potrwać do dwóch minut.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && <Result result={result} />}
    </section>
  );
}

function Result({ result }: { result: MissionResult }) {
  return (
    <article className="result mission-result">
      {result.sekcje.map((section) => (
        <section key={section.tytul}>
          <h2>{section.tytul}</h2>
          <Section section={section} />
        </section>
      ))}
      <section>
        <h2>Źródła</h2>
        {result.zrodla.length === 0 ? (
          <p>Brak źródeł: wyszukiwanie nic nie zwróciło.</p>
        ) : (
          <ol>
            {result.zrodla.map((source) => (
              <li key={source.numer} id={`zrodlo-${source.numer}`} value={source.numer}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.tytul}
                </a>
              </li>
            ))}
          </ol>
        )}
      </section>
      {result.uwagi.map((uwaga) => (
        <p key={uwaga} className="triage-warning">
          ⚠️ {uwaga}
        </p>
      ))}
      <p className="note">Misja wykonana: {result.wykonano}. Sprawdź źródła, zanim użyjesz wyniku.</p>
    </article>
  );
}

function Section({ section }: { section: MissionSection }) {
  if (section.typ === "tekst") return <p>{section.tekst}</p>;
  if (section.typ === "lista") {
    return (
      <ul>
        {section.punkty.map((punkt, index) => (
          <li key={index}>
            <CitedText cited={punkt} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="mission-table" tabIndex={0} role="region" aria-label={section.tytul}>
      <table>
        <thead>
          <tr>
            <th scope="col">Kryterium</th>
            {section.kolumny.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.wiersze.map((row, index) => (
            <tr key={index}>
              <th scope="row">{row.nazwa}</th>
              {row.komorki.map((cell, column) => (
                <td key={column}>
                  <CitedText cited={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CitedText({ cited }: { cited: Cited }) {
  return (
    <>
      {cited.tekst}
      {cited.zrodla.map((n) => (
        <a key={n} className="citation" href={`#zrodlo-${n}`} aria-label={`Źródło ${n}`}>
          [{n}]
        </a>
      ))}
    </>
  );
}
