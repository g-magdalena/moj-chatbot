import { handleChat } from "@/lib/agent-chat";
import { getUserSession } from "@/lib/auth";
import { limitCall, reportEvent } from "@/lib/usage";

// STARY endpoint czatu — do usunięcia, gdy /api/agent działa na Vercel.
// Korzysta z tej samej logiki co /api/agent (mode "chat").
export async function POST(req: Request) {
  const session = await getUserSession();
  if (!session) {
    return new Response("Sesja wygasła albo nie ma zalogowanej osoby. Odśwież stronę i zaloguj się.", {
      status: 401,
    });
  }

  const call = await limitCall(session.user, "czat", process.env.OPENROUTER_MODEL);
  if (!call.ok) return Response.json({ ok: false, code: "limit", message: call.message }, { status: call.status });

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) {
    return new Response(
      "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem uruchom serwer ponownie.",
      { status: 500 },
    );
  }

  return handleChat(
    await req.json().catch(() => null),
    { apiKey, modelId },
    { onUsage: call.onUsage, onEvent: (kind, reason) => reportEvent(session.user, kind, reason) },
  );
}
