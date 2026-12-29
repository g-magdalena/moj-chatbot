import { handleAnalyze } from "@/lib/agent-analyze";
import { getUserSession } from "@/lib/auth";
import { limitCall, reportEvent } from "@/lib/usage";

// STARY endpoint analizy — do usunięcia, gdy /api/agent działa na Vercel.
// Korzysta z tej samej logiki co /api/agent (mode "analyze").
export async function POST(req: Request) {
  const session = await getUserSession();
  if (!session) {
    return Response.json(
      { ok: false, code: "session", message: "Sesja wygasła albo nie ma zalogowanej osoby. Odśwież stronę i zaloguj się." },
      { status: 401 },
    );
  }

  const call = await limitCall(session.user, "analiza", process.env.OPENROUTER_MODEL);
  if (!call.ok) return Response.json({ ok: false, code: "limit", message: call.message }, { status: call.status });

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

  return handleAnalyze(
    await req.json().catch(() => null),
    { apiKey, modelId },
    { onUsage: call.onUsage, onEvent: (kind, reason) => reportEvent(session.user, kind, reason) },
  );
}
