import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText } from "ai";

// Model do automatycznych raportów: tańszy, bo pracuje codziennie. Bez osobnej nazwy używa modelu czatu.
const MODEL_TIMEOUT_MS = 45_000;

export const briefingModelId = () => process.env.OPENROUTER_BRIEFING_MODEL || process.env.OPENROUTER_MODEL;

export function createBriefingWriter(config: { apiKey: string; modelId: string }) {
  const model = createOpenRouter({ apiKey: config.apiKey })(config.modelId);
  return async ({ instructions, prompt }: { instructions: string; prompt: string }): Promise<string> => {
    const result = await generateText({
      model,
      instructions,
      prompt,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
    // Urwany tekst nie może udawać gotowego podsumowania.
    if (result.finishReason !== "stop") throw new Error(`Podsumowanie przerwane: ${result.finishReason}`);
    return result.text;
  };
}
