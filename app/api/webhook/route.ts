import { automationDenied, hasAutomationSecret, missingEnv } from "@/lib/automation-auth";
import { briefingModelId, createBriefingWriter } from "@/lib/briefing-model";
import { briefingExists, saveBriefing } from "@/lib/briefings-store";
import { fetchedAtLabel } from "@/lib/http";
import { createReaction, parseEvent } from "@/lib/webhook";

// Zdarzenie z innego systemu. Kolejność: sekret, kształt danych, powtórka, a dopiero potem model.
export async function POST(req: Request) {
  if (!hasAutomationSecret(req, process.env.WEBHOOK_SECRET)) return automationDenied();

  const parsed = parseEvent(await req.text().catch(() => ""));
  if (!parsed.ok) return Response.json({ message: parsed.message }, { status: 400 });
  const { event } = parsed;

  const missing = missingEnv(["OPENROUTER_API_KEY", "OPENROUTER_MODEL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
  if (missing.length > 0) {
    return Response.json({ message: `Brak konfiguracji: uzupełnij ${missing.join(", ")}.` }, { status: 503 });
  }

  // Do logów trafia tylko podsumowanie, bez treści zdarzenia.
  const respond = (status: string, code: number, more: { id?: number } = {}, text: { tresc?: string; message?: string } = {}) => {
    const summary = { ...more, wyzwalacz: "webhook", status, godzina: `${fetchedAtLabel(new Date())} (czas polski)` };
    console.log("[webhook]", JSON.stringify(summary));
    return Response.json({ ...summary, ...text }, { status: code });
  };
  // 200, bo zdarzenie jest już obsłużone i nadawca nie musi go wysyłać kolejny raz.
  const repeated = () => respond("powtórka", 200, {}, { message: `Zdarzenie ${event.event_id} już było. Nie powstał nowy wpis.` });

  try {
    if (await briefingExists(event.event_id)) return repeated();
    const reaction = await createReaction(event, {
      write: createBriefingWriter({ apiKey: process.env.OPENROUTER_API_KEY!, modelId: briefingModelId()! }),
      save: saveBriefing,
    });
    // Dwa takie same zdarzenia w tej samej chwili: drugi wpis zatrzymała baza.
    if (!reaction) return repeated();
    return respond(reaction.status, reaction.status === "błąd" ? 502 : 200, { id: reaction.id }, { tresc: reaction.content });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Zdarzenie nie zostało obsłużone, bo nie udało się połączyć z bazą. Wyślij je ponownie." }, { status: 502 });
  }
}
