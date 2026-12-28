"use client";

import { useState } from "react";
import { MAX_FACT_VALUE, MAX_NAME, type Profile } from "@/lib/profile";

type RowProps = {
  label: string;
  value: string;
  maxLength: number;
  isBusy: boolean;
  onSave: (value: string) => void;
  onRemove: () => void;
};

// Jedna pozycja profilu: pole do poprawienia oraz przyciski „Zapisz” i „Usuń”.
function Row({ label, value, maxLength, isBusy, onSave, onRemove }: RowProps) {
  const [draft, setDraft] = useState(value);
  const changed = draft.trim() !== "" && draft.trim() !== value;
  return (
    <form
      className="profile-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && !isBusy) onSave(draft);
      }}
    >
      <label>
        <span>{label}</span>
        <input type="text" value={draft} maxLength={maxLength} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <button type="submit" className="secondary" disabled={!changed || isBusy}>
        Zapisz
      </button>
      <button type="button" className="secondary" disabled={isBusy} onClick={onRemove}>
        Usuń
      </button>
    </form>
  );
}

export default function ProfileEditor({ initial }: { initial: Profile }) {
  const [profile, setProfile] = useState(initial);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  async function send(method: "POST" | "DELETE", body: object | null, done: string) {
    setIsBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      const data = (await res.json()) as { profile?: Profile; message?: string };
      if (!res.ok || !data.profile) throw new Error(data.message);
      setProfile(data.profile);
      setMessage({ text: done, isError: false });
    } catch (problem) {
      setMessage({ text: (problem as Error).message || "Nie udało się zapisać zmiany.", isError: true });
    } finally {
      setIsBusy(false);
    }
  }

  const facts = Object.entries(profile.preferences);
  const isEmpty = !profile.name && facts.length === 0;

  return (
    <>
      {isEmpty && <p>Agent jeszcze nic o Tobie nie wie. Powiedz mu na czacie, jak masz na imię albo co lubisz.</p>}
      {/* `key` z wartością odświeża pole, gdy zapisana treść się zmieni. */}
      {profile.name && (
        <Row
          key={`imie-${profile.name}`}
          label="imię"
          value={profile.name}
          maxLength={MAX_NAME}
          isBusy={isBusy}
          onSave={(imie) => send("POST", { akcja: "imie", imie }, "Zapisano imię.")}
          onRemove={() => send("POST", { akcja: "usun-imie" }, "Usunięto imię.")}
        />
      )}
      {facts.map(([nazwa, wartosc]) => (
        <Row
          key={`${nazwa}-${wartosc}`}
          label={nazwa}
          value={wartosc}
          maxLength={MAX_FACT_VALUE}
          isBusy={isBusy}
          onSave={(value) => send("POST", { akcja: "fakt", nazwa, wartosc: value }, `Zapisano: ${nazwa}.`)}
          onRemove={() => send("POST", { akcja: "usun-fakt", nazwa }, `Usunięto: ${nazwa}.`)}
        />
      ))}
      {message && (
        <p className={message.isError ? "error" : "status"} role={message.isError ? "alert" : "status"}>
          {message.text}
        </p>
      )}
      {!isEmpty && (
        <button
          type="button"
          className="secondary profile-clear"
          disabled={isBusy}
          onClick={() => {
            if (window.confirm("Usunąć wszystko, co agent o Tobie pamięta? Tego nie da się cofnąć.")) {
              send("DELETE", null, "Profil wyczyszczony.");
            }
          }}
        >
          Wyczyść cały profil
        </button>
      )}
      <p className="tagline">Zapisane rozmowy zostają w Historii, nawet gdy usuniesz informację z profilu.</p>
    </>
  );
}
