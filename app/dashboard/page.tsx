import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { isSourceId } from "@/lib/travel-types";
import Dashboard from "./Dashboard";

export const metadata: Metadata = { title: "Asystent podróży" };

// Strona sprawdza sesję na serwerze przy każdym wejściu, tak jak czat.
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ awaria?: string | string[] }>;
}) {
  const { user } = await requireSession("/dashboard");

  // Tryb testowy z lekcji: /dashboard?awaria=waluty celowo wyłącza jedno źródło.
  const { awaria } = await searchParams;
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const defaultDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(nextWeek);
  return <Dashboard user={user} defaultDate={defaultDate} awaria={isSourceId(awaria) ? awaria : null} />;
}
