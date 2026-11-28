import { cookies } from "next/headers";
import { handleAnalyze } from "@/lib/agent-analyze";
import { handleChat } from "@/lib/agent-chat";
import { readAgentMode } from "@/lib/agent-request";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

// Jeden endpoint agenta (lekcja 3, warsztat 3):
// - mode "chat": rozmowa ze streamingiem i narzędziami,
// - mode "analyze": analiza wiadomości klienta w JSON ze sprawdzeniem schematu.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return Response.json(
      { ok: false, code: "session", message: "Sesja wygasła lub nie jesteś zalogowany. Odśwież stronę i wpisz hasło." },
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

  if (mode === "chat") return handleChat(body, { apiKey, modelId });
  if (mode === "analyze") return handleAnalyze(body, { apiKey, modelId });

  return Response.json(
    { ok: false, code: "input", message: "Nieznany tryb. Dozwolone wartości pola mode: chat, analyze." },
    { status: 400 },
  );
}
