// Odczyt pola `mode` z zapytania do /api/agent. Czysta funkcja, testowana bez serwera.

export type AgentMode = "chat" | "analyze";

// Limit pętli ReAct: najwyżej tyle kroków modelu na jedno zadanie (razem z odpowiedzią).
export const MAX_AGENT_STEPS = 6;

// Agent zatrzymał się na limicie, gdy wykonał wszystkie kroki, a w ostatnim nadal używał
// narzędzia (chciał działać dalej, ale nie zdążył napisać odpowiedzi).
export function isStepLimitReached(stepCount: number, lastStepUsedTool: boolean, limit = MAX_AGENT_STEPS): boolean {
  return stepCount >= limit && lastStepUsedTool;
}

export function readAgentMode(body: unknown): AgentMode | null {
  const mode = (body as { mode?: unknown } | null)?.mode;
  return mode === "chat" || mode === "analyze" ? mode : null;
}
