// Hamulce agenta (lekcja 4, warsztat 2, poziom standard). Osobny strażnik dla każdego zadania:
// liczy wywołania narzędzi, pilnuje czasu odpowiedzi API i nie pozwala powtarzać nieudanych wywołań.

export const MAX_TOOL_CALLS = 16; // na jedno zadanie, liczone osobno od kroków modelu
export const MAX_TASK_MS = 60_000; // całe zadanie
export const TOOL_WAIT_MS = 10_000; // jedno narzędzie czeka na API najwyżej tyle

export type AgentLimits = { toolCalls: number; taskMs: number; toolMs: number };
export const DEFAULT_LIMITS: AgentLimits = { toolCalls: MAX_TOOL_CALLS, taskMs: MAX_TASK_MS, toolMs: TOOL_WAIT_MS };

// Dlaczego agent się zatrzymał albo odpowiada na niepełnych danych.
export type StopReason = "time" | "steps" | "tools";

// Informacje o przebiegu zadania, wysyłane do przeglądarki razem z odpowiedzią.
export type RunMetadata = {
  fetchedAt?: number;
  modelId?: string;
  stopReason?: StopReason;
  stepCount?: number;
  toolCallCount?: number;
  durationMs?: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyTool = { execute?: (input: any, options: any) => any };

const errorText = (output: unknown): string | null => {
  const blad = (output as { blad?: unknown } | null)?.blad;
  return typeof blad === "string" ? blad : null;
};

export function createToolGuard({ toolCalls, toolMs }: Pick<AgentLimits, "toolCalls" | "toolMs">) {
  let used = 0;
  const failed = new Map<string, string>();

  async function run(name: string, input: unknown, call: () => unknown, waitMs: number | null): Promise<unknown> {
    if (used >= toolCalls) {
      return { blad: `Osiągnięto limit ${toolCalls} wywołań narzędzi. Odpowiedz na podstawie tego, co już wiadomo.` };
    }
    used += 1;

    // To samo wywołanie już się nie udało — nie pytamy API drugi raz.
    const key = `${name}:${JSON.stringify(input)}`;
    const previous = failed.get(key);
    if (previous) return { blad: `${previous} To samo wywołanie już się nie udało, więc nie powtarzam go.` };

    let output: unknown;
    if (waitMs === null) {
      output = await call();
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<unknown>((resolve) => {
        const blad = `Źródło nie odpowiada (narzędzie ${name}, czekałem ${waitMs / 1000} s).`;
        timer = setTimeout(() => resolve({ blad }), waitMs);
      });
      try {
        output = await Promise.race([call(), timeout]);
      } finally {
        clearTimeout(timer);
      }
    }
    const error = errorText(output);
    if (error) failed.set(key, error);
    return output;
  }

  return {
    used: () => used,
    // Opakowuje narzędzia wykonywane na naszym serwerze. Narzędzia dostawcy (bez execute) zostają bez zmian.
    // `noWait`: narzędzia, które z natury trwają dłużej (obraz); pilnuje ich limit całego zadania.
    wrap<T extends Record<string, AnyTool>>(tools: T, noWait: readonly (keyof T & string)[] = []): T {
      const wrapped = Object.entries(tools).map(([name, tool]) => {
        const execute = tool.execute;
        if (!execute) return [name, tool];
        const waitMs = noWait.includes(name) ? null : toolMs;
        return [
          name,
          { ...tool, execute: (input: unknown, options: unknown) => run(name, input, () => execute(input, options), waitMs) },
        ];
      });
      return Object.fromEntries(wrapped) as T;
    },
  };
}
