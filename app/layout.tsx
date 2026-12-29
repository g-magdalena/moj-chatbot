import type { Metadata, Viewport } from "next";
import { BRAND } from "@/lib/brand-image";
import { PRODUCT_DESCRIPTION, PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// Stały skrypt bez danych od użytkownika: czyta tylko „light” albo „dark” z localStorage.
const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const metadata: Metadata = {
  metadataBase: siteUrl(process.env),
  title: { default: PRODUCT_NAME, template: `%s | ${PRODUCT_NAME}` },
  description: PRODUCT_DESCRIPTION,
  appleWebApp: { title: PRODUCT_NAME },
  // Obrazek dokłada Next.js z pliku app/opengraph-image.tsx.
  openGraph: {
    type: "website",
    locale: "pl_PL",
    url: "/",
    siteName: PRODUCT_NAME,
    title: `${PRODUCT_NAME}: ${PRODUCT_TAGLINE.toLowerCase()}`,
    description: PRODUCT_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

// Kolor paska przeglądarki na telefonie.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND.bg },
    { media: "(prefers-color-scheme: dark)", color: BRAND.bgDark },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: skrypt poniżej ustawia data-theme przed Reactem.
    <html lang="pl" suppressHydrationWarning>
      <head>
        {/* Zapisany wybór trybu ustawiamy przed pierwszym rysowaniem strony,
            żeby nie mignęła w złym kolorze. Bez wyboru działa ustawienie systemu (CSS). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
