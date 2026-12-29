"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type Account, type AccountSort, showAccounts } from "@/lib/admin-stats";
import { numberLabel } from "@/lib/rate-limit";

const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" });
const dateLabel = (value: string | null) => (value ? dateFormat.format(new Date(value)) : "nigdy");

const SORTS: { key: AccountSort; label: string }[] = [
  { key: "tokens7Days", label: "Najwięcej z 7 dni" },
  { key: "tokensToday", label: "Najwięcej dziś" },
];

export default function Accounts({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<AccountSort>("tokens7Days");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const shown = showAccounts(accounts, search, sort);

  // Przeglądarka wysyła tylko numer konta i czynność. O zgodzie decyduje serwer.
  async function change({ id, email, isBanned }: Account) {
    const question = isBanned
      ? `Odblokować konto ${email}? Ta osoba znów będzie mogła się zalogować i pytać agenta.`
      : `Zablokować konto ${email}? Ta osoba od razu straci dostęp do agenta i nie zaloguje się ponownie. Możesz to cofnąć.`;
    if (!window.confirm(question)) return;
    setBusyId(id);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: isBanned ? "odblokuj" : "zablokuj" }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { message?: string }).message);
      setStatus(`Konto ${email} jest ${isBanned ? "odblokowane" : "zablokowane"}.`);
      router.refresh();
    } catch (problem) {
      const text = problem instanceof TypeError ? "" : (problem as Error).message;
      setError(text || "Nie udało się zmienić blokady. Sprawdź połączenie.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="admin-bar">
        <label className="account-search">
          Szukaj po adresie e-mail
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <div className="tabs" role="group" aria-label="Sortowanie według tokenów">
          {SORTS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={key === sort ? "tab active" : "tab"}
              aria-pressed={key === sort}
              onClick={() => setSort(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p role="status">{status || `Konta na liście: ${numberLabel(shown.length)} z ${numberLabel(accounts.length)}`}</p>

      <div className="mission-table">
        <table className="accounts">
          <thead>
            <tr>
              <th>E-mail</th>
              <th>Założone</th>
              <th>Ostatnie logowanie</th>
              <th className="number">Rozmowy</th>
              <th className="number">Tokeny, 7 dni</th>
              <th className="number">Tokeny, dziś</th>
              <th className="number">Zablokowane próby</th>
              <th>Stan</th>
              <th>Blokada</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((account) => (
              <tr key={account.id}>
                <td className="email">{account.email}</td>
                <td>{dateLabel(account.createdAt)}</td>
                <td>{dateLabel(account.lastSignInAt)}</td>
                <td className="number">{numberLabel(account.conversations)}</td>
                <td className="number">{numberLabel(account.tokens7Days)}</td>
                <td className="number">{numberLabel(account.tokensToday)}</td>
                <td className="number">{numberLabel(account.blockedAttempts)}</td>
                <td>
                  <span className={account.isBanned ? "priority wysoki" : "priority"}>
                    {account.isBanned ? "zablokowane" : "aktywne"}
                  </span>
                </td>
                <td>
                  {account.isAdmin && !account.isBanned ? (
                    "administrator"
                  ) : (
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`${account.isBanned ? "Odblokuj" : "Zablokuj"} konto ${account.email}`}
                      disabled={busyId !== null}
                      onClick={() => change(account)}
                    >
                      {busyId === account.id ? "Chwileczkę…" : account.isBanned ? "Odblokuj" : "Zablokuj"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && <p>Żaden adres nie pasuje do wyszukiwania.</p>}
      <p>
        Rozmowy i zablokowane próby liczone są od początku, z tabel conversations i security_events. Tokeny pochodzą z tabeli
        api_usage, a „7 dni” obejmuje dzisiejszy dzień.
      </p>
    </>
  );
}
