"use client";

import { useState } from "react";
import CopyButton from "../CopyButton";
import type { Cited, MissionField, MissionInfo, MissionResult, MissionSection } from "@/lib/mission-types";
import { MARKER } from "@/lib/triage";

export default function Missions({ missions }: { missions: MissionInfo[] }) {
  const [selected, setSelected] = useState(missions[0]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<MissionResult | null>(null);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const key = (field: string) => `${selected.id}-${field}`;
  const isIncomplete = selected.pola.some((field) => !values[key(field.nazwa)]?.trim());

  const inputProps = (field: MissionField) => ({
    maxLength: field.maks,
    placeholder: field.podpowiedz,
    value: values[key(field.nazwa)] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues({ ...values, [key(field.nazwa)]: e.target.value }),
  });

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
      else setError(data?.message ?? "Serwer nie zdążył odpowiedzieć. Spróbuj ponownie.");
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

      <details className="mission-contract" key={selected.id}>
        <summary>Jak działa ta misja</summary>
        <dl>
          <dt>Cel</dt>
          <dd>{selected.kontrakt.cel}</dd>
          <dt>Wejście</dt>
          <dd>{selected.kontrakt.wejscie}</dd>
          <dt>Narzędzia</dt>
          <dd>{selected.kontrakt.narzedzia}</dd>
          <dt>Wynik</dt>
          <dd>{selected.kontrakt.wynik}</dd>
          <dt>Co sprawdzasz</dt>
          <dd>{selected.kontrakt.kontrola}</dd>
        </dl>
      </details>

      <form className="analysis-form" onSubmit={handleSubmit}>
        {selected.pola.map((field) => (
          <div key={key(field.nazwa)} className="mission-field">
            <label className="mission-field">
              {field.etykieta}
              {field.wiersze ? (
                <textarea rows={field.wiersze} {...inputProps(field)} />
              ) : (
                <input type="text" {...inputProps(field)} />
              )}
            </label>
            {field.przyklad && (
              <button
                type="button"
                className="secondary mission-example"
                disabled={isBusy}
                onClick={() => setValues({ ...values, [key(field.nazwa)]: field.przyklad! })}
              >
                Wstaw przykład
              </button>
            )}
          </div>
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
          <p>Brak: ten wynik nie opiera się na żadnym źródle.</p>
        ) : (
          <ol>
            {result.zrodla.map((source) => (
              <li key={source.numer} id={`zrodlo-${source.numer}`} value={source.numer}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.tytul}
                  </a>
                ) : (
                  <strong>📎 {source.tytul}</strong>
                )}
                {source.cytat && <blockquote>{source.cytat}</blockquote>}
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
  if (section.typ === "szkic") {
    return (
      <>
        <p className="draft">
          {section.tekst.split(MARKER).map((part, index) => (index % 2 ? <mark key={index}>{part}</mark> : part))}
        </p>
        <div className="triage-actions">
          <CopyButton text={section.tekst} label="Kopiuj szkic" />
        </div>
      </>
    );
  }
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
      <table className={section.kolumny.length > 1 ? "wide" : undefined}>
        <thead>
          <tr>
            <th scope="col">{section.kolumny.length > 1 ? "Kryterium" : "Pytanie"}</th>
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
