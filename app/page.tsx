import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserSession } from "@/lib/auth";
import { loginPath } from "@/lib/login";
import { PRODUCT_DESCRIPTION, PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";
import { currentLimits } from "@/lib/usage";
import Chat from "./Chat";
import Landing from "./Landing";

export const metadata: Metadata = { title: `${PRODUCT_NAME}: ${PRODUCT_TAGLINE.toLowerCase()}`, description: PRODUCT_DESCRIPTION };

type Params = Record<string, string | string[] | undefined>;

// Strona sprawdza użytkownika na serwerze przy każdym wejściu: zalogowana osoba widzi czat,
// a niezalogowana stronę powitalną. Link do konkretnej rozmowy nadal prowadzi do logowania.
export default async function Home({ searchParams }: { searchParams: Promise<Params> }) {
  const session = await getUserSession();
  if (session) return <Chat user={session.user} />;
  const { rozmowa } = await searchParams;
  if (typeof rozmowa === "string") redirect(loginPath(`/?rozmowa=${encodeURIComponent(rozmowa)}`));
  return <Landing limits={currentLimits()} />;
}
