"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import Analysis from "./Analysis";
import { TOOL_LABELS, usedToolNames } from "@/lib/tool-labels";

type SourcePart = { type: "source-url"; sourceId: string; url: string; title?: string };

const fetchedAtFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

// Linki w odpowiedziach otwierają się w nowej karcie.
// `node` to wewnętrzne pole react-markdown, nie trafia do HTML.
function ExternalLink({ node: _node, ...props }: React.ComponentProps<"a"> & { node?: unknown }) {
  return <a {...props} target="_blank" rel="noopener noreferrer" />;
}

// Lista „Źródła” pod odpowiedzią: tytuł, klikalny link i czas pobrania.
function Sources({ sources, fetchedAt }: { sources: SourcePart[]; fetchedAt?: number }) {
  // To samo źródło może przyjść kilka razy (np. w kolejnych krokach modelu).
  const unique = sources.filter((s, i) => sources.findIndex((o) => o.url === s.url) === i);
  return (
    <div className="sources">
      <strong>Źródła</strong>
      <ul>
        {unique.map((source) => (
          <li key={source.sourceId}>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title || source.url}
            </a>
          </li>
        ))}
      </ul>
      {fetchedAt && <p className="fetched">pobrano: {fetchedAtFormat.format(fetchedAt)}</p>}
    </div>
  );
}

export default function Chat() {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"chat" | "analysis">("chat");
  const router = useRouter();

  const isBusy = status === "submitted" || status === "streaming";
  const isEmpty = input.trim() === "";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isEmpty || isBusy) return;
    sendMessage({ text: input.trim() });
    setInput("");
  }

  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main className="chat">
      <header className="top">
        <h1>Mój chatbot</h1>
        <button type="button" className="secondary" onClick={handleLogout}>
          Wyjdź
        </button>
      </header>

      <nav className="tabs" aria-label="Tryb">
        <button
          type="button"
          className={mode === "chat" ? "tab active" : "tab"}
          aria-pressed={mode === "chat"}
          onClick={() => setMode("chat")}
        >
          Czat
        </button>
        <button
          type="button"
          className={mode === "analysis" ? "tab active" : "tab"}
          aria-pressed={mode === "analysis"}
          onClick={() => setMode("analysis")}
        >
          Analiza wiadomości
        </button>
      </nav>

      {/* Oba tryby zostają w pamięci, więc przełączanie nie kasuje rozmowy ani wyniku. */}
      <div className="mode" hidden={mode !== "analysis"}>
        <Analysis />
      </div>

      <div className="mode" hidden={mode !== "chat"}>
        <section className="messages" aria-label="Rozmowa">
          {messages.map((message) => {
            const sources = message.parts.filter((part): part is SourcePart => part.type === "source-url");
            const fetchedAt = (message.metadata as { fetchedAt?: number } | undefined)?.fetchedAt;
            const tools = message.role === "assistant" ? usedToolNames(message.parts) : [];
            return (
              <div key={message.id} className={`message ${message.role}`}>
                <strong>{message.role === "user" ? "Ty" : "Chatbot"}</strong>
                {tools.length > 0 && (
                  <div className="tool-labels" aria-label="Użyte narzędzia">
                    {tools.map((name) => (
                      <span key={name} className="tool-label">
                        {TOOL_LABELS[name] ?? `🛠 ${name}`}
                      </span>
                    ))}
                  </div>
                )}
                {message.parts.map((part, i) => {
                  if (part.type !== "text") return null;
                  // Odpowiedzi modelu w Markdown (pogrubienia, listy). Surowy HTML nie jest
                  // wyświetlany, więc model nie wstrzyknie na stronę własnego kodu.
                  return message.role === "assistant" ? (
                    <div key={`${message.id}-${i}`} className="markdown">
                      <ReactMarkdown components={{ a: ExternalLink }}>{part.text}</ReactMarkdown>
                    </div>
                  ) : (
                    <p key={`${message.id}-${i}`}>{part.text}</p>
                  );
                })}
                {sources.length > 0 && <Sources sources={sources} fetchedAt={fetchedAt} />}
              </div>
            );
          })}

          {status === "submitted" && <p className="status">Chatbot myśli…</p>}

          {error && (
            <p className="error" role="alert">
              {error.message || "Coś poszło nie tak. Spróbuj ponownie."}
            </p>
          )}
        </section>

        <form className="composer" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Napisz wiadomość..."
            aria-label="Wiadomość"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" disabled={isEmpty || isBusy}>
            {isBusy ? "Czekaj…" : "Wyślij"}
          </button>
        </form>
      </div>
    </main>
  );
}
