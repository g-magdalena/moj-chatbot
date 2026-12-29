"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { type PreparedImage, prepareImage } from "@/lib/image-client";
import { type GeneratedImageOutput, withoutGeneratedImageData } from "@/lib/image-tool";
import { MAX_TASK_MS, MAX_TOOL_CALLS, type RunMetadata } from "@/lib/agent-limits";
import { MAX_AGENT_STEPS } from "@/lib/agent-request";
import { agentSteps, partialFindings } from "@/lib/agent-steps";
import {
  IMAGE_PROMPT_SUGGESTIONS,
  MAX_IMAGE_PROMPT,
  downloadFilename,
  validateImageFile,
} from "@/lib/images";
import { type Fragment as KnowledgeFragment, citedFragments } from "@/lib/knowledge-sources";
import type { CurrentUser } from "@/lib/auth";
import { EXAMPLE_QUESTION, PRODUCT_NAME } from "@/lib/product";
import type { Profile } from "@/lib/profile";
import Analysis from "./Analysis";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";
import { TOOL_LABELS } from "@/lib/tool-labels";

type SourcePart = { type: "source-url"; sourceId: string; url: string; title?: string };

const fetchedAtFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

type ImageToolPart = {
  type: "tool-wygenerujObraz";
  toolCallId: string;
  state: string;
  output?: GeneratedImageOutput;
};

// Wynik narzędzia „wygenerujObraz” w rozmowie: obraz, przycisk „Pobierz” i model.
function ToolImage({ part, stopped }: { part: ImageToolPart; stopped: boolean }) {
  if (part.state === "input-streaming" || part.state === "input-available") {
    if (stopped) return <p className="status">Obraz nie zdążył się wygenerować.</p>;
    return <p className="status">Generuję obraz…</p>;
  }
  const output = part.output;
  if (!output) return null;
  if (!output.ok) {
    return (
      <p className="error" role="alert">
        {output.blad}
      </p>
    );
  }
  if (!output.image) return null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="generated" src={output.image} alt={output.opis} />
      <div className="image-footer">
        <a className="download" href={output.image} download={downloadFilename(output.image)}>
          Pobierz
        </a>
        {output.modelId && <span className="model-id">model: {output.modelId}</span>}
      </div>
    </>
  );
}

// Wszystko idzie do jednego endpointu agenta. Przed wysłaniem historii usuwamy z niej
// pliki wygenerowanych obrazów — model ich nie potrzebuje, a zapytanie byłoby za duże.
const agentTransport = new DefaultChatTransport({
  api: "/api/agent",
  prepareSendMessagesRequest: ({ id, messages, body }) => ({
    body: { ...body, id, mode: "chat", messages: withoutGeneratedImageData(messages) },
  }),
});

// Linki w odpowiedziach otwierają się w nowej karcie.
// `node` to wewnętrzne pole react-markdown, nie trafia do HTML.
function ExternalLink({ node: _node, ...props }: React.ComponentProps<"a"> & { node?: unknown }) {
  return <a {...props} target="_blank" rel="noopener noreferrer" />;
}

// Obrazek w tekście odpowiedzi ma dowolny adres, a przeglądarka pobiera go bez kliknięcia. Ukryte polecenie
// mogłoby tak wynieść dane z rozmowy, więc go nie ładujemy. Obrazy z narzędzia agenta pokazuje ToolImage.
function BlockedImage({ alt }: { alt?: string }) {
  return <span className="blocked-image">[ukryto obrazek z internetu{alt ? `: ${alt}` : ""}]</span>;
}

const MARKDOWN_COMPONENTS = { a: ExternalLink, img: BlockedImage };

