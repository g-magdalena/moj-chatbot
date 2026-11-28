// Odczyt pola `mode` z zapytania do /api/agent. Czysta funkcja, testowana bez serwera.

export type AgentMode = "chat" | "analyze";

export function readAgentMode(body: unknown): AgentMode | null {
  const mode = (body as { mode?: unknown } | null)?.mode;
  return mode === "chat" || mode === "analyze" ? mode : null;
}
