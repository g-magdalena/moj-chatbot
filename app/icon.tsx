import { brandIcon } from "@/lib/brand-image";

// Adresy: /icon/32 (karta przeglądarki), /icon/192 i /icon/512 (instalacja),
// /icon/maskable (telefon sam przycina brzegi, więc litery są mniejsze).
const SIZES: Record<string, number> = { "32": 32, "192": 192, "512": 512, maskable: 512 };

export function generateImageMetadata() {
  return Object.entries(SIZES)
    .map(([id, size]) => ({ id, size: { width: size, height: size }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const name = String(await id);
  return name === "maskable" ? brandIcon(512, { round: 0, letters: 0.36 }) : brandIcon(SIZES[name]);
}
