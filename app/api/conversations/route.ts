import { getUserSession } from "@/lib/auth";
import { readConversationId } from "@/lib/conversation-text";
import { latestConversationId, loadConversation } from "@/lib/conversations";

// GET /api/conversations?id=5 — wybrana rozmowa; bez `id` — ostatnia (null, gdy nie ma żadnej).
export async function GET(req: Request) {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const session = await getUserSession();
  if (!session) {
    return Response.json({ message: "Sesja wygasła. Odśwież stronę i zaloguj się." }, { status: 401 });
  }

  const raw = new URL(req.url).searchParams.get("id");
  const wanted = readConversationId(raw);
  if (raw !== null && wanted === null) {
    return Response.json({ message: "Niepoprawny numer rozmowy." }, { status: 400 });
  }
  try {
    const { db } = session;
    const id = wanted ?? (await latestConversationId(db));
    const conversation = id === null ? null : await loadConversation(db, id);
    // Cudza rozmowa wygląda tak samo jak nieistniejąca: baza jej nie pokazuje.
    if (wanted !== null && !conversation) {
      return Response.json({ message: "Nie znaleziono rozmowy." }, { status: 404 });
    }
    return Response.json({ conversation }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return Response.json({ message: "Nie udało się wczytać rozmowy z bazy." }, { status: 502 });
  }
}
