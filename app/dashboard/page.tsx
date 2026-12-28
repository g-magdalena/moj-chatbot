import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { isSourceId } from "@/lib/travel-types";
import LoginForm from "../LoginForm";
import Dashboard from "./Dashboard";

export const metadata: Metadata = { title: "Asystent podróży" };

// Strona sprawdza sesję na serwerze przy każdym wejściu, tak jak czat.
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ awaria?: string | string[] }>;
}) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) return <LoginForm />;

  // Tryb testowy z lekcji: /dashboard?awaria=waluty celowo wyłącza jedno źródło.
  const { awaria } = await searchParams;
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const defaultDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(nextWeek);
  return <Dashboard defaultDate={defaultDate} awaria={isSourceId(awaria) ? awaria : null} />;
}
