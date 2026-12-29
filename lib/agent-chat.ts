import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateImage,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { type AgentLimits, DEFAULT_LIMITS, type RunMetadata, type StopReason, createToolGuard } from "./agent-limits.ts";
import { MAX_AGENT_STEPS, isStepLimitReached } from "./agent-request.ts";
import { answerForStorage, readConversationId, textForStorage } from "./conversation-text.ts";
import { IMAGE_MODEL_ID, onlySafeImageParts } from "./images.ts";
import { type AllowImage, createImageTool } from "./image-tool.ts";
import { type SearchKnowledge, createKnowledgeTool } from "./knowledge-search.ts";
import { checkConversation } from "./input-guard.ts";
import type { NotesStore } from "./notes.ts";
import { BLOCKED_ANSWER, BLOCKED_SAVE, guardAnswer, hasLeak } from "./output-guard.ts";
import { type Profile, buildProfilePrompt } from "./profile.ts";
import { type SaveProfile, createProfileTool } from "./profile-tool.ts";
import type { OnUsage } from "./rate-limit.ts";
import type { ReportEvent } from "./security-events.ts";
import { buildSystemPrompt, onlyConversationMessages } from "./studio-nova.ts";
import {
  createDiagnosticsTool,
  createNotesTool,
  czas,
  kalkulator,
  pogoda,
  sprawdzFirme,
  swieta,
  waluty,
  wikipedia,
} from "./tools.ts";

// Zapis rozmowy. Endpoint podaje prawdziwą bazę, testy — atrapę.
export type ChatStore = {
  save: (exchange: { conversationId: number | null; question: string; answer: string }) => Promise<number>;
  // Pilnuje, żeby serwer dokończył zapis, nawet gdy ktoś zamknie kartę.
  keepAlive: (work: Promise<unknown>) => void;
};

// Pamięć o użytkowniku: profil odczytany przed odpowiedzią (null = baza nie odpowiada) i jego zapis.
export type ChatMemory = { profile: Profile | null; save: SaveProfile };

export type ChatOptions = {
  limits?: AgentLimits; // zmieniają je tylko testy, żeby nie czekać minuty
  store?: ChatStore;
  memory?: ChatMemory;
  search?: SearchKnowledge;
  notes?: NotesStore;
  // Obraz to osobna płatna usługa, więc narzędzie zużywa własne wywołanie z limitu.
  allowImage?: AllowImage;
  onUsage?: OnUsage; // tokeny po każdym kroku rozmowy
  onEvent?: ReportEvent; // blokady dla panelu bezpieczeństwa, bez treści
};

