import type { SupabaseClient } from "@supabase/supabase-js";
import { type DocumentInput, splitIntoChunks } from "./chunks.ts";
import { type Embedder, EmbeddingSizeError } from "./embeddings.ts";
import type { ImportEvent, ImportStage } from "./knowledge-types.ts";

// Baza wiedzy w tabelach documents i chunks. Tylko serwer, zawsze po sprawdzeniu sesji.

// Fragment z embeddingiem to ok. 30 KB, więc zapisujemy partiami.
const INSERT_BATCH = 50;

export type DocumentSummary = { id: number; title: string; createdAt: string; chunkCount: number };

export async function listDocuments(db: SupabaseClient): Promise<DocumentSummary[]> {
  const { data, error } = await db
    .from("documents")
    .select("id, title, created_at, chunks(count)")
    .order("id", { ascending: false });
  if (error) throw new Error(`Nie odczytano listy dokumentów: ${error.message}`);
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    chunkCount: (row.chunks as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

// Fragmenty znikają razem z dokumentem (ON DELETE CASCADE). Zwraca liczbę usuniętych dokumentów.
export async function deleteDocuments(db: SupabaseClient, ids: number[]): Promise<number> {
  const { data, error } = await db.from("documents").delete().in("id", ids).select("id");
  if (error) throw new Error(`Nie usunięto dokumentu: ${error.message}`);
  return data.length;
}

async function idsWithTitle(db: SupabaseClient, title: string): Promise<number[]> {
  const { data, error } = await db.from("documents").select("id, title");
  if (error) throw new Error(`Nie sprawdzono tytułów: ${error.message}`);
  const wanted = title.toLocaleLowerCase("pl");
  return data.filter((row) => row.title.toLocaleLowerCase("pl") === wanted).map((row) => row.id);
}

async function saveDocument(db: SupabaseClient, title: string, chunks: string[], embeddings: number[][], oldIds: number[]) {
  const created = await db.from("documents").insert({ title }).select("id").single();
  if (created.error) throw new Error(`Nie zapisano dokumentu: ${created.error.message}`);
  const id = created.data.id as number;
  try {
    const rows = chunks.map((content, i) => ({
      document_id: id,
      chunk_index: i,
      content,
      embedding: JSON.stringify(embeddings[i]),
    }));
    for (let i = 0; i < rows.length; i += INSERT_BATCH) {
      const { error } = await db.from("chunks").insert(rows.slice(i, i + INSERT_BATCH));
      if (error) throw new Error(`Nie zapisano fragmentów: ${error.message}`);
    }
    // Stara wersja znika dopiero wtedy, gdy nowa jest w całości zapisana.
    if (oldIds.length > 0) await deleteDocuments(db, oldIds);
  } catch (error) {
    await deleteDocuments(db, [id]).catch((cleanup) => console.error(cleanup));
    throw error;
  }
}

const STAGE_ERRORS: Record<ImportStage, string> = {
  dziele: "Nie udało się sprawdzić bazy przed importem. Nic nie zostało zapisane. Spróbuj ponownie za chwilę.",
  embeddingi:
    "Nie udało się utworzyć embeddingów. Nic nie zostało zapisane. Spróbuj ponownie za chwilę. " +
    "Jeśli błąd wraca, sprawdź OPENROUTER_EMBEDDING_MODEL i środki na koncie OpenRouter.",
  zapisuje: "Nie udało się zapisać dokumentu w bazie. Spróbuj ponownie za chwilę, a potem sprawdź listę dokumentów.",
};

// Cały import krok po kroku. Każdy etap zgłaszamy, zanim się zacznie, żeby strona pokazała postęp.
export async function importDocument(
  db: SupabaseClient,
  embed: Embedder,
  { title, content, replace }: DocumentInput & { replace: boolean },
  report: (event: ImportEvent) => void,
): Promise<void> {
  let stage: ImportStage = "dziele";
  const start = (next: ImportStage) => {
    stage = next;
    report({ type: "etap", stage });
  };
  try {
    start("dziele");
    const oldIds = await idsWithTitle(db, title);
    if (oldIds.length > 0 && !replace) {
      report({ type: "istnieje" });
      return;
    }
    const chunks = splitIntoChunks(content);
    start("embeddingi");
    const embeddings = await embed(chunks);
    start("zapisuje");
    await saveDocument(db, title, chunks, embeddings, oldIds);
    report({ type: "zapisano", title, chunkCount: chunks.length });
  } catch (error) {
    console.error(error);
    report({ type: "blad", stage, message: error instanceof EmbeddingSizeError ? error.message : STAGE_ERRORS[stage] });
  }
}
