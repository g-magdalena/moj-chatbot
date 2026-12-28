import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateImage,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { MAX_AGENT_STEPS, isStepLimitReached } from "./agent-request.ts";
import { IMAGE_MODEL_ID, onlySafeImageParts } from "./images.ts";
import { createImageTool } from "./image-tool.ts";
import { buildSystemPrompt, onlyConversationMessages } from "./studio-nova.ts";
import {
  createDiagnosticsTool,
  czas,
  kalkulator,
  notatki,
  pogoda,
  sprawdzFirme,
  swieta,
  waluty,
  wikipedia,
} from "./tools.ts";

// Tryb "chat" agenta: rozmowa ze streamingiem i narzędziami.
// Sesję i konfigurację sprawdza endpoint, zanim wywoła tę funkcję.
export async function handleChat(body: unknown, config: { apiKey: string; modelId: string }) {
  // Tylko role user/assistant i tylko zdjęcia JPG/PNG/WEBP przesłane jako dane.
  const messages = onlySafeImageParts(
    onlyConversationMessages<UIMessage>((body as { messages?: unknown } | null)?.messages),
  );

  const openrouter = createOpenRouter({ apiKey: config.apiKey });

  const tools = {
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
    notatki, // w pamięci serwera
    sprawdzFirme, // Biała lista VAT (Ministerstwo Finansów)
    diagnostyka: createDiagnosticsTool({
      modelId: config.modelId,
      toolNames: (): string[] => Object.keys(tools),
      stepLimit: MAX_AGENT_STEPS,
    }),
    // Generowanie obrazu: Nano Banana 2 przez OpenRouter. Do modelu wraca tylko krótki tekst.
    wygenerujObraz: createImageTool(async (opis) => {
      const result = await generateImage({ model: openrouter.imageModel(IMAGE_MODEL_ID), prompt: opis });
      return {
        image: `data:${result.image.mediaType};base64,${result.image.base64}`,
        modelId: result.calls[0]?.response.modelId ?? null,
      };
    }),
  };

  // Model nie ma zegara, więc podajemy mu dzisiejszą datę (czas polski).
  const today = new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "full",
    timeZone: "Europe/Warsaw",
  }).format(new Date());

  // Cała dotychczasowa rozmowa idzie do modelu, więc zna poprzednie wiadomości.
  // `tools` jest potrzebne, żeby wyniki narzędzi z historii przeszły przez toModelOutput.
  const result = streamText({
    model: openrouter(config.modelId),
    instructions: buildSystemPrompt(today),
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    // Pętla ReAct: pomyśl → użyj narzędzia → zobacz wynik → zdecyduj, co dalej.
    // Wyniki poprzednich kroków wracają do modelu automatycznie (stan między krokami).
    stopWhen: isStepCount(MAX_AGENT_STEPS),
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

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Źródła z wyszukiwania trafiają do przeglądarki jako części "source-url".
      sendSources: true,
      // Identyfikator modelu, który naprawdę odpowiedział, czas pobrania źródeł
      // i informacja, czy agent doszedł do limitu kroków.
      messageMetadata: ({ part }) => {
        if (part.type === "start-step") stepUsedTool = false;
        if (part.type === "tool-call") stepUsedTool = true;
        if (part.type === "finish-step") {
          steps += 1;
          return { modelId: part.response.modelId };
        }
        if (part.type === "finish") {
          return { fetchedAt: Date.now(), stepLimitReached: isStepLimitReached(steps, stepUsedTool), stepCount: steps };
        }
        return undefined;
      },
      onError: (error) => {
        console.error(error);
        return "Model nie odpowiedział. Sprawdź klucz, nazwę modelu i środki na koncie OpenRouter.";
      },
    }),
  });
}
