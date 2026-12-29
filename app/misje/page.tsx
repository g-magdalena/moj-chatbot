import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { missionList } from "@/lib/missions";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import Missions from "./Missions";

export const metadata: Metadata = { title: "Misje" };

export default async function MissionsPage() {
  const { user } = await requireSession("/misje");
  return (
    <main className="chat missions">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Misje</h1>
            <p className="tagline">Agent szuka i porównuje, Ty sprawdzasz źródła</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          <Link className="secondary" href="/email-triage">
            Triage
          </Link>
          <UserMenu user={user} />
        </div>
      </header>
      <Missions missions={missionList()} />
    </main>
  );
}
