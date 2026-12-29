import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { NoObjectGeneratedError, Output, generateText } from "ai";
import type { z } from "zod";
import { describeProviderError, readModelJson } from "./analysis.ts";
import type { OnUsage } from "./rate-limit.ts";

// Wynik modelu w ustalonych polach. O tym, czy pasuje do schematu, decyduje serwer, a nie model.
export type StructuredResult<T> = { ok: true; value: T } | { ok: false; message: string };

export type StructuredRequest<T> = {
  name: string;
  schema: z.ZodType<T>;
  instructions: string;
  prompt: string;
  timeoutMs: number;
};
export type GenerateStructured = <T>(request: StructuredRequest<T>) => Promise<StructuredResult<T>>;

export function createStructuredGenerator(
  config: { apiKey: string; modelId: string },
  onUsage?: OnUsage,
): GenerateStructured {
  const openrouter = createOpenRouter({ apiKey: config.apiKey });

  return async ({ name, schema, instructions, prompt, timeoutMs }) => {
    const signal = AbortSignal.timeout(timeoutMs);
    let output: { text: string | undefined; finishReason: string | undefined };
    try {
      output = await generateText({
        // require_parameters: OpenRouter wybierze tylko dostawcę obsługującego schemat JSON.
        model: openrouter(config.modelId, { provider: { require_parameters: true } }),
        instructions,
        prompt,
        output: Output.object({ schema, name }),
        maxRetries: 1,
        abortSignal: signal,
        onStepEnd: ({ usage, response }) => onUsage?.(usage, response.modelId),
      });
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        // Model coś zwrócił, ale nie w ustalonych polach. Niżej ustalamy dlaczego.
        output = { text: error.text, finishReason: error.finishReason };
      } else {
        console.error(error);
        if (signal.aborted) return { ok: false, message: "Model nie odpowiedział na czas. Spróbuj ponownie." };
        const failure = describeProviderError(error);
        return { ok: false, message: failure.message };
      }
    }

    const json = readModelJson(output);
    if (!json.ok) return { ok: false, message: json.message };
    const parsed = schema.safeParse(json.value);
    if (parsed.success) return { ok: true, value: parsed.data };
    console.error(`[${name}] zły schemat:`, parsed.error.issues.map((issue) => issue.path.join(".")).join(", "));
    return { ok: false, message: "Model zwrócił wynik w złej formie. Spróbuj ponownie." };
  };
}
