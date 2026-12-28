import { handleAnalyze } from "@/lib/agent-analyze";
import { getCurrentUser } from "@/lib/auth";

// STARY endpoint analizy — do usunięcia, gdy /api/agent działa na Vercel.
// Korzysta z tej samej logiki co /api/agent (mode "analyze").
export async function POST(req: Request) {
  if (!(await getCurrentUser())) {
    return Response.json(
      { ok: false, code: "session", message: "Sesja wygasła albo nie ma zalogowanej osoby. Odśwież stronę i zaloguj się." },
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
