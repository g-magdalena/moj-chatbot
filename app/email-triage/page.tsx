import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import ThemeToggle from "../ThemeToggle";
import UserMenu from "../UserMenu";
import Triage from "./Triage";

export const metadata: Metadata = { title: "Triage maili" };

export default async function TriagePage() {
  const { user } = await requireSession("/email-triage");
  return (
    <main className="chat triage">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Triage maili</h1>
            <p className="tagline">Agent sortuje i pisze szkice, Ty zatwierdzasz</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
          {user.isAdmin && (
            <Link className="secondary" href="/upload">
              Baza wiedzy
            </Link>
          )}
          <UserMenu user={user} />
        </div>
      </header>
      <Triage />
    </main>
  );
}
