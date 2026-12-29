import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { NoObjectGeneratedError, Output, generateText, jsonSchema } from "ai";
import {
  ANALYSIS_JSON_SCHEMA,
  type AnalysisResult,
  applyServerReview,
  describeProviderError,
  interpretModelOutput,
  readAnalyzeRequest,
} from "./analysis.ts";
import { BLOCKED_ANSWER, hasLeak } from "./output-guard.ts";
import { buildAnalysisInput, buildAnalysisPrompt } from "./studio-nova.ts";

// Tryb "analyze" agenta: wynik strukturalny (analiza JSON z lekcji 2).
// Sesję i konfigurację sprawdza endpoint, zanim wywoła tę funkcję.

const STATUS: Record<string, number> = {
  refusal: 422,
  truncated: 502,
  invalid_json: 502,
  invalid_schema: 502,
  unsupported: 503,
  config: 503,
  provider: 502,
};

function respond(result: AnalysisResult) {
  // Filtr wyjścia: analiza też dostaje instrukcję agenta.
  if (hasLeak(result)) return Response.json({ ok: false, code: "blocked", message: BLOCKED_ANSWER }, { status: 422 });
  return Response.json(result, { status: result.ok ? 200 : (STATUS[result.code] ?? 500) });
}

export async function handleAnalyze(body: unknown, config: { apiKey: string; modelId: string }) {
  // Z zapytania bierzemy wyłącznie tekst wiadomości.
  const input = readAnalyzeRequest(body);
  if (!input.ok) {
    return Response.json({ ok: false, code: "input", message: input.message }, { status: 400 });
  }
  const message = input.message;

  const now = new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Europe/Warsaw",
  }).format(new Date());

  const openrouter = createOpenRouter({ apiKey: config.apiKey });

  try {
    const result = await generateText({
      // require_parameters: OpenRouter wybierze tylko dostawcę obsługującego schemat JSON.
      model: openrouter(config.modelId, { provider: { require_parameters: true } }),
      instructions: buildAnalysisPrompt(now),
      prompt: buildAnalysisInput(message),
      // AI SDK sprawdza tylko, czy to JSON. Pełną walidację robi interpretModelOutput.
      output: Output.object({ schema: jsonSchema(ANALYSIS_JSON_SCHEMA), name: "studio_nova_analysis" }),
    });

    const checked = interpretModelOutput({ text: result.text, finishReason: result.finishReason });
    return respond(checked.ok ? applyServerReview(checked.analysis, message) : checked);
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      // Model coś zwrócił, ale to nie jest JSON. Ustalamy dlaczego.
      const checked = interpretModelOutput({ text: error.text, finishReason: error.finishReason });
      return respond(checked.ok ? applyServerReview(checked.analysis, message) : checked);
    }
    console.error(error);
    return respond(describeProviderError(error));
  }
}
