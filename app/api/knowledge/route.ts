import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { checkDocument } from "@/lib/chunks";
import { createEmbedder } from "@/lib/embeddings";
import { deleteDocuments, importDocument } from "@/lib/knowledge";
import type { ImportEvent } from "@/lib/knowledge-types";
import { getDb } from "@/lib/supabase";

// Baza wiedzy: POST importuje dokument i na bieżąco zgłasza etapy, DELETE ?id=N usuwa dokument.
// Każda metoda najpierw sprawdza sesję, zanim dotknie bazy albo modelu.
async function sessionError(): Promise<Response | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (isValidSession(token)) return null;
  return Response.json({ message: "Sesja wygasła. Odśwież stronę i wpisz hasło." }, { status: 401 });
}

export async function POST(req: Request) {
  const denied = await sessionError();
  if (denied) return denied;

  const body: unknown = await req.json().catch(() => null);
  const checked = checkDocument(body);
  if ("message" in checked) return Response.json(checked, { status: 400 });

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
        await importDocument(getDb(), createEmbedder({ apiKey, modelId }), { ...checked.document, replace }, report);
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
  const denied = await sessionError();
  if (denied) return denied;

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return Response.json({ message: "Nieprawidłowy numer dokumentu." }, { status: 400 });
  }
  try {
    await deleteDocuments(getDb(), [id]);
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Nie udało się usunąć dokumentu. Spróbuj ponownie za chwilę." }, { status: 502 });
  }
}
