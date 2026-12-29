import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { embedMany } from "ai";
import type { OnUsage } from "./rate-limit.ts";

// Embeddingi: zapis znaczenia tekstu jako lista liczb (lekcja 6). Tylko serwer.
// Ten sam model (OPENROUTER_EMBEDDING_MODEL) służy do zapisu dokumentów i do pytań.
// Długość musi być taka jak w Supabase: kolumna chunks.embedding ma typ vector(1536).
export const EMBEDDING_SIZE = 1536;
const EMBEDDING_TIMEOUT_MS = 30_000;

export type Embedder = (texts: string[]) => Promise<number[][]>;

export class EmbeddingSizeError extends Error {}

export function assertEmbeddings(embeddings: number[][], expectedCount: number): void {
  if (embeddings.length !== expectedCount) {
    throw new Error(`Model zwrócił ${embeddings.length} embeddingów zamiast ${expectedCount}.`);
  }
  const wrong = embeddings.find((embedding) => embedding.length !== EMBEDDING_SIZE);
  if (wrong) {
    throw new EmbeddingSizeError(
      `Model embeddingów zwraca ${wrong.length} liczb, a baza oczekuje ${EMBEDDING_SIZE}. Sprawdź OPENROUTER_EMBEDDING_MODEL.`,
    );
  }
}

export function createEmbedder(
  { apiKey, modelId }: { apiKey: string; modelId: string },
  onUsage?: OnUsage, // liczba tokenów z AI SDK trafia do licznika tej osoby
): Embedder {
  const model = createOpenRouter({ apiKey }).textEmbeddingModel(modelId);
  return async (texts) => {
    const { embeddings, usage } = await embedMany({
      model,
      values: texts,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS),
    });
    await onUsage?.({ inputTokens: usage.tokens });
    assertEmbeddings(embeddings, texts.length);
    return embeddings;
  };
}
