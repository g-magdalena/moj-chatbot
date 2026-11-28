import { cookies } from "next/headers";
import { handleChat } from "@/lib/agent-chat";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

// STARY endpoint czatu — do usunięcia, gdy /api/agent działa na Vercel.
// Korzysta z tej samej logiki co /api/agent (mode "chat").
export async function POST(req: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return new Response("Sesja wygasła lub nie jesteś zalogowany. Odśwież stronę i wpisz hasło.", {
      status: 401,
    });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) {
    return new Response(
      "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem uruchom serwer ponownie.",
      { status: 500 },
    );
  }

  return handleChat(await req.json().catch(() => null), { apiKey, modelId });
}
