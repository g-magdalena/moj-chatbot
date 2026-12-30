import { getUserSession } from "@/lib/auth";
import { knowledgeSearch } from "@/lib/knowledge-search";
import { createFactChecker } from "@/lib/mission-facts";
import { createResearcher } from "@/lib/mission-research";
import { readMissionRequest, runMission } from "@/lib/missions";
import { loadProfile } from "@/lib/profile-store";
import { createStructuredGenerator } from "@/lib/structured";
import { limitCall } from "@/lib/usage";

// Misje: nazwa misji i pola formularza → wynik na ekran. Niczego nie wysyła i nie zapisuje.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const session = await getUserSession();
  if (!session) {
    return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  }

  const call = await limitCall(session.user, "misje", process.env.OPENROUTER_MODEL);
  if (!call.ok) return Response.json({ message: call.message }, { status: call.status });

  const request = readMissionRequest(await req.json().catch(() => null));
  if ("message" in request) return Response.json(request, { status: 400 });

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;
  if (!apiKey || !modelId) {
    return Response.json(
      { message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL, a potem uruchom serwer ponownie." },
      { status: 503 },
    );
  }

  const config = { apiKey, modelId };
  const outcome = await runMission(request, {
    research: createResearcher(config, call.onUsage),
    generate: createStructuredGenerator(config, call.onUsage),
    search: knowledgeSearch(session.db, apiKey, call.onUsage), // dokumenty tej osoby i wspólny cennik
    profile: () => loadProfile(session.db), // tylko profil zalogowanej osoby
    check: createFactChecker(config, call.onUsage),
  });
  return outcome.ok
    ? Response.json({ wynik: outcome.wynik }, { headers: { "Cache-Control": "no-store" } })
    : Response.json({ message: outcome.message }, { status: 502 });
}