// Źródła z bazy wiedzy: tytuł, podobieństwo i dokładny tekst fragmentu.
function KnowledgeSources({ fragments }: { fragments: KnowledgeFragment[] }) {
  return (
    <div className="knowledge-sources">
      <strong>Źródła z bazy wiedzy</strong>
      {fragments.map((fragment) => (
        <details key={fragment.tytul + fragment.tresc}>
          <summary>
            <b>{fragment.tytul}</b>
            <span>podobieństwo {Math.round(fragment.podobienstwo * 100)}%</span>
            <span className="toggle" />
          </summary>
          <p>{fragment.tresc}</p>
        </details>
      ))}
    </div>
  );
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

// Adres pamięta otwartą rozmowę (/?rozmowa=5), więc F5 wraca do tej samej.
function setUrl(conversation: number | "nowa") {
  window.history.replaceState(null, "", `/?rozmowa=${conversation}`);
}

// Endpoint odpowiada błędem w JSON, np. gdy sesja wygasła. Pokazujemy samo zdanie.
function errorText(error: Error): string {
  try {
    const { message } = JSON.parse(error.message) as { message?: unknown };
    if (typeof message === "string" && message) return message;
  } catch {
    // Zwykły tekst, nie JSON.
  }
  return error.message || "Coś poszło nie tak. Spróbuj ponownie.";
}

type LoadedConversation = { id: number; messages: { id: number; role: "user" | "assistant"; content: string }[] };

export default function Chat({ user }: { user: CurrentUser }) {
  // Numer rozmowy w bazie. null = nowa rozmowa, powstanie po pierwszej odpowiedzi.
  const conversationId = useRef<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState("");
  // Powitanie nowej rozmowy. Pokazuje je strona: nie wywołuje modelu i nie trafia do historii.
  const [greeting, setGreeting] = useState("");

  async function loadGreeting() {
    try {
      const res = await fetch("/api/profile");
      if (!res.ok) throw new Error();
      const { profile } = (await res.json()) as { profile: Profile };
      setGreeting(
        profile.name
          ? `Cześć, ${profile.name}! W czym mogę dziś pomóc?`
          : "Cześć! Jestem asystentem Studio Nova. Jak mam się do Ciebie zwracać?",
      );
    } catch {
      setGreeting("Cześć! W czym mogę dziś pomóc?");
    }
  }

  useEffect(() => {
    loadGreeting();
  }, []);

  const { messages, sendMessage, setMessages, clearError, status, error } = useChat({
    transport: agentTransport,
    // Serwer po zapisie odsyła numer rozmowy.
    onData: (part) => {
      if (part.type !== "data-rozmowa") return;
      const result = part.data as { conversationId: number | null; saved: boolean };
      if (result.saved && result.conversationId !== null) {
        conversationId.current = result.conversationId;
        setUrl(result.conversationId);
      } else {
        setNotice("Ta wymiana nie została zapisana w historii. Po odświeżeniu strony zniknie.");
      }
    },
  });

  // Po wejściu na stronę wczytujemy rozmowę z adresu albo ostatnią zapisaną.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("rozmowa");
    if (wanted === "nowa") {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    (async () => {
      try {
        const query = wanted ? `?id=${encodeURIComponent(wanted)}` : "";
        const res = await fetch(`/api/conversations${query}`, { signal: controller.signal });
        const data = (await res.json()) as { conversation?: LoadedConversation | null; message?: string };
        if (!res.ok) throw new Error(data.message);
        if (data.conversation) {
          conversationId.current = data.conversation.id;
          setUrl(data.conversation.id);
          setMessages(
            data.conversation.messages.map(
              ({ id, role, content }): UIMessage => ({ id: `db-${id}`, role, parts: [{ type: "text", text: content }] }),
            ),
          );
        }
      } catch (problem) {
        if (controller.signal.aborted) return;
        setNotice(`${(problem as Error).message || "Nie udało się wczytać rozmowy."} Możesz zacząć nową.`);
      }
      if (!controller.signal.aborted) setIsLoading(false);
    })();
    return () => controller.abort();
  }, [setMessages]);

  // Stara rozmowa zostaje w bazie. Nowa powstanie dopiero po pierwszej odpowiedzi.
  function handleNewConversation() {
    if (isBusy) return;
    conversationId.current = null;
    setMessages([]);
    clearError();
    setNotice("");
    setInput("");
    setPhoto(null);
    setPhotoError("");
    setMode("chat");
    setUrl("nowa");
    loadGreeting(); // imię mogło się zmienić w trakcie poprzedniej rozmowy
  }

  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"chat" | "analysis">("chat");

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [photoError, setPhotoError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  // Ref działa od razu, jeszcze przed odświeżeniem przycisków, więc szybkie
  // podwójne kliknięcie nie wyśle dwóch zleceń.
  const sendingRef = useRef(false);

  const isBusy = isLoading || status === "submitted" || status === "streaming";
  const isEmpty = input.trim() === "";

  useEffect(() => {
    if (status === "ready" || status === "error") sendingRef.current = false;
  }, [status]);

  // Czy ostatnia odpowiedź właśnie generuje obraz (dla napisu na przycisku).
  const lastMessage = messages[messages.length - 1];
  const isGeneratingImage =
    isBusy &&
    lastMessage?.role === "assistant" &&
    lastMessage.parts.some(
      (part) => part.type === "tool-wygenerujObraz" && (part.state === "input-streaming" || part.state === "input-available"),
    );

  // „Agent pisze…”: od wysłania wiadomości, aż pojawi się tekst odpowiedzi
  // (także wtedy, gdy agent na razie tylko używa narzędzi).
  const lastHasText =
    lastMessage?.role === "assistant" && lastMessage.parts.some((part) => part.type === "text" && part.text.trim() !== "");
  const isWaitingForText = status === "submitted" || (status === "streaming" && !lastHasText);

  function send(message: Parameters<typeof sendMessage>[0]) {
    if (isBusy || sendingRef.current) return;
    sendingRef.current = true;
    setNotice("");
    sendMessage(message, { body: { conversationId: conversationId.current } });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if ((isEmpty && !photo) || isBusy) return;
    const text = input.trim() || "Co widzisz na tym zdjęciu?";
    send(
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

  // Przycisk „Wygeneruj obraz” to skrót: wysyła do agenta prośbę o obraz,
  // a agent sam używa narzędzia wygenerujObraz.
  function handleGenerate() {
    // Gdy ktoś sam wpisał „Wygeneruj obraz: …”, nie doklejamy tego drugi raz.
    const prompt = input.trim().replace(/^wygeneruj obraz\s*:?\s*/i, "");
    if (!prompt || isBusy) return;
    send({ text: `Wygeneruj obraz: ${prompt}` });
    setInput("");
    setPhotoError("");
  }

  return (
    <main className="chat">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>{PRODUCT_NAME}</h1>
            <p className="tagline">Szkice odpowiedzi, pogoda, święta, wyszukiwanie i obrazy</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <button type="button" className="secondary" disabled={isBusy} onClick={handleNewConversation}>
            Nowa rozmowa
          </button>
          <Link className="secondary" href="/history">
            Historia
          </Link>
          {user.isAdmin && (
            <>
              <Link className="secondary" href="/upload">
                Baza wiedzy
              </Link>
              <Link className="secondary" href="/admin/security">
                Bezpieczeństwo
              </Link>
            </>
          )}
          <Link className="secondary" href="/email-triage">
            Triage
          </Link>
          <Link className="secondary" href="/misje">
            Misje
          </Link>
          <Link className="secondary" href="/briefings">
            Briefingi
          </Link>
          <Link className="secondary" href="/profile">
            Profil
          </Link>
          <Link className="secondary" href="/dashboard">
            Podróże
          </Link>
          <UserMenu user={user} />
        </div>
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
          {messages.map((message, index) => {
            const sources = message.parts.filter((part): part is SourcePart => part.type === "source-url");
            const fragments = message.role === "assistant" ? citedFragments(message.parts) : [];
            const metadata = message.metadata as RunMetadata | undefined;
            const steps = message.role === "assistant" ? agentSteps(message.parts) : [];
            const findings = metadata?.stopReason === "steps" || metadata?.stopReason === "time" ? partialFindings(message.parts) : [];
            // Pod odpowiedzią o zdjęciu pokazujemy model, który faktycznie odpowiedział.
            const previous = messages[index - 1];
            const answersPhoto =
              message.role === "assistant" && previous?.parts.some((part) => part.type === "file");
            return (
              <Fragment key={message.id}>
                <div className={`message ${message.role}`}>
                  <strong>{message.role === "user" ? "Ty" : "Chatbot"}</strong>
                  {steps.length > 0 && (
                    <ol className="tool-labels" aria-label="Kroki agenta">
                      {steps.map((step) => (
                        <li key={step.number} className="tool-label">
                          {step.number}.{" "}
                          {step.tools
                            .map(({ name, count }) => (TOOL_LABELS[name] ?? `🛠 ${name}`) + (count > 1 ? ` ×${count}` : ""))
                            .join(" + ")}
                        </li>
                      ))}
                    </ol>
                  )}
                  {message.parts.map((part, i) => {
                    if (part.type === "file" && part.mediaType.startsWith("image/")) {
                      return (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={`${message.id}-${i}`} className="thumb" src={part.url} alt="Wysłane zdjęcie" />
                      );
                    }
                    if (part.type === "tool-wygenerujObraz") {
                      return <ToolImage key={`${message.id}-${i}`} part={part as unknown as ImageToolPart} stopped={!!metadata?.stopReason} />;
                    }
                    if (part.type !== "text") return null;
                    // Odpowiedzi modelu w Markdown (pogrubienia, listy). Surowy HTML nie jest
                    // wyświetlany, więc model nie wstrzyknie na stronę własnego kodu.
                    return message.role === "assistant" ? (
                      <div key={`${message.id}-${i}`} className="markdown">
                        <ReactMarkdown components={MARKDOWN_COMPONENTS}>{part.text}</ReactMarkdown>
                      </div>
                    ) : (
                      <p key={`${message.id}-${i}`}>{part.text}</p>
                    );
                  })}
                  {metadata?.stopReason === "tools" && (
                    <p className="step-limit" role="status">
                      Wykorzystałem limit {MAX_TOOL_CALLS} wywołań narzędzi. Odpowiedź może być niepełna.
                    </p>
                  )}
                  {(metadata?.stopReason === "steps" || metadata?.stopReason === "time") && (
                    <div className="step-limit" role="status">
                      <p>
                        <b>
                          {metadata.stopReason === "time"
                            ? `Zatrzymałem się po ${MAX_TASK_MS / 1000} sekundach.`
                            : `Zatrzymałem się po ${metadata.stepCount ?? MAX_AGENT_STEPS} krokach.`}
                        </b>{" "}
                        {findings.length > 0
                          ? "Oto, co udało się ustalić:"
                          : "Nie udało się nic ustalić. Spróbuj podzielić zadanie na mniejsze części."}
                      </p>
                      {findings.length > 0 && (
                        <ul>
                          {findings.map((finding) => (
                            <li key={finding}>{finding}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {fragments.length > 0 && <KnowledgeSources fragments={fragments} />}
                  {sources.length > 0 && <Sources sources={sources} fetchedAt={metadata?.fetchedAt} />}
                  {answersPhoto && metadata?.modelId && <p className="model-id">model: {metadata.modelId}</p>}
                  {metadata?.durationMs !== undefined && (
                    <p className="model-id">
                      kroki: {metadata.stepCount} · wywołania narzędzi: {metadata.toolCallCount} · czas:{" "}
                      {(metadata.durationMs / 1000).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} s
                    </p>
                  )}
                </div>
              </Fragment>
            );
          })}

          {!isLoading && messages.length === 0 && greeting && (
            <div className="message assistant">
              <strong>Chatbot</strong>
              <p>{greeting}</p>
            </div>
          )}

          {!isLoading && messages.length === 0 && (
            <button type="button" className="example" disabled={isBusy} onClick={() => send({ text: EXAMPLE_QUESTION })}>
              <b>Wypróbuj przykład</b>
              {EXAMPLE_QUESTION}
            </button>
          )}

          {isLoading && (
            <p className="status" role="status">
              Wczytuję rozmowę…
            </p>
          )}

          {isWaitingForText && (
            <p className="typing" role="status">
              <span className="typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Agent pisze…
            </p>
          )}

          {error && (
            <p className="error" role="alert">
              {errorText(error)}
            </p>
          )}

          {notice && !error && (
            <p className="step-limit" role="status">
              {notice}
            </p>
          )}
        </section>

        {/* Pole wiadomości i przyciski przyklejone do dołu ekranu. */}
        <div className="dock">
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
            {isGeneratingImage ? "Generuję obraz…" : "Wygeneruj obraz"}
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
      </div>
    </main>
  );
}
