import { runTriage } from "@/lib/agent-triage";
import { getUserSession } from "@/lib/auth";
import { knowledgeSearch } from "@/lib/knowledge-search";
import { createStructuredGenerator } from "@/lib/structured";
import { readTriageRequest } from "@/lib/triage";
import { limitCall } from "@/lib/usage";

// Triage maili: tekst z pola → karty z kategorią, priorytetem i szkicem. Niczego nie wysyła i nie zapisuje.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const session = await getUserSession();
  if (!session) {
    return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  }

  const call = await limitCall(session.user, "triage", process.env.OPENROUTER_MODEL);
  if (!call.ok) return Response.json({ message: call.message }, { status: call.status });

  const request = readTriageRequest(await req.json().catch(() => null));
  if ("message" in request) return Response.json(request, { status: 400 });

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) {
    return Response.json(
      { message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL, a potem uruchom serwer ponownie." },
      { status: 503 },
    );
  }

  const karty = await runTriage(request.mails, {
    generate: createStructuredGenerator({ apiKey, modelId }, call.onUsage),
    search: knowledgeSearch(session.db, apiKey, call.onUsage),
  });
  return Response.json({ karty }, { headers: { "Cache-Control": "no-store" } });
}
