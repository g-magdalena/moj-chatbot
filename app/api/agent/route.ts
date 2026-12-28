import { after } from "next/server";
import { handleAnalyze } from "@/lib/agent-analyze";
import { type ChatStore, handleChat } from "@/lib/agent-chat";
import { readAgentMode } from "@/lib/agent-request";
import { getCurrentUser } from "@/lib/auth";
import { saveExchange } from "@/lib/conversations";
import { createEmbedder } from "@/lib/embeddings";
import { searchKnowledge } from "@/lib/knowledge-search";
import type { ProfileChange } from "@/lib/profile";
import { changeProfile, loadProfile } from "@/lib/profile-store";
import { getDb } from "@/lib/supabase";

// Zapis rozmów w Supabase. Awaria bazy nie blokuje odpowiedzi agenta.
const store: ChatStore = {
  save: async (exchange) => saveExchange(getDb(), exchange),
  keepAlive: (work) => after(() => work),
};

// Jeden endpoint agenta (lekcja 3, warsztat 3):
// - mode "chat": rozmowa ze streamingiem i narzędziami,
// - mode "analyze": analiza wiadomości klienta w JSON ze sprawdzeniem schematu.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  if (!(await getCurrentUser())) {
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
    // Świeży profil przed każdą odpowiedzią. Gdy baza nie działa, agent odpowiada bez pamięci.
    const profile = await (async () => loadProfile(getDb()))().catch((error) => {
      console.error(error);
      return null;
    });
    const memory = { profile, save: async (change: ProfileChange) => changeProfile(getDb(), change) };
    const search = async (question: string) => {
      const embeddingModelId = process.env.OPENROUTER_EMBEDDING_MODEL;
      if (!embeddingModelId) throw new Error("Brak konfiguracji: uzupełnij OPENROUTER_EMBEDDING_MODEL.");
      return searchKnowledge(getDb(), createEmbedder({ apiKey, modelId: embeddingModelId }), question);
    };
    return handleChat(body, { apiKey, modelId }, undefined, store, memory, search);
  }
  if (mode === "analyze") return handleAnalyze(body, { apiKey, modelId });

  return Response.json(
    { ok: false, code: "input", message: "Nieznany tryb. Dozwolone wartości pola mode: chat, analyze." },
    { status: 400 },
  );
}
