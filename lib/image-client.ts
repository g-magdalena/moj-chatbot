// Przygotowanie zdjęcia w przeglądarce, zanim trafi do czatu.
// Vercel przyjmuje zapytania do 4,5 MB, a cała historia rozmowy (ze zdjęciami)
// jest wysyłana przy każdej wiadomości. Dlatego zmniejszamy zdjęcie do rozsądnego rozmiaru.

const MAX_SIDE = 1600; // px, dłuższy bok
const JPEG_QUALITY = 0.85;

export type PreparedImage = { url: string; mediaType: string; filename: string };

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Nie udało się odczytać zdjęcia."));
    img.src = url;
  });
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const original = await readAsDataUrl(file);
  const img = await loadImage(original);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));

  // Małe zdjęcia wysyłamy bez zmian.
  if (scale === 1 && file.size <= 1024 * 1024) {
    return { url: original, mediaType: file.type, filename: file.name };
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { url: original, mediaType: file.type, filename: file.name };
  ctx.fillStyle = "#ffffff"; // przezroczyste tło PNG/WEBP zamieniamy na białe
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return {
    url: canvas.toDataURL("image/jpeg", JPEG_QUALITY),
    mediaType: "image/jpeg",
    filename: file.name.replace(/\.[^.]+$/, "") + ".jpg",
  };
}
