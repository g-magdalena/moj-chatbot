import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { missionList } from "@/lib/missions";
import PageHeader from "../PageHeader";
import Missions from "./Missions";

export const metadata: Metadata = { title: "Misje" };

export default async function MissionsPage() {
  const { user } = await requireSession("/misje");
  return (
    <main className="chat missions">
      <PageHeader user={user} path="/misje" title="Misje" tagline="Agent szuka i porównuje, Ty sprawdzasz źródła" />
      <Missions missions={missionList()} />
    </main>
  );
}
