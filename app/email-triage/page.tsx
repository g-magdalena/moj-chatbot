import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import PageHeader from "../PageHeader";
import Triage from "./Triage";

export const metadata: Metadata = { title: "Maile od klientów" };

export default async function TriagePage() {
  const { user } = await requireSession("/email-triage");
  return (
    <main className="chat triage">
      <PageHeader user={user} path="/email-triage" title="Maile od klientów" tagline="Agent sortuje i pisze szkice, Ty zatwierdzasz" />
      <Triage />
    </main>
  );
}
