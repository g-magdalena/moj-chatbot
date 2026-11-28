import { cookies } from "next/headers";
import { handleAnalyze } from "@/lib/agent-analyze";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

// STARY endpoint analizy — do usunięcia, gdy /api/agent działa na Vercel.
// Korzysta z tej samej logiki co /api/agent (mode "analyze").
export async function POST(req: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return Response.json(
      { ok: false, code: "session", message: "Sesja wygasła lub nie jesteś zalogowany. Odśwież stronę i wpisz hasło." },
      { status: 401 },
    );
  }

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

  return handleAnalyze(await req.json().catch(() => null), { apiKey, modelId });
}