// Tryb "chat" agenta: rozmowa z narzędziami. Odpowiedź trafia do przeglądarki dopiero po sprawdzeniu całości.
// Sesję, limit i konfigurację sprawdza endpoint, zanim wywoła tę funkcję.
export async function handleChat(
  body: unknown,
  config: { apiKey: string; modelId: string },
  { limits = DEFAULT_LIMITS, store, memory, search, notes, allowImage, onUsage, onEvent }: ChatOptions = {},
) {
  const startedAt = Date.now();
  const taskSignal = AbortSignal.timeout(limits.taskMs);
  const guard = createToolGuard(limits);

  // Tylko role user/assistant i tylko zdjęcia JPG/PNG/WEBP przesłane jako dane.
  const checked = checkConversation(
    onlySafeImageParts(onlyConversationMessages<UIMessage>((body as { messages?: unknown } | null)?.messages)),
  );
  if ("message" in checked) {
    await onEvent?.("odrzucone wejście", checked.reason);
    return Response.json({ ok: false, code: "input", message: checked.message }, { status: 400 });
  }
  const { messages } = checked;

  // "strict": dostawca dołącza do odpowiedzi strumieniowanej liczbę zużytych tokenów.
  const openrouter = createOpenRouter({ apiKey: config.apiKey, compatibility: "strict" });

  // Instrukcja agenta nie może też trafić do notatek ani do profilu.
  const refuseSave = async (where: string) => {
    await onEvent?.("zatrzymana odpowiedź", `instrukcja agenta w zapisie: ${where}`);
    return { blad: BLOCKED_SAVE };
  };

  const allTools = {
    // Gotowe narzędzie OpenRouter: wyszukiwanie wykonuje serwer OpenRouter.
    // "auto": OpenRouter sam dobiera wyszukiwarkę i zwraca cytowania z linkami.
    web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "auto" }),
    // Osiem własnych narzędzi (lekcja 4): dane z darmowych API bez klucza.
    pogoda, // Open-Meteo
    waluty, // NBP
    swieta, // Nager.Date
    wikipedia, // polska Wikipedia
    kalkulator, // obliczenia bez wykonywania kodu
    czas, // dowolna strefa czasowa
    // Notatki w Supabase, każda osoba ma własne.
    ...(notes && {
      notatki: createNotesTool(async (input) => (hasLeak(input) ? refuseSave("notatki") : notes(input))),
    }),
    sprawdzFirme, // Biała lista VAT (Ministerstwo Finansów)
    diagnostyka: createDiagnosticsTool({
      modelId: config.modelId,
      toolNames: (): string[] => Object.keys(allTools),
      stepLimit: MAX_AGENT_STEPS,
    }),
    // Baza wiedzy: wyszukiwanie wektorowe w Supabase (lekcja 6).
    ...(search && { searchKnowledge: createKnowledgeTool(search) }),
    // Pamięć o użytkowniku w Supabase (lekcja 5).
    ...(memory && {
      zapiszProfil: createProfileTool(async (change) => (hasLeak(change) ? refuseSave("profil") : memory.save(change))),
    }),
    // Generowanie obrazu: Nano Banana 2 przez OpenRouter. Do modelu wraca tylko krótki tekst.
    wygenerujObraz: createImageTool(async (opis, onImageUsage) => {
      const result = await generateImage({
        model: openrouter.imageModel(IMAGE_MODEL_ID),
        prompt: opis,
        abortSignal: taskSignal,
      });
      await onImageUsage(result.usage, result.calls[0]?.response.modelId);
      return {
        image: `data:${result.image.mediaType};base64,${result.image.base64}`,
        modelId: result.calls[0]?.response.modelId ?? null,
      };
    }, allowImage),
  };
  // Generowanie obrazu trwa dłużej niż 10 s, więc pilnuje go tylko limit całego zadania.
  const tools = guard.wrap(allTools, ["wygenerujObraz"]);

  // Model nie ma zegara, więc podajemy mu dzisiejszą datę (czas polski).
  const today = new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "full",
    timeZone: "Europe/Warsaw",
  }).format(new Date());

  // Cała dotychczasowa rozmowa idzie do modelu, więc zna poprzednie wiadomości.
  // `tools` jest potrzebne, żeby wyniki narzędzi z historii przeszły przez toModelOutput.
  const result = streamText({
    model: openrouter(config.modelId),
    instructions: memory ? `${buildSystemPrompt(today)}\n\n${buildProfilePrompt(memory.profile)}` : buildSystemPrompt(today),
    messages: await convertToModelMessages(messages, {
      tools,
      // Przerwane zadanie mogło zostawić w historii narzędzie bez wyniku.
      ignoreIncompleteToolCalls: true,
    }),
    tools,
    // Pętla ReAct: pomyśl → użyj narzędzia → zobacz wynik → zdecyduj, co dalej.
    // Wyniki poprzednich kroków wracają do modelu automatycznie (stan między krokami).
    stopWhen: isStepCount(MAX_AGENT_STEPS),
    abortSignal: taskSignal,
    // Zużycie zapisujemy po każdym kroku, więc rozmowa przerwana limitem czasu też się liczy.
    onStepEnd: ({ usage, response }) => onUsage?.(usage, response.modelId),
    // Po wykorzystaniu limitu wywołań model nie dostaje już narzędzi — ma napisać, co wiadomo.
    // Wyszukiwanie wykonuje OpenRouter; liczymy je jako jedno wywołanie na krok, w którym dało źródła.
    prepareStep: ({ steps: done }) =>
      guard.used() + done.filter((step) => step.sources.length > 0).length >= limits.toolCalls
        ? { toolChoice: "none" }
        : undefined,
    // TYMCZASOWO (diagnoza): w logach Vercel widać, których narzędzi użył model.
    // Bez treści rozmowy i bez sekretów.
    onEnd: (event) => {
      console.log(
        "[agent debug]",
        JSON.stringify({
          model: event.model.modelId,
          lastStep: event.stepNumber,
          finishReason: event.finishReason,
          toolCalls: event.toolCalls.map((call) => call.toolName),
          sources: event.sources.length,
          contentTypes: event.content.map((part) => part.type),
        }),
      );
    },
  });

  // Liczymy kroki, żeby na końcu wiedzieć, czy agent przerwał przez limit.
  let steps = 0;
  let stepUsedTool = false;
  let stepSearched = false;
  let searches = 0;

  const summary = (aborted: boolean): RunMetadata => {
    const toolCallCount = guard.used() + searches;
    let stopReason: StopReason | undefined;
    if (aborted) stopReason = "time";
    else if (isStepLimitReached(steps, stepUsedTool)) stopReason = "steps";
    else if (toolCallCount >= limits.toolCalls) stopReason = "tools";
    return { fetchedAt: Date.now(), stopReason, stepCount: steps, toolCallCount, durationMs: Date.now() - startedAt };
  };

  let answer = "";
  let blocked = false;
  const unchecked = toUIMessageStream({
    stream: result.stream,
    // Rozumowanie modelu nie jest pokazywane, a może cytować instrukcję.
    sendReasoning: false,
    // Wywoływane raz, po całej odpowiedzi — także po przerwaniu przez limit czasu.
    onEnd: ({ responseMessage }) => {
      answer = answerForStorage(responseMessage.parts, responseMessage.metadata as RunMetadata | undefined);
    },
    // Źródła z wyszukiwania trafiają do przeglądarki jako części "source-url".
    sendSources: true,
    // Identyfikator modelu, który naprawdę odpowiedział, czas pobrania źródeł
    // i informacja, czy agent doszedł do limitu kroków.
    messageMetadata: ({ part }): RunMetadata | undefined => {
      if (part.type === "start-step") {
        stepUsedTool = false;
        stepSearched = false;
      }
      if (part.type === "source" && !stepSearched) {
        stepSearched = true;
        searches += 1;
      }
      if (part.type === "tool-call") stepUsedTool = true;
      if (part.type === "finish-step") {
        steps += 1;
        return { modelId: part.response.modelId };
      }
      if (part.type === "finish") return summary(false);
      if (part.type === "abort") return summary(true); // minęło 60 sekund
      return undefined;
    },
    onError: (error) => {
      console.error(error);
      return "Model nie odpowiedział. Sprawdź klucz, nazwę modelu i środki na koncie OpenRouter.";
    },
  });
  const stream = guardAnswer(unchecked, async () => {
    blocked = true;
    await onEvent?.("zatrzymana odpowiedź", "instrukcja agenta w odpowiedzi");
  });
  if (!store) return createUIMessageStreamResponse({ stream });

  const question = textForStorage(messages.findLast((message) => message.role === "user")?.parts ?? []);
  const conversationId = readConversationId((body as { conversationId?: unknown } | null)?.conversationId);

  // Dwie kopie strumienia: jedna idzie do przeglądarki, drugą serwer czyta do końca sam.
  // Dzięki temu odświeżenie strony w trakcie odpowiedzi nie przerywa zapisu.
  const [toBrowser, toStore] = stream.tee();
  const saved = (async (): Promise<{ conversationId: number | null; saved: boolean }> => {
    try {
      const reader = toStore.getReader();
      while (!(await reader.read()).done);
      // Zablokowany tekst nie trafia do historii, tylko ten sam komunikat, który widać na ekranie.
      if (blocked) answer = BLOCKED_ANSWER;
      // Gdy model nie odpowiedział, nie ma czego zapisać.
      if (!question || !answer) return { conversationId, saved: false };
      return { conversationId: await store.save({ conversationId, question, answer }), saved: true };
    } catch (error) {
      console.error(error);
      return { conversationId, saved: false };
    }
  })();
  store.keepAlive(saved);

  // Po odpowiedzi przeglądarka dostaje numer rozmowy, żeby kolejne wiadomości trafiły do tej samej.
  const withConversationId = new TransformStream<UIMessageChunk, UIMessageChunk>({
    async flush(controller) {
      controller.enqueue({ type: "data-rozmowa", data: await saved, transient: true });
    },
  });
  return createUIMessageStreamResponse({ stream: toBrowser.pipeThrough(withConversationId) });
}
