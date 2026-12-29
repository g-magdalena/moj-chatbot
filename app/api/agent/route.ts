import { after } from "next/server";
import { handleAnalyze } from "@/lib/agent-analyze";
import { type ChatStore, handleChat } from "@/lib/agent-chat";
import { readAgentMode } from "@/lib/agent-request";
import { getUserSession } from "@/lib/auth";
import { readConversationId } from "@/lib/conversation-text";
import { hasConversation, saveExchange } from "@/lib/conversations";
import { IMAGE_MODEL_ID } from "@/lib/images";
import { knowledgeSearch } from "@/lib/knowledge-search";
import { createNotesStore } from "@/lib/notes";
import type { ProfileChange } from "@/lib/profile";
import { changeProfile, loadProfile } from "@/lib/profile-store";
import type { ReportEvent } from "@/lib/security-events";
import { limitCall, reportEvent } from "@/lib/usage";

// Jeden endpoint agenta (lekcja 3, warsztat 3):
// - mode "chat": rozmowa z narzędziami,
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

  // Zły format zapytania traktujemy jak brak trybu.
  const body: unknown = await req.json().catch(() => null);
  const mode = readAgentMode(body);
  if (!mode) {
    return Response.json(
      { ok: false, code: "input", message: "Nieznany tryb. Dozwolone wartości pola mode: chat, analyze." },
      { status: 400 },
    );
  }

  // Oba limity: wywołania na godzinę i tokeny na dzień. Liczy się także wiadomość, którą potem odrzuci walidacja.
  const call = await limitCall(session.user, mode === "chat" ? "czat" : "analiza", process.env.OPENROUTER_MODEL);
  if (!call.ok) return Response.json({ ok: false, code: "limit", message: call.message }, { status: call.status });
  const { onUsage } = call;
  const onEvent: ReportEvent = (kind, reason) => reportEvent(session.user, kind, reason);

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
    return handleChat(
      body,
      { apiKey, modelId },
      {
        store,
        memory,
        search: knowledgeSearch(db, apiKey, onUsage),
        notes: createNotesStore(db),
        allowImage: () => limitCall(user, "obraz", IMAGE_MODEL_ID),
        onUsage,
        onEvent,
      },
    );
  }
  return handleAnalyze(body, { apiKey, modelId }, { onUsage, onEvent });
}
