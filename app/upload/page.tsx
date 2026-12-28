import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { type DocumentSummary, listDocuments } from "@/lib/knowledge";
import { getDb } from "@/lib/supabase";
import LoginForm from "../LoginForm";
import ThemeToggle from "../ThemeToggle";
import DocumentList from "./DocumentList";
import UploadForm from "./UploadForm";

export const metadata: Metadata = { title: "Baza wiedzy" };

export default async function UploadPage() {
  // Najpierw sesja. Bez niej nie dotykamy bazy.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isValidSession(token)) return <LoginForm />;

  let documents: DocumentSummary[] | null = null;
  try {
    documents = await listDocuments(getDb());
  } catch (error) {
    console.error(error);
  }

  return (
    <main className="chat upload">
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            SN
          </span>
          <div>
            <h1>Baza wiedzy</h1>
            <p className="tagline">Dokumenty, z których ma korzystać agent</p>
          </div>
        </div>
        <div className="top-actions">
          <ThemeToggle />
          <Link className="secondary" href="/">
            Czat
          </Link>
        </div>
      </header>

      <UploadForm />

      <h2>Dokumenty w bazie</h2>
      {documents === null ? (
        <p className="error" role="alert">
          Nie udało się wczytać listy dokumentów. Odśwież stronę za chwilę.
        </p>
      ) : (
        <DocumentList documents={documents} />
      )}
    </main>
  );
}
