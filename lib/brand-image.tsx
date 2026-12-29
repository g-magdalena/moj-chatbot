import { ImageResponse } from "next/og";

// Kolory obrazków takie same jak w app/globals.css. Obrazek nie czyta zmiennych CSS, więc są tu wpisane.
export const BRAND = { accent: "#4338ca", bg: "#f4f5fb", bgDark: "#0f1220", text: "#1f2937", muted: "#5b6474" };

// Znak „SN” z nagłówka jako ikona. `round` = 0 daje pełny kwadrat, który telefon sam przytnie.
export function brandIcon(size: number, { round = 0.27, letters = 0.5 } = {}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND.accent,
          borderRadius: size * round,
          color: "#ffffff",
          fontSize: size * letters,
          letterSpacing: size * -0.01,
          WebkitTextStroke: `${size * 0.022}px #ffffff`,
        }}
      >
        SN
      </div>
    ),
    { width: size, height: size },
  );
}
