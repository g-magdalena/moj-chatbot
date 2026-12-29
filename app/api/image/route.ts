import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateImage } from "ai";
import { getUserSession } from "@/lib/auth";
import { IMAGE_MODEL_ID, describeImageError, readImagePrompt } from "@/lib/images";
import { limitCall } from "@/lib/usage";

// Generowanie obrazu (lekcja 3, warsztat 2): Nano Banana 2 przez OpenRouter.
export async function POST(req: Request) {
  // Najpierw sesja. Bez niej kończymy tutaj i model nie jest wywoływany.
  const session = await getUserSession();
  if (!session) {
    return Response.json(
      { error: "Sesja wygasła albo nie ma zalogowanej osoby. Odśwież stronę i zaloguj się." },
      { status: 401 },
    );
  }

  const call = await limitCall(session.user, "obraz", IMAGE_MODEL_ID);
  if (!call.ok) return Response.json({ error: call.message }, { status: call.status });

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

    await call.onUsage(result.usage, result.calls[0]?.response.modelId);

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
