// Odczyt pola `mode` z zapytania do /api/agent. Czysta funkcja, testowana bez serwera.

export type AgentMode = "chat" | "analyze";

// Limit kroków agenta: wywołania narzędzi i odpowiedzi modelu łącznie.
export const MAX_AGENT_STEPS = 5;

// Agent przerwał przez limit, gdy wykonał wszystkie kroki, a ostatni nadal kończył się
// wywołaniem narzędzia (model chciał działać dalej, ale nie zdążył napisać odpowiedzi).
export function isStepLimitReached(stepCount: number, finishReason: string, limit = MAX_AGENT_STEPS): boolean {
  return stepCount >= limit && finishReason === "tool-calls";
}

export function readAgentMode(body: unknown): AgentMode | null {
  const mode = (body as { mode?: unknown } | null)?.mode;
  return mode === "chat" || mode === "analyze" ? mode : null;
}
