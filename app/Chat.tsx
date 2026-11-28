"use client";

import { useChat } from "@ai-sdk/react";
import { useRouter } from "next/navigation";
import { Fragment, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { type PreparedImage, prepareImage } from "@/lib/image-client";
import {
  IMAGE_PROMPT_SUGGESTIONS,
  MAX_IMAGE_PROMPT,
  downloadFilename,
  validateImageFile,
} from "@/lib/images";
import Analysis from "./Analysis";
import { TOOL_LABELS, usedToolNames } from "@/lib/tool-labels";

type SourcePart = { type: "source-url"; sourceId: string; url: string; title?: string };

const fetchedAtFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

type GeneratedItem = {
  id: string;
  prompt: string;
  afterIndex: number; // za którą wiadomością rozmowy pokazać obraz
  status: "loading" | "done" | "error";
  image?: string;
  modelId?: string | null;
  error?: string;
};

// Zlecenie wygenerowania obrazu i wynik w rozmowie. Obraz nie trafia do historii czatu,
// więc nie jest wysyłany z powrotem do modelu przy kolejnych wiadomościach.
function GeneratedImage({ item }: { item: GeneratedItem }) {
  return (
    <>
      <div className="message user">
        <strong>Ty</strong>
        <p>🎨 Wygeneruj obraz: {item.prompt}</p>
      </div>
      <div className="message assistant">
        <strong>Chatbot</strong>
        {item.status === "loading" && <p className="status">Generuję obraz…</p>}
        {item.status === "error" && (
          <p className="error" role="alert">
            {item.error}
          </p>
        )}
        {item.status === "done" && item.image && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="generated" src={item.image} alt={item.prompt} />
            <div className="image-footer">
              <a className="download" href={item.image} download={downloadFilename(item.image)}>
                Pobierz
              </a>
              {item.modelId && <span className="model-id">model: {item.modelId}</span>}
            </div>
          </>
        )}
      </div>
    </>
  );
}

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

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [generated, setGenerated] = useState<GeneratedItem[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const generatingRef = useRef(false);

  const isGenerating = generated.some((item) => item.status === "loading");
  const isBusy = status === "submitted" || status === "streaming" || isGenerating;
  const isEmpty = input.trim() === "";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if ((isEmpty && !photo) || isBusy) return;
    const text = input.trim() || "Co widzisz na tym zdjęciu?";
    sendMessage(
      photo
        ? { text, files: [{ type: "file", mediaType: photo.mediaType, filename: photo.filename, url: photo.url }] }
        : { text },
    );
    setInput("");
    setPhoto(null);
    setPhotoError("");
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // pozwala wybrać ten sam plik ponownie
    setPhotoError("");
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    try {
      setPhoto(await prepareImage(file));
    } catch {
      setPhotoError("Nie udało się odczytać zdjęcia. Spróbuj innego pliku.");
    }
  }

  async function handleGenerate() {
    const prompt = input.trim();
    // Ref działa od razu, jeszcze przed odświeżeniem przycisku, więc szybkie
    // podwójne kliknięcie nie wyśle dwóch zleceń.
    if (!prompt || isBusy || generatingRef.current) return;
    generatingRef.current = true;
    const id = crypto.randomUUID();
    // Obraz pojawia się w rozmowie za ostatnią wiadomością w chwili zlecenia.
    setGenerated((items) => [...items, { id, prompt, afterIndex: messages.length, status: "loading" }]);
    setInput("");
    setPhotoError("");
    const update = (patch: Partial<GeneratedItem>) =>
      setGenerated((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    try {
      const res = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.image) {
        update({ status: "error", error: data.error || "Nie udało się wygenerować obrazu." });
        return;
      }
      update({ status: "done", image: data.image, modelId: data.modelId });
    } catch {
      update({ status: "error", error: "Brak połączenia z serwerem. Spróbuj ponownie." });
    } finally {
      generatingRef.current = false;
    }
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
          {generated.filter((item) => item.afterIndex === 0).map((item) => (
            <GeneratedImage key={item.id} item={item} />
          ))}
          {messages.map((message, index) => {
            const sources = message.parts.filter((part): part is SourcePart => part.type === "source-url");
            const metadata = message.metadata as { fetchedAt?: number; modelId?: string } | undefined;
            const tools = message.role === "assistant" ? usedToolNames(message.parts) : [];
            // Pod odpowiedzią o zdjęciu pokazujemy model, który faktycznie odpowiedział.
            const previous = messages[index - 1];
            const answersPhoto =
              message.role === "assistant" && previous?.parts.some((part) => part.type === "file");
            return (
              <Fragment key={message.id}>
                <div className={`message ${message.role}`}>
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
                    if (part.type === "file" && part.mediaType.startsWith("image/")) {
                      return (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={`${message.id}-${i}`} className="thumb" src={part.url} alt="Wysłane zdjęcie" />
                      );
                    }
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
                  {sources.length > 0 && <Sources sources={sources} fetchedAt={metadata?.fetchedAt} />}
                  {answersPhoto && metadata?.modelId && <p className="model-id">model: {metadata.modelId}</p>}
                </div>
                {generated
                  .filter((item) => item.afterIndex === index + 1)
                  .map((item) => (
                    <GeneratedImage key={item.id} item={item} />
                  ))}
              </Fragment>
            );
          })}

          {status === "submitted" && <p className="status">Chatbot myśli…</p>}

          {error && (
            <p className="error" role="alert">
              {error.message || "Coś poszło nie tak. Spróbuj ponownie."}
            </p>
          )}
        </section>

        {photo && (
          <div className="attachment">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="thumb" src={photo.url} alt="Zdjęcie do wysłania" />
            <button type="button" className="secondary" onClick={() => setPhoto(null)}>
              Usuń zdjęcie
            </button>
          </div>
        )}
        {/* Komunikat o złym pliku znika po wysłaniu wiadomości, zleceniu obrazu,
            wyborze podpowiedzi albo wybraniu nowego pliku. */}
        {photoError && (
          <p className="error" role="alert">
            {photoError}
          </p>
        )}

        <form className="composer" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder={photo ? "Zapytaj o zdjęcie..." : "Napisz wiadomość albo opis obrazu..."}
            aria-label="Wiadomość"
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" disabled={(isEmpty && !photo) || isBusy}>
            {isBusy ? "Czekaj…" : "Wyślij"}
          </button>
        </form>

        <div className="composer-actions">
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={handlePhotoChange}
          />
          <button type="button" className="secondary" disabled={isBusy} onClick={() => fileInput.current?.click()}>
            Dodaj zdjęcie
          </button>
          <button
            type="button"
            className="secondary"
            disabled={isEmpty || isBusy || !!photo || input.trim().length > MAX_IMAGE_PROMPT}
            title={`Wysyła wpisany opis (do ${MAX_IMAGE_PROMPT} znaków) do generatora obrazów`}
            onClick={handleGenerate}
          >
            {isGenerating ? "Generuję obraz…" : "Wygeneruj obraz"}
          </button>
        </div>

        <div className="suggestions" aria-label="Podpowiedzi opisów obrazu">
          <span className="suggestions-label">Podpowiedzi obrazów:</span>
          {IMAGE_PROMPT_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="suggestion"
              disabled={isBusy}
              onClick={() => {
                setPhoto(null); // obraz generujemy z samego opisu, bez załączonego zdjęcia
                setPhotoError("");
                setInput(suggestion);
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
