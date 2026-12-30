"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_CONTENT, MAX_TITLE, checkDocument, chunksLabel } from "@/lib/chunks";
import { type ImportEvent, STAGE_LABELS } from "@/lib/knowledge-types";

// Czyta postęp importu linia po linii i zwraca ostatnie zdarzenie.
async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: ImportEvent) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let last: ImportEvent | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return last;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      last = JSON.parse(line) as ImportEvent;
      onEvent(last);
    }
  }
}

export default function UploadForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<{ text: string; isError: boolean } | null>(null);
  const isBusy = progress !== "";

  async function send(replace: boolean): Promise<ImportEvent | null> {
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, content, replace }),
    });
    if (!res.ok || !res.body) {
      const { message } = (await res.json().catch(() => ({}))) as { message?: string };
      throw new Error(message);
    }
    return readEvents(res.body, (event) => {
      if (event.type === "etap") setProgress(STAGE_LABELS[event.stage]);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    const checked = checkDocument({ title, content });
    if ("message" in checked) {
      setResult({ text: checked.message, isError: true });
      return;
    }
    setResult(null);
    setProgress(STAGE_LABELS.dziele);
    try {
      let last = await send(false);
      if (last?.type === "istnieje") {
        const name = checked.document.title;
        if (!window.confirm(`Dokument „${name}” już jest w bazie. Zastąpić go nową wersją? Starej nie da się przywrócić.`)) {
          setResult({ text: "Nic nie zmieniono. W bazie została poprzednia wersja.", isError: false });
          return;
        }
        last = await send(true);
      }
      if (last?.type === "zapisano") {
        setResult({ text: `Zapisano dokument „${last.title}”: ${chunksLabel(last.chunkCount)}`, isError: false });
        setTitle("");
        setContent("");
      } else if (last?.type === "blad") {
        setResult({ text: `Etap „${STAGE_LABELS[last.stage]}”: ${last.message}`, isError: true });
      } else {
        throw new Error("Połączenie przerwało się w trakcie importu. Sprawdź listę dokumentów, zanim spróbujesz ponownie.");
      }
      router.refresh();
    } catch (problem) {
      const text = problem instanceof TypeError ? "" : (problem as Error).message;
      setResult({ text: text || "Brak połączenia z serwerem. Sprawdź listę dokumentów i spróbuj ponownie.", isError: true });
    } finally {
      setProgress("");
    }
  }

  return (
    <form className="analysis-form upload-form" onSubmit={handleSubmit}>
      <label htmlFor="title">Tytuł</label>
      <input
        id="title"
        type="text"
        value={title}
        maxLength={MAX_TITLE}
        placeholder="np. Cennik 2026"
        disabled={isBusy}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label htmlFor="content">Treść</label>
      <textarea
        id="content"
        rows={10}
        value={content}
        placeholder="Wklej tekst. Akapity oddziel pustą linią: każdy będzie osobnym fragmentem."
        disabled={isBusy}
        onChange={(e) => setContent(e.target.value)}
      />
      <p className="tagline">
        {content.length} / {MAX_CONTENT} znaków. Treść może zobaczyć każda zalogowana osoba, więc nie wklejaj
        danych osobowych ani poufnych dokumentów.
      </p>
      {isBusy && (
        <p className="status" role="status">
          {progress}
        </p>
      )}
      {result && (
        <p className={result.isError ? "error" : "upload-ok"} role={result.isError ? "alert" : "status"}>
          {result.text}
        </p>
      )}
      <button type="submit" disabled={isBusy}>
        Dodaj do bazy wiedzy
      </button>
    </form>
  );
}
