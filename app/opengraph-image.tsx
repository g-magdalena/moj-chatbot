import { ImageResponse } from "next/og";
import { BRAND } from "@/lib/brand-image";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";

// Obrazek, który widać po wklejeniu linku w komunikatorze.
export const alt = `${PRODUCT_NAME}: ${PRODUCT_TAGLINE.toLowerCase()}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const line = (width: number) => <div style={{ width, height: 14, borderRadius: 7, background: "#c7d2fe" }} />;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: BRAND.bg, color: BRAND.text }}>
        <div style={{ width: 760, display: "flex", flexDirection: "column", paddingLeft: 80 }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 40, WebkitTextStroke: `1px ${BRAND.text}` }}>
            <div
              style={{
                width: 84,
                height: 84,
                marginRight: 24,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 22,
                background: BRAND.accent,
                color: "#ffffff",
                fontSize: 42,
                WebkitTextStroke: "1.5px #ffffff",
              }}
            >
              SN
            </div>
            {PRODUCT_NAME}
          </div>
          <div style={{ marginTop: 44, fontSize: 76, lineHeight: 1.1, letterSpacing: -2, WebkitTextStroke: `2px ${BRAND.text}` }}>
            {PRODUCT_TAGLINE}
          </div>
          <div style={{ marginTop: 32, fontSize: 32, color: BRAND.muted }}>Ty sprawdzasz i wysyłasz.</div>
        </div>
        <div
          style={{
            position: "absolute",
            right: 70,
            top: 110,
            width: 330,
            height: 410,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: 40,
            borderRadius: 24,
            background: "#ffffff",
            border: "2px solid #c7d2fe",
            transform: "rotate(4deg)",
          }}
        >
          <div style={{ width: 130, height: 18, borderRadius: 9, background: BRAND.accent }} />
          {line(246)}
          {line(246)}
          {line(190)}
          {line(246)}
          {line(120)}
          <div style={{ width: 150, height: 44, borderRadius: 12, background: BRAND.accent }} />
        </div>
      </div>
    ),
    size,
  );
}
