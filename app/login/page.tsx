import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserSession } from "@/lib/auth";
import { loginProblemMessage, safeNextPath } from "@/lib/login";
import { publicSupabaseConfig } from "@/lib/supabase-config";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Logowanie" };

type Params = { next?: string | string[]; blad?: string | string[]; tryb?: string | string[] };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  if (await getUserSession()) redirect(next);
  const isConfigured = publicSupabaseConfig() !== null;
  // Na ekranie jest zwykły komunikat, a przyczyna trafia do logów serwera.
  if (!isConfigured) console.error("Brakuje NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  return (
    <LoginForm
      next={next}
      isConfigured={isConfigured}
      problem={loginProblemMessage(params.blad)}
      startMode={params.tryb === "rejestracja" ? "signup" : "login"}
    />
  );
}
