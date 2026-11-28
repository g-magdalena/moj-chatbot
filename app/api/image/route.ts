import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateImage } from "ai";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { IMAGE_MODEL_ID, describeImageError, readImagePrompt } from "@/lib/images";

// Generowanie obrazu (lekcja 3, warsztat 2): Nano Banana 2 przez OpenRouter.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) {
    return Response.json(
      { error: "Sesja wygasła lub nie jesteś zalogowany. Odśwież stronę i wpisz hasło." },
      { status: 401 },
    );
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Brak konfiguracji: uzupełnij OPENROUTER_API_KEY." }, { status: 503 });
  }

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // Zły format zapytania obsługujemy jak brak opisu.
  }
  const input = readImagePrompt(body);
  if ("error" in input) return Response.json({ error: input.error }, { status: 400 });

  const openrouter = createOpenRouter({ apiKey });

  try {
    const result = await generateImage({
      model: openrouter.imageModel(IMAGE_MODEL_ID),
      prompt: input.prompt,
    });

    const image = result.image;
    return Response.json({
      image: `data:${image.mediaType};base64,${image.base64}`,
      // Identyfikator modelu z odpowiedzi (metadane wywołania), nie wpisany w interfejsie.
      modelId: result.calls[0]?.response.modelId ?? null,
    });
  } catch (error) {
    console.error(error);
    const { status, message } = describeImageError(error);
    return Response.json({ error: message }, { status });
  }
}
