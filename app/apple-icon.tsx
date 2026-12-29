import { brandIcon } from "@/lib/brand-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// iPhone sam zaokrągla rogi.
export default function AppleIcon() {
  return brandIcon(size.width, { round: 0, letters: 0.46 });
}
