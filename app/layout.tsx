import type { Metadata } from "next";
import { PRODUCT_NAME } from "@/lib/product";
import "./globals.css";

// Stały skrypt bez danych od użytkownika: czyta tylko „light” albo „dark” z localStorage.
const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const metadata: Metadata = {
  title: PRODUCT_NAME,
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
