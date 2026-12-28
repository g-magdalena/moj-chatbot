// Postęp importu wysyłany z serwera do strony /upload, jedno zdarzenie na linię (NDJSON).

export type ImportStage = "dziele" | "embeddingi" | "zapisuje";

export type ImportEvent =
  | { type: "etap"; stage: ImportStage }
  | { type: "istnieje" }
  | { type: "zapisano"; title: string; chunkCount: number }
  | { type: "blad"; stage: ImportStage; message: string };

export const STAGE_LABELS: Record<ImportStage, string> = {
  dziele: "Dzielę tekst…",
  embeddingi: "Tworzę embeddingi…",
  zapisuje: "Zapisuję…",
};
