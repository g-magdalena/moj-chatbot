import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserSession } from "@/lib/auth";
import { safeNextPath } from "@/lib/login";
import { publicSupabaseConfig } from "@/lib/supabase-config";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Logowanie" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNextPath((await searchParams).next);
  if (await getUserSession()) redirect(next);
  return <LoginForm next={next} isConfigured={publicSupabaseConfig() !== null} />;
}
