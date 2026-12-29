import { type CurrentUser, getUserSession } from "@/lib/auth";
import { checkDocument } from "@/lib/chunks";
import { createEmbedder } from "@/lib/embeddings";
import { checkDocumentCommands } from "@/lib/input-guard";
import { deleteDocuments, importDocument } from "@/lib/knowledge";
import type { ImportEvent } from "@/lib/knowledge-types";
import { limitCall, reportEvent } from "@/lib/usage";

// Baza wiedzy: POST importuje dokument i na bieżąco zgłasza etapy, DELETE ?id=N usuwa dokument.
// Każda metoda najpierw sprawdza sesję i rolę administratora, zanim dotknie bazy albo modelu.
function sessionError(): Response {
  return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
}

async function accessError(user: CurrentUser): Promise<Response> {
  await reportEvent(user, "brak dostępu", "zmiana bazy wiedzy bez uprawnień administratora");
  return Response.json({ message: "Brak dostępu. Dokumentami zarządza administrator." }, { status: 403 });
}

export async function POST(req: Request) {
  const session = await getUserSession();
  if (!session) return sessionError();
  if (!session.user.isAdmin) return accessError(session.user);

  const call = await limitCall(session.user, "dokumenty", process.env.OPENROUTER_EMBEDDING_MODEL);
  if (!call.ok) return Response.json({ message: call.message }, { status: call.status });

  const body: unknown = await req.json().catch(() => null);
  const checked = checkDocument(body);
  if ("message" in checked) return Response.json(checked, { status: 400 });
  const command = checkDocumentCommands(checked.document);
  if (command) {
    await reportEvent(session.user, "odrzucony dokument", "polecenie dla asystenta AI w treści");
    return Response.json({ message: command }, { status: 400 });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_EMBEDDING_MODEL;
  if (!apiKey || !modelId) {
    return Response.json(
      { message: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_EMBEDDING_MODEL." },
      { status: 503 },
    );
  }

  const replace = (body as { replace?: unknown }).replace === true;
  const encoder = new TextEncoder();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Zamknięta karta nie przerywa zapisu w połowie, tylko nie dostaje już postępu.
      const report = (event: ImportEvent) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const embed = createEmbedder({ apiKey, modelId }, call.onUsage);
        await importDocument(session.db, embed, { ...checked.document, replace }, report);
      } catch (error) {
        console.error(error);
        report({ type: "blad", stage: "dziele", message: "Baza wiedzy jest niedostępna. Spróbuj ponownie za chwilę." });
      }
      if (open) controller.close();
    },
    cancel() {
      open = false;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function DELETE(req: Request) {
  const session = await getUserSession();
  if (!session) return sessionError();
  if (!session.user.isAdmin) return accessError(session.user);

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return Response.json({ message: "Nieprawidłowy numer dokumentu." }, { status: 400 });
  }
  try {
    // Cudzego dokumentu baza nie usunie i nie powie, że istnieje.
    if ((await deleteDocuments(session.db, [id])) === 0) {
      return Response.json({ message: "Nie znaleziono dokumentu." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Nie udało się usunąć dokumentu. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}
