import { automationDenied, hasAutomationSecret, missingEnv } from "@/lib/automation-auth";
import { createBriefing, cronEventId } from "@/lib/briefing";
import { briefingModelId, createBriefingWriter } from "@/lib/briefing-model";
import { briefingExists, saveBriefing } from "@/lib/briefings-store";
import { fetchedAtLabel } from "@/lib/http";

// Poranny briefing dla automatu. GET, bo tak Vercel Cron wywołuje adresy.
// Handler czyta nagłówki zapytania, więc wykonuje się za każdym razem, a nie z pamięci podręcznej.
export async function GET(req: Request) {
  // Najpierw sekret. Bez niego nie ruszają ani źródła, ani model, ani baza.
  if (!hasAutomationSecret(req, process.env.CRON_SECRET)) return automationDenied();

  const missing = missingEnv(["OPENROUTER_API_KEY", "OPENROUTER_MODEL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
  if (missing.length > 0) {
    return Response.json({ message: `Brak konfiguracji: uzupełnij ${missing.join(", ")}.` }, { status: 503 });
  }

  // Vercel dodaje ten nagłówek tylko przy uruchomieniu z harmonogramu.
  const trigger = req.headers.has("x-vercel-cron-schedule") ? "cron" : "ręcznie";
  // Krótkie podsumowanie trafia do odpowiedzi i do logów Vercel.
  const respond = (status: string, code: number, more: { id?: number; tresc?: string } = {}) => {
    const { tresc, ...rest } = more;
    const summary = { ...rest, wyzwalacz: trigger, status, godzina: `${fetchedAtLabel(new Date())} (czas polski)` };
    console.log("[briefing]", JSON.stringify(summary));
    return Response.json(tresc ? { ...summary, tresc } : summary, { status: code, headers: { "Cache-Control": "no-store" } });
  };

  try {
    // Vercel czasem wywołuje harmonogram dwa razy. Ręcznie można tworzyć dowolnie wiele briefingów.
    const eventId = trigger === "cron" ? cronEventId(new Date()) : undefined;
    if (eventId && (await briefingExists(eventId))) return respond("już istnieje", 200);

    const briefing = await createBriefing(
      trigger,
      {
        write: createBriefingWriter({ apiKey: process.env.OPENROUTER_API_KEY!, modelId: briefingModelId()! }),
        save: saveBriefing,
      },
      eventId,
    );
    // Dwa wywołania w tej samej chwili: drugi wpis zatrzymała baza.
    if (!briefing) return respond("już istnieje", 200);
    return respond(briefing.status, briefing.status === "błąd" ? 502 : 200, {
      id: briefing.id,
      tresc: trigger === "ręcznie" ? briefing.content : undefined,
    });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Briefing nie powstał, bo nie udało się połączyć z bazą. Spróbuj ponownie." }, { status: 502 });
  }
}
