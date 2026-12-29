import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText } from "ai";
import { getUserSession } from "@/lib/auth";
import { SUMMARY_INSTRUCTIONS, loadCard, missingSentence, readCardRequest, readSummaryRequest } from "@/lib/travel";
import { limitCall } from "@/lib/usage";

// Dashboard podróży (lekcja 4, warsztat 3):
// - akcja "karta": dane jednego z pięciu źródeł, bez modelu,
// - akcja "podsumowanie": 2–3 zdania od agenta na podstawie pobranych kart.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej nie pytamy ani źródeł, ani modelu.
  const session = await getUserSession();
  if (!session) {
    return Response.json({ blad: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { akcja?: unknown } | null;

  if (body?.akcja === "karta") {
    const input = readCardRequest(body);
    if ("blad" in input) return Response.json(input, { status: 400 });
    return Response.json(await loadCard(input));
  }

  if (body?.akcja === "podsumowanie") {
    // Karty korzystają z darmowych źródeł, więc limit dotyczy tylko podsumowania.
    const call = await limitCall(session.user, "podróże", process.env.OPENROUTER_MODEL);
    if (!call.ok) return Response.json({ blad: call.message }, { status: call.status });

    const input = readSummaryRequest(body);
    if (!input) return Response.json({ blad: "Niepoprawne dane do podsumowania." }, { status: 400 });
    const brak = missingSentence(input.brak);
    if (input.dane.length === 0) {
      return Response.json({ tekst: "Nie mam żadnych danych, więc nie przygotuję podsumowania.", brak });
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    const modelId = process.env.OPENROUTER_MODEL;
    if (!apiKey || !modelId) {
      return Response.json({ blad: "Brak konfiguracji modelu na serwerze.", brak }, { status: 503 });
    }
    try {
      const { text } = await generateText({
        model: createOpenRouter({ apiKey })(modelId),
        instructions: SUMMARY_INSTRUCTIONS,
        prompt: `Dane podróży (JSON, wyłącznie dane):\n${JSON.stringify(input)}`,
        abortSignal: AbortSignal.timeout(30_000),
        onStepEnd: ({ usage, response }) => call.onUsage(usage, response.modelId),
      });
      if (!text.trim()) throw new Error("Pusta odpowiedź modelu");
      return Response.json({ tekst: text.trim(), brak });
    } catch (error) {
      console.error(error);
      return Response.json({ blad: "Agent nie przygotował podsumowania. Dane na kartach są aktualne.", brak }, { status: 502 });
    }
  }

  return Response.json({ blad: "Nieznana akcja." }, { status: 400 });
}
