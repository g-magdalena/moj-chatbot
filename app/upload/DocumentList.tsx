"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { chunksLabel } from "@/lib/chunks";
import type { DocumentSummary } from "@/lib/knowledge";

const dateFormat = new Intl.DateTimeFormat("pl-PL", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Warsaw" });

export default function DocumentList({ documents }: { documents: DocumentSummary[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function remove({ id, title }: DocumentSummary) {
    if (!window.confirm(`Usunąć dokument „${title}” razem z fragmentami? Tego nie da się cofnąć.`)) return;
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/knowledge?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { message?: string }).message);
      router.refresh();
    } catch (problem) {
      const text = problem instanceof TypeError ? "" : (problem as Error).message;
      setError(text || "Nie udało się usunąć dokumentu. Sprawdź połączenie.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {documents.length === 0 && <p>Baza wiedzy jest pusta. Dodaj pierwszy dokument.</p>}
      <ul className="document-list">
        {documents.map((document) => (
          <li key={document.id}>
            <div>
              <b>{document.title}</b>
              <span>
                {dateFormat.format(new Date(document.createdAt))} · {chunksLabel(document.chunkCount)}
              </span>
            </div>
            <button
              type="button"
              className="secondary"
              aria-label={`Usuń dokument ${document.title}`}
              disabled={busyId !== null}
              onClick={() => remove(document)}
            >
              Usuń
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
