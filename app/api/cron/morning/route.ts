import { automationDenied, hasAutomationSecret, missingEnv } from "@/lib/automation-auth";
import { createBriefing } from "@/lib/briefing";
import { briefingModelId, createBriefingWriter } from "@/lib/briefing-model";
import { saveBriefing } from "@/lib/briefings-store";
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

  try {
    const briefing = await createBriefing("ręcznie", {
      write: createBriefingWriter({ apiKey: process.env.OPENROUTER_API_KEY!, modelId: briefingModelId()! }),
      save: saveBriefing,
    });
    const summary = { id: briefing.id, wyzwalacz: briefing.trigger_type, status: briefing.status, godzina: `${fetchedAtLabel(new Date())} (czas polski)` };
    console.log("[briefing]", JSON.stringify(summary));
    return Response.json({ ...summary, tresc: briefing.content }, {
      status: briefing.status === "błąd" ? 502 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Briefing nie powstał, bo nie udało się go zapisać w bazie. Spróbuj ponownie." }, { status: 502 });
  }
}
