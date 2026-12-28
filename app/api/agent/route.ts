import { after } from "next/server";
import { handleAnalyze } from "@/lib/agent-analyze";
import { type ChatStore, handleChat } from "@/lib/agent-chat";
import { readAgentMode } from "@/lib/agent-request";
import { getUserSession } from "@/lib/auth";
import { readConversationId } from "@/lib/conversation-text";
import { hasConversation, saveExchange } from "@/lib/conversations";
import { createEmbedder } from "@/lib/embeddings";
import { searchKnowledge } from "@/lib/knowledge-search";
import { notesFor } from "@/lib/notes";
import type { ProfileChange } from "@/lib/profile";
import { changeProfile, loadProfile } from "@/lib/profile-store";

// Jeden endpoint agenta (lekcja 3, warsztat 3):
// - mode "chat": rozmowa ze streamingiem i narzędziami,
// - mode "analyze": analiza wiadomości klienta w JSON ze sprawdzeniem schematu.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const session = await getUserSession();
  if (!session) {
    return Response.json(
      { ok: false, code: "session", message: "Sesja wygasła albo nie ma zalogowanej osoby. Odśwież stronę i zaloguj się." },
      { status: 401 },
    );
  }

  // Klucz jest czytany tylko tutaj, na serwerze. Nigdy nie trafia do przeglądarki.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) {
    return Response.json(
      {
        ok: false,
        code: "config",
        message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL, a potem uruchom serwer ponownie.",
      },
      { status: 503 },
    );
  }

  // Zły format zapytania traktujemy jak brak trybu.
  const body: unknown = await req.json().catch(() => null);
  const mode = readAgentMode(body);

  if (mode === "chat") {
    const { db, user } = session;
    // Dopisać można tylko do własnej rozmowy. Sprawdzamy, zanim wywołamy model.
    const conversationId = readConversationId((body as { conversationId?: unknown }).conversationId);
    const isMissing =
      conversationId !== null &&
      (await hasConversation(db, conversationId).then(
        (found) => !found,
        (error) => {
          console.error(error);
          return false; // baza nie działa: agent odpowie, a strona powie, że nie zapisano
        },
      ));
    if (isMissing) {
      return Response.json(
        { ok: false, code: "not_found", message: "Nie znaleziono rozmowy. Kliknij „Nowa rozmowa”." },
        { status: 404 },
      );
    }

    // Zapis rozmów w Supabase. Awaria bazy nie blokuje odpowiedzi agenta.
    const store: ChatStore = {
      save: async (exchange) => saveExchange(db, exchange),
      keepAlive: (work) => after(() => work),
    };
    // Świeży profil przed każdą odpowiedzią. Gdy baza nie działa, agent odpowiada bez pamięci.
    const profile = await loadProfile(db).catch((error) => {
      console.error(error);
      return null;
    });
    const memory = { profile, save: async (change: ProfileChange) => changeProfile(db, change) };
    const search = async (question: string) => {
      const embeddingModelId = process.env.OPENROUTER_EMBEDDING_MODEL;
      if (!embeddingModelId) throw new Error("Brak konfiguracji: uzupełnij OPENROUTER_EMBEDDING_MODEL.");
      return searchKnowledge(db, createEmbedder({ apiKey, modelId: embeddingModelId }), question);
    };
    return handleChat(body, { apiKey, modelId }, undefined, store, memory, search, notesFor(user.id));
  }
  if (mode === "analyze") return handleAnalyze(body, { apiKey, modelId });

  return Response.json(
    { ok: false, code: "input", message: "Nieznany tryb. Dozwolone wartości pola mode: chat, analyze." },
    { status: 400 },
  );
}
