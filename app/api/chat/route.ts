import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { buildSystemPrompt, onlyConversationMessages } from "@/lib/studio-nova";
import { aktualnyCzas, pogoda } from "@/lib/tools";
import { onlySafeImageParts } from "@/lib/images";

export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return new Response("Sesja wygasła lub nie jesteś zalogowany. Odśwież stronę i wpisz hasło.", {
      status: 401,
    });
  }

  // Klucz jest czytany tylko tutaj, na serwerze. Nigdy nie trafia do przeglądarki.
  const apiKey = process.env.OPENROUTER_API_KEY;
  const modelId = process.env.OPENROUTER_MODEL;

  if (!apiKey || !modelId) {
    return new Response(
      "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY i OPENROUTER_MODEL w pliku .env.local, a potem uruchom serwer ponownie.",
      { status: 500 },
    );
  }

  const body = await req.json();
  // Tylko role user/assistant i tylko zdjęcia JPG/PNG/WEBP przesłane jako dane.
  const messages = onlySafeImageParts(onlyConversationMessages<UIMessage>(body?.messages));

  const openrouter = createOpenRouter({ apiKey });

  // Model nie ma zegara, więc podajemy mu dzisiejszą datę (czas polski).
  const today = new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "full",
    timeZone: "Europe/Warsaw",
  }).format(new Date());

  // Cała dotychczasowa rozmowa idzie do modelu, więc zna poprzednie wiadomości.
  const result = streamText({
    model: openrouter(modelId),
    // W AI SDK 7 instrukcja systemowa to `instructions` (dawniej `system`).
    instructions: buildSystemPrompt(today),
    messages: await convertToModelMessages(messages),
    tools: {
      // Gotowe narzędzie OpenRouter: wyszukiwanie wykonuje serwer OpenRouter,
      // a "native" oznacza wyszukiwarkę Google dla modeli Gemini.
      // "auto": OpenRouter sam dobiera wyszukiwarkę i zwraca cytowania z linkami.
      // Przy "native" odpowiedź przychodziła bez listy źródeł.
      web_search: openrouter.tools.webSearch({ maxResults: 3, engine: "auto" }),
      // Nasza własna funkcja (function calling): data, dzień tygodnia i godzina w Polsce.
      aktualnyCzas,
      // Pogoda z darmowego API Open-Meteo (bez klucza).
      pogoda,
    },
    // Model może wykonać kilka kroków: wyszukać, przeczytać wyniki i odpowiedzieć.
    stopWhen: isStepCount(5),
    // TYMCZASOWO (diagnoza źródeł): w logach Vercel widać, czy model szukał i ile źródeł przyszło.
    // Bez treści rozmowy i bez sekretów. Do usunięcia, gdy lista „Źródła” zadziała.
    onEnd: (event) => {
      console.log(
        "[web_search debug]",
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

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Źródła z wyszukiwania trafiają do przeglądarki jako części "source-url".
      sendSources: true,
      // Czas zakończenia odpowiedzi = moment pobrania źródeł, pokazywany pod listą.
      // Identyfikator modelu, który naprawdę odpowiedział (OpenRouter podaje go w odpowiedzi).
      messageMetadata: ({ part }) => {
        if (part.type === "finish-step") return { modelId: part.response.modelId };
        if (part.type === "finish") return { fetchedAt: Date.now() };
        return undefined;
      },
      onError: (error) => {
        console.error(error);
        return "Model nie odpowiedział. Sprawdź klucz, nazwę modelu i środki na koncie OpenRouter.";
      },
    }),
  });
}
