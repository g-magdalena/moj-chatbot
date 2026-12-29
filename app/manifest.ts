import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand-image";
import { PRODUCT_DESCRIPTION, PRODUCT_NAME } from "@/lib/product";

// Opis aplikacji do instalacji na telefonie i komputerze. Bez trybu offline.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: PRODUCT_NAME,
    short_name: PRODUCT_NAME,
    description: PRODUCT_DESCRIPTION,
    lang: "pl",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.bg,
    theme_color: BRAND.accent,
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png" },
      { src: "/icon/512", sizes: "512x512", type: "image/png" },
      { src: "/icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
